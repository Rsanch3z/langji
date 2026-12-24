#!/usr/bin/env python
"""An adapter that takes a bq command with flags and executes it with gcloud."""

import os
from typing import Dict, Optional, Union

from absl import flags
from absl import logging

import bq_auth_flags
import bq_flags
import bq_utils
from gcloud_wrapper import bq_to_gcloud_adapter
from gcloud_wrapper import supported_gcloud_commands


def _is_default_credential_file(value: object) -> bool:
  """Returns whether value matches the default credential_file path."""
  default = bq_auth_flags.CREDENTIAL_FILE.default
  if not isinstance(value, str) or not value or not default:
    return False
  return os.path.normpath(os.path.expanduser(value)) == os.path.normpath(
      os.path.expanduser(default)
  )


def _should_reject_auth_flag(flag_holder: flags.FlagHolder) -> bool:
  """Returns whether an explicitly set auth flag blocks gcloud delegation."""
  if flag_holder is bq_auth_flags.USE_GOOGLE_AUTH:
    return not flag_holder.value
  if flag_holder is bq_auth_flags.CREDENTIAL_FILE:
    return not (
        bq_auth_flags.USE_GOOGLE_AUTH.value
        and _is_default_credential_file(flag_holder.value)
    )
  return True


# TODO(user): Close out design discussion in comment thread from cl/659752136.
# Should this be here, or part of `GlobalFlagsMap.map_to_gcloud_global_flags`?
def _unpack_bq_global_flags() -> Dict[str, Union[str, int, bool]]:
  """Returns the bq_global_flags from the bq flags."""
  bq_global_flags = {}

  def unpack_flag_holder(flag_holder: flags.FlagHolder, key_name: str) -> None:
    if flag_holder.present and flag_holder.value is not None:
      bq_global_flags[key_name] = flag_holder.value

  unpack_flag_holder(bq_flags.FORMAT, 'format')
  unpack_flag_holder(bq_flags.PROJECT_ID, 'project_id')
  unpack_flag_holder(bq_auth_flags.QUOTA_PROJECT_ID, 'quota_project_id')
  unpack_flag_holder(bq_flags.UNIVERSE_DOMAIN, 'universe_domain')
  unpack_flag_holder(bq_flags.HTTPLIB2_DEBUGLEVEL, 'httplib2_debuglevel')
  try:
    unpack_flag_holder(logging.VERBOSITY, 'verbosity')
  except AttributeError:
    # Some versions of absl.logging don't have VERBOSITY.
    pass
  unpack_flag_holder(bq_flags.APILOG, 'apilog')

  # Unsupported flags: fail closed whenever explicitly set via CLI or
  # .bigqueryrc, except for explicit Google Auth defaults (`--use_google_auth`
  # and the default `credential_file` written by `bq init`).
  unpack_flag_holder(bq_flags.MTLS, 'mtls')
  unpack_flag_holder(bq_flags.API, 'api')
  for auth_flag_holder in supported_gcloud_commands.UNSUPPORTED_AUTH_FLAGS:
    if _should_reject_auth_flag(auth_flag_holder):
      unpack_flag_holder(auth_flag_holder, auth_flag_holder.name)

  return bq_global_flags


def run_bq_command_using_gcloud(
    resource: str,
    bq_command: str,
    bq_command_flags: Dict[str, str],
    identifier: Optional[str] = None,
) -> int:
  """Executes a bq command via gcloud using unpacked global flags."""
  bq_utils.ProcessBigqueryrc()
  bq_global_flags = _unpack_bq_global_flags()
  dry_run = False  # pylint: disable=unused-variable
  return bq_to_gcloud_adapter.run_bq_command_using_gcloud(
      resource=resource,
      bq_command=bq_command,
      bq_global_flags=bq_global_flags,  # pyrefly: ignore[bad-argument-type]
      bq_command_flags=bq_command_flags,
      identifier=identifier,
      dry_run=dry_run,
  )
