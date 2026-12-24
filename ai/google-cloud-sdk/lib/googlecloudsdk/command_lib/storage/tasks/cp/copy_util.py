# -*- coding: utf-8 -*- #
# Copyright 2022 Google LLC. All Rights Reserved.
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
"""General utilities for copies."""


import datetime
import ntpath
import os
import pathlib
import unicodedata

from googlecloudsdk.api_lib.storage import cloud_api
from googlecloudsdk.api_lib.storage import errors as api_errors
from googlecloudsdk.command_lib.storage import errors as command_errors
from googlecloudsdk.command_lib.storage import manifest_util
from googlecloudsdk.command_lib.storage import storage_url
from googlecloudsdk.command_lib.storage.resources import resource_reference
from googlecloudsdk.command_lib.storage.resources import resource_util
from googlecloudsdk.command_lib.storage.tasks import task
from googlecloudsdk.core import exceptions
from googlecloudsdk.core import log
from googlecloudsdk.core import properties
from googlecloudsdk.core.util import platforms

_EARLY_DELETION_MINIMUM_DAYS = {
    'nearline': 30,
    'coldline': 90,
    'archive': 365,
}


class CopyTask(task.Task):
  """Parent task that handles common attributes and an __init__ status print."""

  def __init__(
      self,
      source_resource,
      destination_resource,
      print_created_message=False,
      print_source_version=False,
      user_request_args=None,
      verbose=False,
  ):
    """Initializes task.

    Args:
      source_resource (resource_reference.Resource): Source resource to copy.
      destination_resource (resource_reference.Resource): Target resource to
        copy to.
      print_created_message (bool): Print a message containing the URL of the
        copy result.
      print_source_version (bool): Print source object version in status message
        enabled by the `verbose` kwarg.
      user_request_args (UserRequestArgs|None): Various user-set values
        typically converted to an API-specific RequestConfig.
      verbose (bool): Print a "copying" status message on initialization.
    """
    super(CopyTask, self).__init__()
    self._source_resource = source_resource
    self._destination_resource = destination_resource
    self._print_created_message = print_created_message
    self._print_source_version = print_source_version
    self._user_request_args = user_request_args
    self._verbose = verbose

    self._send_manifest_messages = bool(
        self._user_request_args and self._user_request_args.manifest_path
    )

    if verbose:
      if self._print_source_version:
        source_string = source_resource.storage_url.url_string
      else:
        source_string = source_resource.storage_url.versionless_url_string
      log.status.Print(
          'Copying {} to {}'.format(
              source_string,
              destination_resource.storage_url.versionless_url_string,
          )
      )

  def _print_created_message_if_requested(self, resource):
    if self._print_created_message:
      log.status.Print('Created: {}'.format(resource))


class ObjectCopyTask(CopyTask):
  """Parent task that handles common attributes for object copy tasks."""

  def __init__(
      self,
      source_resource,
      destination_resource,
      posix_to_set=None,
      print_created_message=False,
      print_source_version=False,
      user_request_args=None,
      verbose=False,
  ):
    """Initializes task.

    Args:
      source_resource (resource_reference.Resource): See parent class.
      destination_resource (resource_reference.Resource): See parent class.
      posix_to_set (PosixAttributes|None): POSIX info set as custom cloud
        metadata on target.
      print_created_message (bool): See parent class.
      print_source_version (bool): See parent class.
      user_request_args (UserRequestArgs|None): See parent class.
      verbose (bool): Print a "copying" status message on initialization.
    """
    self._posix_to_set = posix_to_set
    # Set before super().__init__ call because otherwise the attribute won't be
    # available for the _get_source_string_for_status_message call.
    self._print_source_version = print_source_version

    super(ObjectCopyTask, self).__init__(
        source_resource,
        destination_resource,
        print_created_message,
        print_source_version,
        user_request_args,
        verbose,
    )


class _ExitHandlerMixin:
  """Provides an exit handler for copy tasks."""

  def exit_handler(self, error=None, task_status_queue=None):
    """Send copy result info to manifest if requested."""
    if error and self._send_manifest_messages:
      if not task_status_queue:
        raise command_errors.Error(
            'Unable to send message to manifest for source: {}'.format(
                self._source_resource
            )
        )
      manifest_util.send_error_message(task_status_queue, self._source_resource,
                                       self._destination_resource, error)


class CopyTaskWithExitHandler(
    # _ExitHandlerMixin must precede CopyTask, otherwise task.Task.exit_hander
    # overrides the intended implementation.
    _ExitHandlerMixin,
    CopyTask,
):
  """Parent task with an exit handler for non-object copy tasks."""


class ObjectCopyTaskWithExitHandler(_ExitHandlerMixin, ObjectCopyTask):
  """Parent task with an exit handler for object copy tasks."""


