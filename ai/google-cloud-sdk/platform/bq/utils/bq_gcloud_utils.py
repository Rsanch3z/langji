#!/usr/bin/env python
"""BQ CLI helper functions for gcloud interactions."""

import datetime
import hashlib
import json
import logging
import os
import pathlib
import stat
import subprocess
import sys
import tempfile
import textwrap
from typing import Any, Dict, Optional

from absl import flags

import bq_auth_flags
import bq_flags
import bq_utils
from gcloud_wrapper import gcloud_runner
from utils import bq_api_utils

# Cache of the gcloud config to be used in load_full_config(). It is None until
# a load is attempted, and an empty dictionary if that load failed.
_config_cache = None

_CACHE_FILE = os.path.expanduser('~/.bigquery/gcloud_cache.json')
_CACHE_EXPIRY_BUFFER_SECONDS = 300  # 5 minutes

# The key in the persistent cache for the fingerprint of gcloud-relevant
# environment variables.
_CACHE_ENVIRONMENT_KEY = 'bq_cache_environment_hash'


def _get_cache_environment_hash() -> str:
  """Returns a SHA-256 fingerprint of env vars that affect gcloud config.

  `gcloud` maps every property to `CLOUDSDK_<SECTION>_<PROPERTY>` and reads
  variables such as `CLOUDSDK_CONFIG`, `CLOUDSDK_ACTIVE_CONFIG_NAME`, and
  `CLOUDSDK_AUTH_ACCESS_TOKEN` without touching the config sentinel. On Windows,
  gcloud falls back to `APPDATA` when `CLOUDSDK_CONFIG` is unset. Hashing avoids
  writing sensitive values such as `CLOUDSDK_AUTH_ACCESS_TOKEN` to the cache
  file in plaintext.
  """
  env_items = sorted(
      (key, value)
      for key, value in os.environ.items()
      if key.startswith('CLOUDSDK_')
  )
  if os.name == 'nt' and not os.environ.get('CLOUDSDK_CONFIG'):
    appdata = os.environ.get('APPDATA')
    if appdata is not None:
      env_items.append(('APPDATA', appdata))
  payload = json.dumps(env_items, separators=(',', ':')).encode('utf-8')
  return hashlib.sha256(payload).hexdigest()


def _use_gcloud_value_if_exists_and_flag_is_default_value(
    flag_values: flags._flagvalues.FlagValues,
    flag_name: str,
    gcloud_config_section: Dict[str, str],
    gcloud_property_name: str,
):
  """Updates flag if it's using the default and the gcloud value exists."""
  if not gcloud_config_section:
    return
  if gcloud_property_name not in gcloud_config_section:
    return
  flag = flag_values[flag_name]
  gcloud_value = gcloud_config_section[gcloud_property_name]
  logging.debug('Gcloud config exists for %s', gcloud_property_name)
  if flag.using_default_value:
    logging.info(
        'The `%s` flag is using a default value and a value is set in gcloud,'
        ' using that: %s',
        flag_name,
        gcloud_value,
    )
    bq_utils.UpdateFlag(flag_values, flag_name, gcloud_value)
  elif flag.value != gcloud_value:
    logging.warning(
        'Executing with different configuration than in gcloud.'
        'The flag "%s" has become set to "%s" but gcloud sets "%s" as "%s".'
        'To update the gcloud value, start from `gcloud config list`.',
        flag_name,
        flag.value,
        gcloud_property_name,
        gcloud_value,
    )


