# -*- coding: utf-8 -*- #
# Copyright 2026 Google LLC. All Rights Reserved.
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#    http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
"""Shared validation and Cloud Storage utilities for migration extractors."""

import re

from apitools.base.py import exceptions as apitools_exceptions
from apitools.base.py import list_pager
from googlecloudsdk.api_lib.storage import storage_api
from googlecloudsdk.api_lib.storage import storage_util
from googlecloudsdk.calliope import exceptions as calliope_exceptions
from googlecloudsdk.command_lib.bq.migration import extractor_flags
from googlecloudsdk.core import exceptions
from googlecloudsdk.core import log
from googlecloudsdk.core import properties
import six
import six.moves.urllib.parse

_QUERY_LOGS_SUFFIX = '-logs'
_QUERY_LOGS_EXACT = frozenset({'generic'})

CLOUD_ONLY_ARGS = (
    'zone',
    'password_secret_version',
    'prompt_for_password',
    'gce_instance',
    'gce_startup_script_url',
    'gce_service_account',
    'service_account_user',
    'network',
    'subnet',
    'no_address',
)

_PASSWORD_OPTION_NAME = 'password'
_PASSWORD_MIN_PREFIX_LEN = (
    3  # Unambiguous JOptSimple prefix (`pas`..`password`).
)
_URL_OPTION_NAME = 'url'
_URL_MIN_PREFIX_LEN = 2  # Unambiguous JOptSimple prefix (`ur`..`url`).
_INLINE_SECRET_OPTION_PREFIXES = (
    ('iam-secretaccesskey', len('iam-sec')),
    ('iam-sessiontoken', len('iam-ses')),
    ('private-key-password', len('private-key-p')),
)
_LONG_OPTION_TOKEN_PATTERN = re.compile(r'^--[a-zA-Z][a-zA-Z0-9-]*(?:=.*)?\Z')
_URL_CREDENTIAL_PATTERN = re.compile(
    r'(?:'
    r'(?<!sqlserver)://[^:/\s@?;=]*:[^/\s@?]*@'
    r'|(?<=sqlserver)://[^:/\s@?;=]*:'
    r'(?![0-9]+;[^/\s@?]*=[^/\s@?;]*@[^/\s:?@]+(?:;|\Z))[^/\s@?]*@'
    r'|^jdbc:oracle:[^:@\s]+:(?:"[^"]+"|[^:/@\s]+)/(?:"[^"]*"|[^@\s]+)@'
    r'|[?&;,/:]\s*(?!passcodeinpassword\s*=)'
    r'(?:[a-z0-9._-]*(?:password|pwd|passphrase'
    r'|secret(?:_?(?:access_?)?key)?|token)'
    r'|private_key(?:_base64)?|logdata|passcode)\s*='
    r')',
    re.IGNORECASE,
)

_CLOUD_INLINE_PASSWORD_ERROR = (
    'Inline --password values are not supported in cloud mode because they are'
    ' written to shell history and CLI logs. Use --password-secret-version or'
    ' --prompt-for-password (or pass bare --password after --) instead.'
)
_CLOUD_INLINE_SECRET_ERROR = (
    'Inline secret flags (--iam-secretaccesskey, --iam-sessiontoken,'
    ' --private-key-password) are not supported in cloud mode because they are'
    ' written to shell history, CLI logs, and Compute Engine instance metadata.'
)
_CLOUD_URL_CREDENTIAL_ERROR = (
    'Credentials embedded in --url are not supported in cloud mode because they'
    ' are written to shell history and CLI logs. Remove the password from --url'
    ' and use --password-secret-version or --prompt-for-password instead.'
)
_CLOUD_RESPONSE_FILE_ERROR = (
    'Response file arguments (@file) are not supported in cloud mode because'
    ' local files are not accessible from the Compute Engine instance. Pass'
    ' non-secret flags directly after -- and use --password-secret-version or'
    ' --prompt-for-password for the database password.'
)
_CLOUD_NEWLINE_ARG_ERROR = (
    'Arguments passed after -- cannot contain newline characters in cloud mode.'
)
_CLOUD_DUPLICATE_PASSWORD_ERROR = (
    'Duplicate --password argument is not allowed.'
)
_CLOUD_OUTPUT_ARG_ERROR = (
    'Passing --output after -- is not supported in cloud mode. Specify the'
    ' destination using the top-level --output flag before -- instead.'
)
_CLOUD_SAVE_RESPONSE_FILE_ERROR = (
    'Passing --save-response-file after -- is not supported in cloud mode'
    ' because it writes resolved flags (including the database password) to'
    ' disk on the Compute Engine instance.'
)
_CLOUD_DISALLOWED_OPTION_PREFIXES = (
    ('output', len('ou'), _CLOUD_OUTPUT_ARG_ERROR),
    ('save-response-file', len('sa'), _CLOUD_SAVE_RESPONSE_FILE_ERROR),
)

