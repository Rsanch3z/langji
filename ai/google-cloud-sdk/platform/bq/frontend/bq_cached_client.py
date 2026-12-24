#!/usr/bin/env python
"""BigQuery client that exists for some reason."""

import logging
import re
import sys
import textwrap
from typing import Any, Dict, List, Mapping, Optional, Type

from absl import app
from absl import flags
import httplib2
import termcolor

import bq_auth_flags
import bq_flags
import bq_utils
import credential_loader
from auth import main_credential_loader
from clients import bigquery_client
from clients import bigquery_client_extended
from clients import wait_printer
from frontend import utils as bq_frontend_utils
from utils import bq_api_utils
from utils import bq_error
from utils import bq_gcloud_utils
from utils import bq_logging
from utils import bq_redaction


FLAGS = flags.FLAGS

_LOGGED_TRACE_ENTRY_RE = re.compile(
    r"('trace':\s*)(?:'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\")"
)


def _RedactArgsForLogging(args: Mapping[str, Any]) -> Mapping[str, Any]:
  """Returns args with the trace token replaced when redaction is enabled."""
  if not bq_flags.REDACT_CREDENTIALS_IN_LOGS.value or not args.get('trace'):
    return args
  redacted = dict(args)
  redacted['trace'] = bq_redaction.REDACTED
  return redacted


def _RedactCacheKeyForLogging(cache_key: str) -> str:
  """Returns cache_key with the trace token replaced when redaction is enabled."""
  if not bq_flags.REDACT_CREDENTIALS_IN_LOGS.value:
    return cache_key
  return _LOGGED_TRACE_ENTRY_RE.sub(rf"\1'{bq_redaction.REDACTED}'", cache_key)




def _ShouldValidateUniverseDomain(use_google_auth: bool) -> bool:
  """Returns whether credentials loaded from flags need a known universe domain.

  Args:
    use_google_auth: Whether the credentials are loaded with the google-auth
      libraries.
  """
  if (
      bq_auth_flags.OAUTH_ACCESS_TOKEN.value
      or bq_auth_flags.USE_GCE_SERVICE_ACCOUNT.value
  ):
    return True
  if not use_google_auth:
    # The other legacy credentials are not validated.
    return False
  # The credentials are loaded from gcloud.
  return True


def _GetWaitPrinterFactoryFromFlags() -> Type[wait_printer.WaitPrinter]:
  """Returns the default wait_printer_factory to use while waiting for jobs."""
  if bq_flags.QUIET.value:
    return wait_printer.QuietWaitPrinter
  if bq_flags.HEADLESS.value:
    return wait_printer.TransitionWaitPrinter
  return wait_printer.VerboseWaitPrinter