def get_no_clobber_message(destination_url):
  """Returns standardized no clobber warning."""
  return 'Skipping existing destination item (no-clobber): {}'.format(
      destination_url)


def check_for_cloud_clobber(user_request_args, api_client,
                            destination_resource):
  """Returns if cloud destination object exists if no-clobber enabled."""
  if not (user_request_args and user_request_args.no_clobber):
    return False
  try:
    api_client.get_object_metadata(
        destination_resource.storage_url.bucket_name,
        destination_resource.storage_url.resource_name,
        fields_scope=cloud_api.FieldsScope.SHORT)
  except api_errors.NotFoundError:
    return False
  return True


def get_generation_match_value(request_config):
  """Prioritizes user-input generation over no-clobber zero value."""
  if request_config.precondition_generation_match is not None:
    return request_config.precondition_generation_match
  if request_config.no_clobber:
    return 0
  return None


def raise_if_mv_early_deletion_fee_applies(object_resource):
  """Raises error if Google Cloud Storage object will incur an extra charge."""
  if isinstance(object_resource, resource_reference.FolderResource):
    return
  if not (properties.VALUES.storage.check_mv_early_deletion_fee.GetBool() and
          object_resource.storage_url.scheme is storage_url.ProviderPrefix.GCS
          and object_resource.creation_time and
          object_resource.storage_class in _EARLY_DELETION_MINIMUM_DAYS):
    return

  minimum_lifetime = _EARLY_DELETION_MINIMUM_DAYS[
      object_resource.storage_class.lower()]
  creation_datetime_utc = resource_util.convert_datetime_object_to_utc(
      object_resource.creation_time)
  current_datetime_utc = resource_util.convert_datetime_object_to_utc(
      datetime.datetime.now())

  if current_datetime_utc < creation_datetime_utc + datetime.timedelta(
      days=minimum_lifetime):
    raise exceptions.Error(
        ('Deleting {} may incur an early deletion charge. Note: the source'
         ' object of a mv operation is deleted.\nThe object appears to have'
         ' been created on {}, and the minimum time before deletion for the {}'
         ' storage class is {} days.\nTo allow deleting the object anyways, run'
         ' "gcloud config set storage/check_mv_early_deletion_fee False"'
        ).format(object_resource, object_resource.creation_time,
                 object_resource.storage_class, minimum_lifetime))


def get_path_module():
  """Returns the path module matching the active OS path separator."""
  # Matches os.path at runtime while supporting cross-OS unit tests that mock
  # os.sep without replacing os.path.
  return ntpath if os.sep == '\\' else os.path


def get_tilde_prefix(path, path_module):
  """Returns the leading '~' or '~user' segment if path starts with '~'."""
  if not path.startswith('~'):
    return ''
  if path_module.altsep:
    path = path.replace(path_module.altsep, path_module.sep)
  return path.split(path_module.sep, 1)[0]


def _is_outside_destination_bounds(
    raw_path, destination_path_str, path_module, is_directory_download
):
  """Checks lexical path containment for one path interpretation."""
  raw_norm = path_module.normpath(raw_path)
  dest_norm = path_module.normpath(destination_path_str)

  if is_directory_download:
    # Reject drive or UNC prefix changes before abspath adds the CWD drive
    # (catches 'C:file', 'C:\...', and '\\server\share' against '.').
    raw_drive, _ = path_module.splitdrive(raw_norm)
    dest_drive, _ = path_module.splitdrive(dest_norm)
    if dest_drive.lower() != raw_drive.lower():
      return True

  container = path_module.abspath(raw_norm)
  destination_path = path_module.abspath(dest_norm)

  # For single-file explicit renames (e.g. `cp gs://b/../a.txt ./b.txt`),
  # landing exactly on the target file path is intended behavior.
  if not is_directory_download:
    return destination_path != container

  container_prefix = (
      container
      if container.endswith(path_module.sep)
      else container + path_module.sep
  )
  if destination_path in (container, container_prefix):
    return True
  return not destination_path.startswith(container_prefix)