_PUBLIC_IAM_MEMBERS = frozenset({'allUsers', 'allAuthenticatedUsers'})
_PUBLIC_ACCESS_PREVENTION_ENFORCED = 'enforced'


class BucketVerificationError(exceptions.Error):
  """Raised when output Cloud Storage bucket verification fails."""


def ValidateLocalModeFlags(args):
  """Rejects cloud-only flags when --run-mode=local.

  Args:
    args: argparse.Namespace, The parsed command-line arguments.

  Raises:
    calliope_exceptions.InvalidArgumentException: If any cloud-only flag is
      specified while --run-mode=local.
  """
  if args.run_mode != 'local':
    return
  for arg_name in CLOUD_ONLY_ARGS:
    if args.IsSpecified(arg_name):
      flag_name = '--{}'.format(arg_name.replace('_', '-'))
      raise calliope_exceptions.InvalidArgumentException(
          flag_name,
          'Cloud mode flags are only supported with --run-mode=cloud.',
      )


def _IsQueryLogsConnector(connector):
  """Returns True if the connector name is a query-logs connector."""
  normalized = (connector or '').strip().lower()
  return (
      normalized.endswith(_QUERY_LOGS_SUFFIX) or normalized in _QUERY_LOGS_EXACT
  )


def ValidateConnector(
    connector, extract_type=extractor_flags.ExtractType.METADATA
):
  """Validates that the connector matches the extraction subcommand type.

  Args:
    connector: str, The connector name passed via --connector.
    extract_type: extractor_flags.ExtractType, The extraction subcommand type.

  Raises:
    calliope_exceptions.InvalidArgumentException: If the connector is empty or
      belongs to a different extraction subcommand.
  """
  if not connector or not connector.strip():
    raise calliope_exceptions.InvalidArgumentException(
        '--connector', 'Connector name cannot be empty.'
    )

  is_logs = _IsQueryLogsConnector(connector)
  if extract_type == extractor_flags.ExtractType.METADATA and is_logs:
    raise calliope_exceptions.InvalidArgumentException(
        '--connector',
        "Connector '{}' is a query-logs connector. Use 'gcloud alpha bq"
        " migration query-logs extract' or specify a metadata connector"
        ' (without the -logs suffix).'.format(connector),
    )
  if extract_type == extractor_flags.ExtractType.QUERY_LOGS and not is_logs:
    raise calliope_exceptions.InvalidArgumentException(
        '--connector',
        "Connector '{}' is a metadata connector. Use 'gcloud alpha bq"
        " migration metadata extract' or specify a query-logs connector"
        ' (ending with -logs, or generic).'.format(connector),
    )


def IsGcsOutputUri(output_uri):
  """Returns True if output_uri has the gs:// Cloud Storage prefix."""
  return bool(
      output_uri and output_uri.startswith(storage_util.GSUTIL_BUCKET_PREFIX)
  )