class Client(object):
  """Class caching bigquery_client.BigqueryClient based on arguments."""

  client_cache = {}

  @staticmethod
  def _CollectArgs(config_logging: bool = True, **kwds) -> Dict[str, Any]:
    """Collect and combine FLAGS and kwds to create BQ Client.

    Args:
      config_logging: if True, set python logging according to --apilog.
      **kwds: keyword arguments for creating BigqueryClient.
    """

    def KwdsOrFlags(name: str):
      return kwds[name] if name in kwds else getattr(FLAGS, name)

    # Note that we need to handle possible initialization tasks
    # for the case of being loaded as a library.
    bq_utils.ProcessBigqueryrc()


    if config_logging:
      bq_logging.ConfigureLogging(bq_flags.APILOG.value)
    # Gcloud config currently gets processed twice.
    bq_gcloud_utils.process_config(flag_values=FLAGS)


    if (
        bq_flags.UNIVERSE_DOMAIN.present
        and not bq_api_utils.is_gdu_universe(bq_flags.UNIVERSE_DOMAIN.value)
        and not bq_auth_flags.USE_GOOGLE_AUTH.value
    ):
      logging.warning(
          'Attempting to use a non-GDU universe domain without setting'
          ' `use_google_auth`. You might need to set `use_google_auth` to True.'
      )

    # The HTTP debug output includes request headers and bodies, so credentials
    # must be redacted before the first request is sent, unless the user turns
    # the redaction off. A process can run more than one command, so the
    # redaction and the debug level are set from the flags for every client.
    # Those of an earlier command do not stay in effect.
    if bq_flags.REDACT_CREDENTIALS_IN_LOGS.value:
      bq_redaction.redact_http_debug_output()
    else:
      bq_redaction.restore_http_debug_output()
    debuglevel = bq_flags.HTTPLIB2_DEBUGLEVEL.value or 0
    httplib2.debuglevel = debuglevel
    if hasattr(httplib2, 'python3'):
      httplib2.python3.debuglevel = debuglevel

    client_args = {}
    global_args = (
        'credential_file',
        'job_property',
        'project_id',
        'dataset_id',
        'trace',  # str
        'sync',
        'use_google_auth',
        'api',
        'api_version',
        'quota_project_id',
        'request_reason',
        'location',
    )
    for name in global_args:
      client_args[name] = KwdsOrFlags(name)

    logging.info(
        'Creating client for BQ CLI version: %s', bq_utils.VERSION_NUMBER
    )
    logging.debug(
        'Global args collected: %s', _RedactArgsForLogging(client_args)
    )

    client_args['wait_printer_factory'] = _GetWaitPrinterFactoryFromFlags()
    if bq_flags.DISCOVERY_FILE.value:
      with open(bq_flags.DISCOVERY_FILE.value) as f:
        client_args['discovery_document'] = f.read()
    client_args['enable_resumable_uploads'] = (
        True
        if bq_flags.ENABLE_RESUMABLE_UPLOADS.value is None
        else bq_flags.ENABLE_RESUMABLE_UPLOADS.value
    )
    if bq_flags.MAX_ROWS_PER_REQUEST.value:
      client_args['max_rows_per_request'] = bq_flags.MAX_ROWS_PER_REQUEST.value
    logging.info(
        'Client args collected: %s', _RedactArgsForLogging(client_args)
    )

    return client_args

  @staticmethod
  def GetCredentials(
      credentials: bigquery_client.LegacyAndGoogleAuthCredentialsUnionType,
      client_args: Dict[str, Any],
  ) -> bigquery_client.LegacyAndGoogleAuthCredentialsUnionType:
    """A function to lookup the credentials to use for this BQ CLI invocation.

    Args:
      credentials: bypass the credential lookup and use these instead.
      client_args: the client args collected from flags, kwds and bigqueryrc.

    Returns:
      The credentials ot use for this BQ CLI invocation.
    """
    if credentials is not None:
      logging.info('Credentials passed in directly')
      return credentials

    use_google_auth = client_args.get('use_google_auth', False)
    if use_google_auth:
      logging.info('Credentials loaded using Google Auth')
      credentials = main_credential_loader.GetCredentialsFromFlags()
    else:
      logging.info('Credentials loaded using oauth2client')
      credentials = credential_loader.GetCredentialsFromFlags()
    assert credentials is not None
    # Warn before returning credentials whose universe can't be determined,
    # because they are sent to the default universe. This runs after the
    # credentials are loaded so that the loaders' errors for unsupported auth
    # flags are reported first.
    if _ShouldValidateUniverseDomain(use_google_auth):
      bq_gcloud_utils.validate_universe_domain_is_determined()
    return credentials

  @staticmethod
  def Create(
      config_logging: bool = True,
      credentials: bigquery_client.LegacyAndGoogleAuthCredentialsUnionType = None,  # pyrefly: ignore[bad-function-definition]
      **kwds,
  ) -> bigquery_client_extended.BigqueryClientExtended:
    """Build a new BigqueryClient configured from kwds and FLAGS.

    Args:
      config_logging: if True, set python logging according to --apilog.
      credentials: bypass the credential lookup and use these instead.
      **kwds: keyword arguments for creating BigqueryClient.

    Returns:
      A BigqueryClient from the kwds.
    """
    # Resolve flag values first.
    logging.debug('Collecting args before creating a BigqueryClient: %s', kwds)
    client_args = Client._CollectArgs(config_logging, **kwds)
    Client._ShowWarningForShownCredentials()

    bigquery_client_factory = Factory.GetBigqueryClientFactory()
    return bigquery_client_factory(
        credentials=Client.GetCredentials(credentials, client_args),
        **client_args,
    )


  @classmethod
  def _ShowWarningForShownCredentials(cls) -> None:
    """Print a message if logged requests and responses show credentials."""
    if not bq_flags.REDACT_CREDENTIALS_IN_LOGS.value and (
        bq_flags.HTTPLIB2_DEBUGLEVEL.value or bq_flags.APILOG.value is not None
    ):
      message = (
          'WARNING: --redact_credentials_in_logs is turned off. Logged'
          ' requests and responses show credentials. Do not share this'
          ' output.'
      )
      termcolor.cprint(
          '\n'.join(textwrap.wrap(message, width=80)),
          color='red',
          attrs=['bold'],
          file=sys.stderr,
      )

  @classmethod
  def _GetClientCacheKey(cls, **kwds) -> str:
    """Computes a unique cache key based on client arguments and auth flags."""
    logging.debug(
        'In Client._GetClientCacheKey: %s', _RedactArgsForLogging(kwds)
    )
    client_args = Client._CollectArgs(**kwds)
    cache_dict = {
        'client_args': client_args,
        'service_account_credential_file': (
            bq_auth_flags.SERVICE_ACCOUNT_CREDENTIAL_FILE.value
        ),
        'apilog': bq_flags.APILOG.value,
        # A change of these flags creates a client, which prints the warning
        # for credentials that are shown.
        'httplib2_debuglevel': bq_flags.HTTPLIB2_DEBUGLEVEL.value,
        'redact_credentials_in_logs': bq_flags.REDACT_CREDENTIALS_IN_LOGS.value,
        'service_account': bq_auth_flags.SERVICE_ACCOUNT.value,
        'service_account_private_key_file': (
            bq_auth_flags.SERVICE_ACCOUNT_PRIVATE_KEY_FILE.value
        ),
    }
    return ','.join(f'{k}={v}' for k, v in sorted(cache_dict.items()))

  @classmethod
  def Get(cls) -> bigquery_client_extended.BigqueryClientExtended:
    """Return a BigqueryClient initialized from flags."""
    cache_key = Client._GetClientCacheKey()
    if cache_key in cls.client_cache:
      logging.info(
          'Using a cached client with previous auth and discovery docs from the'
          ' cache_key: %s',
          _RedactCacheKeyForLogging(cache_key),
      )
    else:
      try:
        cls.client_cache[cache_key] = Client.Create()
        logging.info('Successfully created a new client.')
      except ValueError as e:
        logging.info('Failed to create a new client.')
        # Convert constructor parameter errors into flag usage errors.
        raise app.UsageError(e)

    return cls.client_cache[cache_key]


class Factory:
  """Class encapsulating factory creation of BigqueryClient."""

  _BIGQUERY_CLIENT_FACTORY = None

  class ClientTablePrinter:
    """Class encapsulating factory creation of TablePrinter."""

    _TABLE_PRINTER = None

    @classmethod
    def GetTablePrinter(cls) -> bq_frontend_utils.TablePrinter:
      if cls._TABLE_PRINTER is None:
        cls._TABLE_PRINTER = bq_frontend_utils.TablePrinter()
      return cls._TABLE_PRINTER

  @classmethod
  def GetBigqueryClientFactory(
      cls,
  ) -> Type[bigquery_client_extended.BigqueryClientExtended]:
    if cls._BIGQUERY_CLIENT_FACTORY is None:
      cls._BIGQUERY_CLIENT_FACTORY = (
          bigquery_client_extended.BigqueryClientExtended
      )
    return cls._BIGQUERY_CLIENT_FACTORY