def process_config(flag_values: flags._flagvalues.FlagValues) -> None:
  """Processes the user configs from gcloud and sets flag values accordingly."""
  if not flag_values.use_gcloud_config:
    logging.info(
        "'use_gcloud_config' is false, skipping gcloud config processing."
    )
    return

  configs = load_config()

  core_config = configs.get('core', {})
  billing_config = configs.get('billing', {})
  context_aware = configs.get('context_aware', {})
  auth_config = configs.get('auth', {})
  api_endpoint_overrides = configs.get('api_endpoint_overrides', {})

  _use_gcloud_value_if_exists_and_flag_is_default_value(
      flag_values=flag_values,
      flag_name='project_id',
      gcloud_config_section=core_config,
      gcloud_property_name='project',
  )

  _use_gcloud_value_if_exists_and_flag_is_default_value(
      flag_values=flag_values,
      flag_name='quota_project_id',
      gcloud_config_section=billing_config,
      gcloud_property_name='quota_project',
  )

  _use_gcloud_value_if_exists_and_flag_is_default_value(
      flag_values=flag_values,
      flag_name='universe_domain',
      gcloud_config_section=core_config,
      gcloud_property_name='universe_domain',
  )

  _use_gcloud_value_if_exists_and_flag_is_default_value(
      flag_values=flag_values,
      flag_name='request_reason',
      gcloud_config_section=core_config,
      gcloud_property_name='request_reason',
  )

  _use_gcloud_value_if_exists_and_flag_is_default_value(
      flag_values=flag_values,
      flag_name='api',
      gcloud_config_section=api_endpoint_overrides,
      gcloud_property_name='bigquery',
  )

  _use_gcloud_value_if_exists_and_flag_is_default_value(
      flag_values=flag_values,
      flag_name='bigquery_discovery_api_key',
      gcloud_config_section=core_config,
      gcloud_property_name='api_key',
  )

  _use_gcloud_value_if_exists_and_flag_is_default_value(
      flag_values=flag_values,
      flag_name='mtls',
      gcloud_config_section=context_aware,
      gcloud_property_name='use_client_certificate',
  )


  if not auth_config or not core_config:
    return
  try:
    access_token_file = auth_config['access_token_file']
    universe_domain = core_config['universe_domain']
  except KeyError:
    # This is expected if these attributes aren't in the config file.
    return
  if access_token_file and universe_domain:
    if (
        not flag_values['oauth_access_token'].using_default_value
        or not flag_values['use_google_auth'].using_default_value
    ):
      logging.warning(
          'Users gcloud config file and bigqueryrc file have incompatible'
          ' configurations. Defaulting to the bigqueryrc file'
      )
      return

    logging.info(
        'Using the gcloud configuration to get TPC authorisation from'
        ' access_token_file'
    )
    try:
      with open(access_token_file) as token_file:
        token = token_file.read().strip()
    except IOError:
      logging.warning(
          'Could not open `access_token_file` file, ignoring gcloud settings'
      )
    else:
      bq_utils.UpdateFlag(flag_values, 'oauth_access_token', token)
      bq_utils.UpdateFlag(flag_values, 'use_google_auth', True)


def _is_cache_valid(
    cache_data: Dict[str, Any], cache_file_mtime: float
) -> bool:
  """Checks if the cached gcloud config is still valid."""
  credential = cache_data.get('credential', {})
  token_expiry_str = credential.get('token_expiry')
  if not token_expiry_str:
    logging.debug('Invalidated: No token expiry in cache.')
    return False

  try:
    token_expiry = datetime.datetime.strptime(
        token_expiry_str, '%Y-%m-%dT%H:%M:%SZ'
    ).replace(tzinfo=datetime.timezone.utc)
  except ValueError as e:
    logging.debug('Invalidated: Failed to parse token expiry: %s', e)
    return False

  now = datetime.datetime.now(datetime.timezone.utc)
  if token_expiry < now + datetime.timedelta(
      seconds=_CACHE_EXPIRY_BUFFER_SECONDS
  ):
    logging.debug(
        'Invalidated: Token Expired (Expiry: %s, Now: %s)', token_expiry, now
    )
    return False

  sentinels = cache_data.get('sentinels', {})
  config_sentinel_path = sentinels.get('config_sentinel')
  if config_sentinel_path:
    try:
      sentinel_mtime = os.path.getmtime(config_sentinel_path)
      if sentinel_mtime > cache_file_mtime:
        logging.debug(
            'Invalidated: Sentinel mtime changed (Sentinel: %s, Cache: %s)',
            sentinel_mtime,
            cache_file_mtime,
        )
        return False
    except OSError as e:
      logging.debug(
          'Could not check sentinel mtime: %s. Assuming cache invalid.', e
      )
      return False
  else:
    logging.debug('Invalidated: No config sentinel path in cache.')
    return False

  # Environment variable overrides don't touch the config sentinel, so a cache
  # written for one gcloud config, e.g. one universe, would otherwise be used
  # for another.
  if cache_data.get(_CACHE_ENVIRONMENT_KEY) != _get_cache_environment_hash():
    logging.debug(
        'Invalidated: gcloud environment variables changed or not recorded.'
    )
    return False

  return True