def ValidateLocalOutputPath(output_path, expected_owner=None):
  """Validates a local filesystem output path for --run-mode=local.

  Args:
    output_path: str, The target local file or directory path.
    expected_owner: str or None, Value of --expected-owner (rejected when
      --output is a local path).

  Raises:
    calliope_exceptions.InvalidArgumentException: If output_path is empty, uses
      a non-gs:// URI scheme, or is combined with --expected-owner.
  """
  if not output_path or not output_path.strip():
    raise calliope_exceptions.InvalidArgumentException(
        '--output', 'Output path cannot be empty.'
    )
  if '://' in output_path:
    raise calliope_exceptions.InvalidArgumentException(
        '--output',
        "Output '{}' is not a valid local path or Cloud Storage URI (expected a"
        ' local file path or gs://bucket/path).'.format(output_path),
    )
  if expected_owner is not None:
    raise calliope_exceptions.InvalidArgumentException(
        '--expected-owner',
        '--expected-owner can only be used when --output is a Cloud Storage URI'
        ' (gs://bucket/path).',
    )


def ParseGcsOutputUri(output_uri):
  """Parses and validates a gs:// output URI.

  Args:
    output_uri: str, The target Cloud Storage URI (gs://bucket[/path]).

  Returns:
    storage_util.ObjectReference, The parsed bucket and object prefix.

  Raises:
    calliope_exceptions.InvalidArgumentException: If output_uri is not a valid
      gs:// URI.
  """
  if not output_uri or not output_uri.startswith(
      storage_util.GSUTIL_BUCKET_PREFIX
  ):
    raise calliope_exceptions.InvalidArgumentException(
        '--output',
        "Output '{}' is not a valid Cloud Storage path (expected"
        ' gs://bucket/path).'.format(output_uri),
    )
  try:
    obj_ref = storage_util.ObjectReference.FromUrl(
        output_uri, allow_empty_object=True
    )
    storage_util.ValidateBucketUrl(obj_ref.bucket)
  except (ValueError, storage_util.InvalidNameError) as err:
    raise calliope_exceptions.InvalidArgumentException(
        '--output', six.text_type(err)
    ) from err
  return obj_ref


def VerifyOutputBucket(output_uri, expected_owner=None, storage_client=None):
  """Verifies that the output GCS bucket is owned by expected_owner and private.

  To prevent bucket squatting and accidental exposure of extracted warehouse
  schemas or query logs (b/463466015, b/448885424), this function verifies that:
  1. The target bucket belongs to `expected_owner` (or the active `core/project`
     property if `expected_owner` is not specified) via `buckets.List`.
  2. The bucket does not grant public access (`allUsers` or
     `allAuthenticatedUsers`). If `iamConfiguration.publicAccessPrevention` is
     `'enforced'` on the bucket metadata returned by `buckets.List`, Cloud
     Storage blocks public access at the platform level and `GetIamPolicy`
     (which requires `storage.buckets.getIamPolicy` / `roles/storage.admin`) is
     skipped. Otherwise, `GetIamPolicy` is called to inspect the bucket's IAM
     bindings.

  Args:
    output_uri: str, The target Cloud Storage URI (gs://bucket[/path]).
    expected_owner: str or None, Expected owner project ID. Defaults to the
      active core/project property.
    storage_client: storage_api.StorageClient or None, Optional client override
      for testing.

  Returns:
    storage_util.ObjectReference, The parsed output reference.

  Raises:
    calliope_exceptions.InvalidArgumentException: If output_uri is malformed.
    properties.RequiredPropertyError: If expected_owner is not specified and
      no default core/project property is configured.
    BucketVerificationError: If the bucket is not owned by expected_owner or
      grants public access to allUsers / allAuthenticatedUsers.
  """
  obj_ref = ParseGcsOutputUri(output_uri)
  bucket_name = obj_ref.bucket
  owner_project = expected_owner or properties.VALUES.core.project.Get(
      required=True
  )
  client = storage_client or storage_api.StorageClient()

  log.status.Print('Verifying bucket gs://{}...'.format(bucket_name))

  list_req = client.messages.StorageBucketsListRequest(
      project=owner_project,
      prefix=bucket_name,
  )
  try:
    matched_bucket = next(
        (
            b
            for b in list_pager.YieldFromList(
                client.client.buckets, list_req, batch_size=None
            )
            if b.id == bucket_name or b.name == bucket_name
        ),
        None,
    )
  except apitools_exceptions.HttpError as err:
    raise BucketVerificationError(
        'Bucket gs://{} is not owned by project {} (or you do not have'
        ' permission to list buckets in that project): {}'.format(
            bucket_name, owner_project, err
        )
    ) from err

  if matched_bucket is None:
    raise BucketVerificationError(
        'Bucket gs://{} is not owned by project {} (or you do not have'
        ' permission to list buckets in that project).'.format(
            bucket_name, owner_project
        )
    )

  if (
      matched_bucket.iamConfiguration
      and matched_bucket.iamConfiguration.publicAccessPrevention
      == _PUBLIC_ACCESS_PREVENTION_ENFORCED
  ):
    return obj_ref

  try:
    policy = client.GetIamPolicy(obj_ref.bucket_ref)
  except apitools_exceptions.HttpError as err:
    raise BucketVerificationError(
        'Failed to inspect IAM policy for bucket gs://{} (Public Access'
        ' Prevention is not enforced on the bucket, and you do not have'
        ' storage.buckets.getIamPolicy permission; either enforce Public Access'
        ' Prevention on the bucket or grant roles/storage.admin): {}'.format(
            bucket_name, err
        )
    ) from err

  for binding in policy.bindings or []:
    if any(member in _PUBLIC_IAM_MEMBERS for member in binding.members or []):
      raise BucketVerificationError(
          'Bucket gs://{} has public access (allUsers or'
          ' allAuthenticatedUsers).'.format(bucket_name)
      )

  return obj_ref