def should_skip_file_download_if_outside_destination(
    source_resource_url,
    source_expanded_url,
    destination_url,
    raw_destination_url,
    is_container_download=False,
):
  """Returns True if the file downloads outside the destination directory."""
  # If this is not a cloud-to-local-file download, we can skip this check.
  if not (
      isinstance(source_resource_url, storage_url.CloudUrl)
      and isinstance(destination_url, storage_url.FileUrl)
      and isinstance(raw_destination_url, storage_url.FileUrl)
      # A resource_name check prevents abspath('') from defaulting to CWD.
      and raw_destination_url.resource_name
  ):
    return False

  path_module = get_path_module()
  source_key = source_resource_url.resource_name
  raw_dest_name = raw_destination_url.resource_name
  dest_name = destination_url.resource_name

  # If downloading into a directory, keys starting with '..' are inherently
  # outside-directory references. Check this before bounds normalization because
  # non-recursive cp extracts only the basename for the local destination path.
  is_recursive_download = (
      source_resource_url.versionless_url_string
      != source_expanded_url.versionless_url_string
  )
  is_directory_download = (
      is_container_download
      or is_recursive_download
      or raw_dest_name.endswith(path_module.sep)
      or raw_destination_url.isdir()
  )

  if is_directory_download:
    normalized_key = (
        source_key.replace('\\', '/')
        if path_module.sep == '\\'
        else source_key
    )
    key_for_start_check = normalized_key.lstrip('/')
    if key_for_start_check == '..' or key_for_start_check.startswith('../'):
      return True

    dest_tilde = get_tilde_prefix(dest_name, path_module)
    if dest_tilde and dest_tilde != get_tilde_prefix(
        raw_dest_name, path_module
    ):
      return True

  # Download tasks call ExpandHomeDir on destination paths and os.remove on
  # raw paths, so '~' paths must stay in bounds both expanded and literally.
  if _is_outside_destination_bounds(
      path_module.expanduser(raw_dest_name),
      path_module.expanduser(dest_name),
      path_module,
      is_directory_download,
  ):
    return True

  if (raw_dest_name.startswith('~') or dest_name.startswith('~')) and (
      _is_outside_destination_bounds(
          raw_dest_name,
          dest_name,
          path_module,
          is_directory_download,
      )
  ):
    return True

  return False


class PreserveSymlinksDownloadTracker:
  """Tracks symlink downloads to avoid writing files through them."""

  def __init__(self, raw_destination_url):
    # Expand any leading '~' (leaves other paths unchanged) and wrap as a Path
    # so relative_to() and .parents can inspect folders inside it.
    self._destination_root = pathlib.Path(
        os.path.expanduser(raw_destination_url.resource_name)
    )
    self._is_macos = (
        platforms.OperatingSystem.Current() == platforms.OperatingSystem.MACOSX
    )
    # Symlinks already scheduled for download in this command (workers may not
    # have created them on disk yet when the next file is checked).
    self._scheduled_symlinks = set()

  def should_skip_download(self, destination_url, is_symlink=False):
    """Returns True if destination_url could write through a symlink."""
    try:
      # Strip destination_root so we only inspect folders inside it. For
      # example, if destination_root is /tmp/dest (/tmp -> /private/tmp on
      # macOS) or a symlinked dir on Linux, relative_to() keeps only the path
      # under dest so symlinks at/above destination_root are not falsely
      # skipped, and '..' segments stay intact (unlike os.path.relpath).
      relative_path = pathlib.Path(
          os.path.expanduser(destination_url.resource_name)
      ).relative_to(self._destination_root)
    except ValueError:
      return True

    # relative_to() returns '.' when destination_url equals destination_root
    # (e.g. a single-file download); there are no subfolders to check.
    if relative_path == pathlib.Path('.'):
      return False

    # relative_to() keeps '..' intact, so reject paths that climb above
    # destination_root (including paths that re-enter it by name, such as
    # 'a/../../../dest/bucket/link_dir').
    cleaned_target = os.path.normpath(relative_path)
    if cleaned_target == '..' or cleaned_target.startswith('..' + os.sep):
      return True

    parents_to_check = list(relative_path.parents)
    # pathlib.Path strips trailing '/.' (e.g. 'link_dir/.' -> 'link_dir'), so
    # also check relative_path itself when the raw destination ends with '.'.
    if os.path.basename(destination_url.resource_name.rstrip(os.sep)) == '.':
      parents_to_check.insert(0, relative_path)

    for parent in parents_to_check:
      # Clean '..' inside this parent (e.g. 'dir/real/../link' -> 'dir/link').
      cleaned_parent = os.path.normpath(parent)
      # relative_path.parents ends with '.' (destination_root itself); skip it
      # so symlinked destination roots remain allowed.
      if cleaned_parent == '.':
        continue
      parent_to_lookup = cleaned_parent
      if self._is_macos:
        # On macOS (APFS, case-insensitive by default), case variants
        # ('LinkDir' vs 'linkdir') and Unicode accent encodings ('caf\u00e9' vs
        # 'cafe\u0301') refer to the same folder on disk.
        parent_to_lookup = unicodedata.normalize(
            'NFD', cleaned_parent
        ).casefold()
      if parent_to_lookup in self._scheduled_symlinks or os.path.islink(
          os.path.join(self._destination_root, cleaned_parent)
      ):
        return True

    # Record accepted symlinks so later files (including regular non-symlink
    # files) under this path are skipped by the parent check above.
    if is_symlink:
      target = cleaned_target
      if self._is_macos:
        target = unicodedata.normalize('NFD', target).casefold()
      self._scheduled_symlinks.add(target)
    return False