def _save_cache(data: Dict[str, Any]) -> None:
  """Saves gcloud config to persistent cache atomically with 0o400 permissions."""
  data = {**data, _CACHE_ENVIRONMENT_KEY: _get_cache_environment_hash()}
  cache_path = pathlib.Path(_CACHE_FILE)
  directory = cache_path.parent
  directory.mkdir(parents=True, exist_ok=True)

  try:
    with tempfile.TemporaryDirectory(dir=directory) as tmpdir:
      temp_file_path = pathlib.Path(tmpdir) / 'tmp_gcloud_cache.json'
      flags_mode = os.O_WRONLY | os.O_CREAT | os.O_TRUNC
      fd = os.open(temp_file_path, flags_mode, stat.S_IREAD | stat.S_IWRITE)
      with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump(data, f)
        f.flush()
        os.fsync(fd)
      if os.name == 'nt' and cache_path.exists():
        try:
          os.chmod(cache_path, stat.S_IWRITE)
        except OSError as e:
          logging.debug('Failed to make cache file writeable on Windows: %s', e)
      os.chmod(temp_file_path, stat.S_IREAD)
      temp_file_path.replace(cache_path)
    logging.debug('Cache Miss / Write: Successfully wrote new cache payload.')
  except Exception:  # pylint: disable=broad-except
    logging.exception('Failed to save gcloud config cache')


def _should_authenticate_with_gcloud() -> bool:
  """Returns whether the credential from gcloud should be used to authenticate.

  This is false when the flags select the legacy auth library, which never
  authenticates with gcloud, or name another source for the credential.
  """
  return bool(
      bq_auth_flags.USE_GOOGLE_AUTH.value
      and not bq_auth_flags.OAUTH_ACCESS_TOKEN.value
      and not bq_auth_flags.USE_GCE_SERVICE_ACCOUNT.value
  )


def _is_gce_credential_used() -> bool:
  """Returns whether the GCE service account credential is used to authenticate.

  When both the `use_gce_service_account` and `oauth_access_token` flags are
  set, the google-auth credential loader uses the access token, whereas the
  legacy credential loader uses the GCE service account.
  """
  if not bq_auth_flags.USE_GCE_SERVICE_ACCOUNT.value:
    return False
  if not bq_auth_flags.USE_GOOGLE_AUTH.value:
    return True
  return not bq_auth_flags.OAUTH_ACCESS_TOKEN.value


def load_full_config() -> Dict[str, Any]:
  """Loads the user full configs from gcloud.

  The result is cached to avoid multiple calls to gcloud.

  Returns:
    A dictionary containing the full gcloud configuration. It is empty if the
    `use_gcloud_config` flag is false or the configuration could not be loaded.
  """
  global _config_cache
  if not bq_flags.USE_GCLOUD_CONFIG.value:
    logging.info(
        "'use_gcloud_config' is false, skipping gcloud config loading."
    )
    return {}
  if _config_cache is not None:
    logging.info('Using cached gcloud config')
    return _config_cache

  logging.info('Loading gcloud config')

  # `gcloud config config-helper` fails if gcloud auth is not initialized, and
  # its credential is only needed when the BQ CLI authenticates with gcloud.
  # When the credential comes from elsewhere, e.g. the --oauth_access_token
  # flag, `gcloud config list` returns the same properties without requiring
  # gcloud auth. The GCE service account credential stays on `config-helper`,
  # because `config-helper` enforces gcloud's GCE universe checks whereas
  # `config list` skips them.
  use_gcloud_config_list = (
      not _should_authenticate_with_gcloud() and not _is_gce_credential_used()
  )

  # The persistent cache holds `gcloud config config-helper` data. It is only
  # used when that command would run, since `gcloud config list` is never
  # cached and always reflects the current gcloud properties.
  if bq_flags.USE_GCLOUD_CONFIG_CACHE.value and not use_gcloud_config_list:
    try:
      if os.path.exists(_CACHE_FILE):
        cache_mtime = os.path.getmtime(_CACHE_FILE)
        with open(_CACHE_FILE, 'r', encoding='utf-8') as f:
          cache_data = json.load(f)
        if _is_cache_valid(cache_data, cache_mtime):
          logging.debug('Cache Hit: Loaded gcloud config from cache file.')
          _config_cache = cache_data
          return _config_cache
    except Exception as e:  # pylint: disable=broad-except
      logging.warning('Error reading gcloud config cache: %s', e)

  _config_cache = {}

  gcloud_command = (
      ['config', 'list', '--format=json']
      if use_gcloud_config_list
      else ['config', 'config-helper', '--format=json']
  )

  try:
    process = gcloud_runner.run_gcloud_command(
        gcloud_command, stderr=subprocess.PIPE
    )
    out, err = process.communicate()

    if process.returncode != 0:
      # Retry interactively to allow reauthentication prompts if needed.
      retry_process = gcloud_runner.run_gcloud_command(
          gcloud_command, stderr=None
      )
      retry_out, retry_err = retry_process.communicate()
      if retry_process.returncode == 0:
        process = retry_process
        out = retry_out
        err = retry_err
  except FileNotFoundError as e:
    # TODO: b/365836272 - Catch gcloud-not-found error in gcloud_runner.
    logging.warning(
        'Continuing with empty gcloud config data due to error: %s', str(e)
    )
    return _config_cache

  if err:
    logging.warning('Stderr message from gcloud config config-helper: %s', err)

  if process.returncode != 0:
    logging.warning(
        'Continuing with empty gcloud config data due to returncode %s. Stdout:'
        ' %s, Stderr: %s',
        process.returncode,
        out.strip() if out else '',
        err.strip() if err else '',
    )
    return _config_cache

  try:
    full_config = json.loads(out)
  except json.JSONDecodeError as e:
    logging.warning(
        'Continuing with empty gcloud config data due to invalid config'
        ' format: %s',
        e,
    )
    return _config_cache

  if (
      use_gcloud_config_list
      and isinstance(full_config, list)
      and not full_config
  ):
    # `gcloud config list` prints an empty list when no properties are set.
    full_config = {}

  if not isinstance(full_config, dict):
    logging.warning(
        'Continuing with empty gcloud config data due to unexpected config'
        ' type: %s',
        type(full_config),
    )
    return _config_cache

  if use_gcloud_config_list:
    full_config = {
        'credential': {},
        'configuration': {'properties': full_config},
    }
  _config_cache = full_config
  # The `gcloud config list` data has no credential, so a persistent cache of
  # it would never be valid and would replace a valid one.
  if bq_flags.USE_GCLOUD_CONFIG_CACHE.value and not use_gcloud_config_list:
    _save_cache(full_config)
  return _config_cache