def CleanDumperArgs(dumper_args):
  """Returns forwarded dumper arguments with any leading '--' separator removed.

  Args:
    dumper_args: list[str] or None, Positional remainder arguments.

  Returns:
    list[str], Cleaned list of arguments to forward to the dumper.
  """
  if not dumper_args:
    return []
  cleaned = list(dumper_args)
  if cleaned and cleaned[0] == '--':
    cleaned = cleaned[1:]
  return cleaned


def _HasUrlCredentials(url_value):
  """Returns True if `url_value` appears to embed a password or userinfo."""
  if not url_value:
    return False
  if _URL_CREDENTIAL_PATTERN.search(url_value):
    return True
  decoded = six.moves.urllib.parse.unquote(url_value)
  return decoded != url_value and bool(_URL_CREDENTIAL_PATTERN.search(decoded))


def _ParseDumperOptionToken(arg):
  """Splits a `-opt`/`--opt[=val]` dumper token into `(name, value)`."""
  if not arg.startswith('-') or arg in ('-', '--'):
    return None, None
  stripped = arg[2:] if arg.startswith('--') else arg[1:]
  if '=' in stripped:
    opt_name, value = stripped.split('=', 1)
    return opt_name, value
  return stripped, None


def _MatchesOptionPrefix(opt_name, full_name, min_prefix_len):
  """Returns True if `opt_name` is an unambiguous JOptSimple prefix."""
  return (
      bool(opt_name)
      and len(opt_name) >= min_prefix_len
      and full_name.startswith(opt_name.lower())
  )


def _IsInlineSecretOption(opt_name):
  """Returns True if `opt_name` matches a disallowed inline secret option."""
  return any(
      _MatchesOptionPrefix(opt_name, full_name, min_len)
      for full_name, min_len in _INLINE_SECRET_OPTION_PREFIXES
  )


def _LooksLikeDumperOption(token):
  """Returns True if `token` is parsed as an option by JOptSimple."""
  return token.startswith('-') and token != '-'


def _IsLongDumperOption(token):
  """Returns True if `token` is an unambiguous `--<option>` flag."""
  return bool(_LONG_OPTION_TOKEN_PATTERN.match(token))


def _ScanDumperArgs(dumper_args):
  """Scans args for inline secrets, URL credentials, and bare `--password`.

  Args:
    dumper_args: list[str] or None, Positional remainder arguments.

  Returns:
    tuple[list[str], int, str | None], A `(non_secret_args, bare_password_count,
    inline_error)` triple where `inline_error` is a static error message (never
    containing secret values) for the first disallowed inline credential found,
    or None if none were found.
  """
  cleaned = CleanDumperArgs(dumper_args)
  non_secret_args = []
  bare_password_count = 0
  i = 0
  while i < len(cleaned):
    arg = cleaned[i]
    opt_name, eq_value = _ParseDumperOptionToken(arg)

    if _MatchesOptionPrefix(opt_name, _URL_OPTION_NAME, _URL_MIN_PREFIX_LEN):
      if eq_value is not None:
        if _HasUrlCredentials(eq_value):
          return [], 0, _CLOUD_URL_CREDENTIAL_ERROR
        non_secret_args.append(arg)
        i += 1
        continue
      if i + 1 < len(cleaned) and not _LooksLikeDumperOption(cleaned[i + 1]):
        if _HasUrlCredentials(cleaned[i + 1]):
          return [], 0, _CLOUD_URL_CREDENTIAL_ERROR
        non_secret_args.extend([arg, cleaned[i + 1]])
        i += 2
        continue
      non_secret_args.append(arg)
      i += 1
      continue

    if _IsInlineSecretOption(opt_name):
      return [], 0, _CLOUD_INLINE_SECRET_ERROR

    if _MatchesOptionPrefix(
        opt_name, _PASSWORD_OPTION_NAME, _PASSWORD_MIN_PREFIX_LEN
    ):
      if eq_value is not None:
        return [], 0, _CLOUD_INLINE_PASSWORD_ERROR
      if i + 1 < len(cleaned) and not _IsLongDumperOption(cleaned[i + 1]):
        return [], 0, _CLOUD_INLINE_PASSWORD_ERROR
      bare_password_count += 1
      i += 1
      continue

    non_secret_args.append(arg)
    i += 1

  return non_secret_args, bare_password_count, None


def ParseCloudDumperArgs(dumper_args):
  """Validates forwarded arguments for cloud mode and strips bare `--password`.

  Rejects inline `--password=VALUE`, `--password VALUE`, duplicate `--password`
  flags, inline secret flags (`--iam-secretaccesskey`, `--iam-sessiontoken`,
  `--private-key-password`), credentials embedded in `--url`, newline characters
  (which `launcher.sh` splits on), local `@file` response files, and
  cloud-unsafe dumper flags (`--output`, `--save-response-file`) so secrets and
  outputs are never leaked or redirected outside verified paths.

  Args:
    dumper_args: list[str] or None, Positional remainder arguments.

  Returns:
    tuple[list[str], bool], A `(non_secret_args, prompt_requested)` pair where
    `prompt_requested` is True if a bare `--password` flag was present.

  Raises:
    calliope_exceptions.InvalidArgumentException: If an inline secret/password,
      duplicate `--password` flag, credential-bearing `--url`, newline-bearing
      argument, local `@file` response file, `--output`, or
      `--save-response-file` is found.
  """
  non_secret_args, bare_password_count, inline_error = _ScanDumperArgs(
      dumper_args
  )
  if inline_error is not None:
    raise calliope_exceptions.InvalidArgumentException(
        'EXTRACTOR_ARGS', inline_error
    )
  if any('\n' in arg or '\r' in arg for arg in non_secret_args):
    raise calliope_exceptions.InvalidArgumentException(
        'EXTRACTOR_ARGS', _CLOUD_NEWLINE_ARG_ERROR
    )
  if any(arg.startswith('@') for arg in non_secret_args):
    raise calliope_exceptions.InvalidArgumentException(
        'EXTRACTOR_ARGS', _CLOUD_RESPONSE_FILE_ERROR
    )
  for arg in non_secret_args:
    opt_name, _ = _ParseDumperOptionToken(arg)
    for full_name, min_len, err_msg in _CLOUD_DISALLOWED_OPTION_PREFIXES:
      if _MatchesOptionPrefix(opt_name, full_name, min_len):
        raise calliope_exceptions.InvalidArgumentException(
            'EXTRACTOR_ARGS', err_msg
        )
  if bare_password_count > 1:
    raise calliope_exceptions.InvalidArgumentException(
        'EXTRACTOR_ARGS', _CLOUD_DUPLICATE_PASSWORD_ERROR
    )
  return non_secret_args, bare_password_count == 1


def HasInlinePasswordArg(dumper_args):
  """Returns True if args contain an inline secret or URL credential."""
  _, _, inline_error = _ScanDumperArgs(dumper_args)
  return inline_error is not None