def _report_undetermined_universe_domain(problem: str, resolution: str) -> None:
  """Warns that the universe domain of the credentials is unknown.

  Args:
    problem: Why the universe domain is unknown.
    resolution: What the user can do about it.
  """
  message = (
      f'WARNING: {problem} The default universe domain, googleapis.com, is'
      f' used. This will be an error in a future release. {resolution}'
  )
  # The warning is printed to stderr so that it is not mixed with the command
  # output on stdout, which callers may parse.
  print('\n'.join(textwrap.wrap(message, width=80)), file=sys.stderr)


def validate_universe_domain_is_determined() -> None:
  """Warns if the universe domain of the credentials is unknown.

  The gcloud config is where the BQ CLI learns which universe its credentials
  belong to. If the `universe_domain` flag is unset and the gcloud config is
  not loaded, root URLs are built for the default universe, which could send
  credentials for another universe to the default universe. The same happens if
  the value from the gcloud config was not applied to the flag, for example
  because the flag is explicitly empty.

  A warning is printed if root URLs depend on the universe domain and it can't
  be determined, or it is not set or empty while gcloud is configured for
  another universe. This will be an error in a future release.
  """
  if bq_flags.UNIVERSE_DOMAIN.value:
    return
  if not bq_api_utils.is_universe_domain_used_for_root_url(bq_flags):
    return

  if not load_full_config():
    if bq_flags.USE_GCLOUD_CONFIG.value:
      reason = 'the gcloud configuration could not be loaded'
    else:
      reason = 'the --use_gcloud_config flag is false'
    _report_undetermined_universe_domain(
        problem=f'Cannot determine the universe domain because {reason}.',
        resolution=(
            'Set the --universe_domain flag, for example'
            ' --universe_domain=googleapis.com, on the command line or in the'
            ' bigqueryrc file.'
        ),
    )
    return

  gcloud_universe_domain = load_config().get('core', {}).get('universe_domain')
  if gcloud_universe_domain and not bq_api_utils.is_gdu_universe(
      gcloud_universe_domain
  ):
    _report_undetermined_universe_domain(
        problem=(
            'The --universe_domain flag is not set or empty but the gcloud'
            ' configuration sets the universe domain to'
            f' "{gcloud_universe_domain}".'
        ),
        resolution='Set the --universe_domain flag to a non-empty value.',
    )


def load_config() -> Dict[str, Dict[str, str]]:
  """Loads the user configs from gcloud and returns them as a dictionary."""
  full_config = load_full_config()
  return full_config.get('configuration', {}).get('properties', {})


def load_access_token() -> Optional[str]:
  """Loads the access token from gcloud."""
  full_config = load_full_config()
  return full_config.get('credential', {}).get('access_token')


def load_metrics() -> Dict[str, str]:
  """Loads the metrics configuration from gcloud."""
  return load_config().get('metrics', {})
