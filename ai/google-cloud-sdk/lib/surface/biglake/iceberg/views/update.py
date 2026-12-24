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
"""The update command for BigLake Iceberg REST catalogs views."""

import copy
import json
import textwrap

from googlecloudsdk.api_lib.biglake import util
from googlecloudsdk.calliope import base
from googlecloudsdk.calliope import exceptions as calliope_exceptions
from googlecloudsdk.command_lib.biglake import arguments
from googlecloudsdk.command_lib.biglake import flags
from googlecloudsdk.core import exceptions
from googlecloudsdk.core import log
from googlecloudsdk.core import yaml

help_text = textwrap.dedent("""\
    To add or update properties in a view `my-view` in parent catalog `my-catalog` and namespace `my-namespace`, with properties `key1=value1,key2=value2`, run:

      $ {command} my-view --namespace=my-namespace --catalog=my-catalog --update-properties=key1=value1,key2=value2

    To remove properties `key1,key2` from a view, run:

      $ {command} my-view --namespace=my-namespace --catalog=my-catalog --remove-properties=key1,key2

    To clear all properties from a view, run:

      $ {command} my-view --namespace=my-namespace --catalog=my-catalog --clear-properties

    To add or update a Spark SQL representation on a view while preserving existing representations and schema (use inline JSON/YAML or a file rather than `key=value` shorthand for SQL containing commas, quotes, or colons), run:

      $ {command} my-view --namespace=my-namespace --catalog=my-catalog --update-representations='{"dialect": "spark", "sql": "SELECT id, name FROM my_table"}'

    To remove a Spark SQL representation from a view (requires view property `replace.drop-dialect.allowed=true`), run:

      $ {command} my-view --namespace=my-namespace --catalog=my-catalog --remove-representations=spark

    To update a view using a commit request from `view_update.json`, run:

      $ {command} my-view --namespace=my-namespace --catalog=my-catalog --update-from-file=view_update.json
    """)


def _IsInt(value):
  """Returns True if value is an integer and not a boolean."""
  return isinstance(value, int) and not isinstance(value, bool)


def _LoadCommitRequestFromFile(file_path):
  """Loads and validates a CommitViewRequest from a JSON or YAML file."""
  if not file_path:
    raise calliope_exceptions.InvalidArgumentException(
        '--update-from-file',
        'Update file path cannot be empty.',
    )
  try:
    commit_request = yaml.load_path(file_path, version=yaml.VERSION_1_2)
  except yaml.FileLoadError as e:
    raise exceptions.Error(
        f'Failed to read update file [{file_path}]: {e.inner_error}'
    ) from e
  except yaml.YAMLParseError as e:
    raise exceptions.Error(
        f'Failed to parse JSON or YAML from file [{file_path}]: {e.inner_error}'
    ) from e

  if not isinstance(commit_request, dict):
    raise calliope_exceptions.InvalidArgumentException(
        '--update-from-file',
        f'Update file [{file_path}] must contain a JSON or YAML object.',
    )
  if 'updates' not in commit_request or not isinstance(
      commit_request['updates'], list
  ):
    raise calliope_exceptions.InvalidArgumentException(
        '--update-from-file',
        f'View updates must be specified as a list in file [{file_path}] '
        'via the "updates" field.',
    )
  if 'requirements' in commit_request and not isinstance(
      commit_request['requirements'], list
  ):
    raise calliope_exceptions.InvalidArgumentException(
        '--update-from-file',
        f'View requirements must be specified as a list in file [{file_path}] '
        'via the "requirements" field.',
    )
  try:
    json.dumps(commit_request, allow_nan=False)
  except (TypeError, ValueError) as e:
    raise calliope_exceptions.InvalidArgumentException(
        '--update-from-file',
        f'Update file [{file_path}] contains values that cannot be serialized '
        f'to JSON: {e}',
    ) from e
  return commit_request


def _NormalizeRepresentations(raw_representations):
  """Validates and normalizes --update-representations flag values."""
  if not raw_representations:
    raise calliope_exceptions.InvalidArgumentException(
        '--update-representations',
        'At least one representation must be specified.',
    )
  normalized = []
  seen_dialects = set()
  for rep in raw_representations:
    rep_type = rep.get('type', 'sql')
    if rep_type != 'sql':
      raise calliope_exceptions.InvalidArgumentException(
          '--update-representations',
          f'Unsupported representation type [{rep_type}]. Only "sql" is '
          'supported.',
      )
    raw_dialect = rep.get('dialect')
    if not isinstance(raw_dialect, str) or not raw_dialect.strip():
      raise calliope_exceptions.InvalidArgumentException(
          '--update-representations',
          'Representation "dialect" must not be empty.',
      )
    dialect = raw_dialect.strip()
    sql = rep.get('sql')
    if not isinstance(sql, str) or not sql.strip():
      raise calliope_exceptions.InvalidArgumentException(
          '--update-representations',
          'Representation "sql" must not be empty.',
      )
    lower_dialect = dialect.lower()
    if lower_dialect in seen_dialects:
      raise calliope_exceptions.InvalidArgumentException(
          '--update-representations',
          f'Duplicate representation dialect [{dialect}] specified.',
      )
    seen_dialects.add(lower_dialect)
    normalized.append({
        'type': 'sql',
        'dialect': dialect,
        'sql': sql,
    })
  return normalized


def _NormalizeRemovedDialects(raw_dialects, updated_representations):
  """Validates and normalizes --remove-representations dialect names."""
  if not raw_dialects:
    raise calliope_exceptions.InvalidArgumentException(
        '--remove-representations',
        'Representation dialect to remove must not be empty.',
    )
  updated_dialects = {rep['dialect'].lower() for rep in updated_representations}
  dialects = []
  seen = set()
  for raw_dialect in raw_dialects:
    dialect = raw_dialect.strip()
    if not dialect:
      raise calliope_exceptions.InvalidArgumentException(
          '--remove-representations',
          'Representation dialect to remove must not be empty.',
      )
    lower_dialect = dialect.lower()
    if lower_dialect in updated_dialects:
      raise calliope_exceptions.InvalidArgumentException(
          '--remove-representations',
          f'Dialect [{dialect}] cannot be both updated and removed in the same '
          'update.',
      )
    if lower_dialect not in seen:
      seen.add(lower_dialect)
      dialects.append(dialect)
  return dialects


def _FindCurrentViewVersion(metadata):
  """Returns the active view-version dict from metadata, or None."""
  current_version_id = metadata.get('current-version-id')
  versions = metadata.get('versions')
  if current_version_id is None or not isinstance(versions, list):
    return None
  for version in versions:
    if (
        isinstance(version, dict)
        and version.get('version-id') == current_version_id
    ):
      return version
  return None


def _GetCurrentSchemaId(metadata, current_version):
  """Returns the active schema ID from metadata or current_version, or None."""
  if _IsInt(metadata.get('current-schema-id')):
    return metadata['current-schema-id']
  if current_version and _IsInt(current_version.get('schema-id')):
    return current_version['schema-id']
  return None


def _BuildUpdatedViewVersion(
    metadata,
    current_version,
    namespace_id,
    new_representations,
    removed_dialects,
):
  """Builds a new ViewVersion applying representation updates and removals."""
  by_dialect = {rep['dialect'].lower(): rep for rep in new_representations}
  removed_lower = {dialect.lower() for dialect in removed_dialects}
  found_removed_dialects = set()
  merged_dialects = set()
  merged_representations = []

  existing_reps = current_version.get('representations', [])
  if isinstance(existing_reps, list):
    for existing_rep in existing_reps:
      if (
          isinstance(existing_rep, dict)
          and existing_rep.get('type') == 'sql'
          and isinstance(existing_rep.get('dialect'), str)
      ):
        lower_dialect = existing_rep['dialect'].lower()
        if lower_dialect in removed_lower:
          found_removed_dialects.add(lower_dialect)
          continue
        if lower_dialect in by_dialect:
          merged_representations.append(by_dialect[lower_dialect])
          merged_dialects.add(lower_dialect)
          continue
      merged_representations.append(copy.deepcopy(existing_rep))

  for dialect in removed_dialects:
    if dialect.lower() not in found_removed_dialects:
      raise calliope_exceptions.InvalidArgumentException(
          '--remove-representations',
          f'No representation with dialect [{dialect}] found in the current '
          'view version.',
      )

  for rep in new_representations:
    if rep['dialect'].lower() not in merged_dialects:
      merged_representations.append(rep)

  if not merged_representations:
    raise calliope_exceptions.InvalidArgumentException(
        '--remove-representations',
        'Cannot remove all representations from a view. At least one '
        'representation must remain.',
    )

  schema_id = _GetCurrentSchemaId(metadata, current_version)
  if schema_id is None:
    schema_id = 0

  if isinstance(current_version.get('default-namespace'), list):
    default_namespace = list(current_version['default-namespace'])
  else:
    default_namespace = [namespace_id]

  view_version = {
      'schema-id': schema_id,
      'default-namespace': default_namespace,
      'representations': merged_representations,
  }
  if current_version.get('default-catalog') is not None:
    view_version['default-catalog'] = current_version['default-catalog']
  if (
      isinstance(current_version.get('summary'), dict)
      and current_version['summary']
  ):
    view_version['summary'] = dict(current_version['summary'])
  return view_version


def _BuildCommitRequestFromFlags(
    args, catalog_id, namespace_id, view_id, project_id
):
  """Fetches current view metadata and builds an OCC CommitViewRequest."""
  new_representations = []
  if args.update_representations is not None:
    new_representations = _NormalizeRepresentations(args.update_representations)
  removed_dialects = []
  if args.remove_representations is not None:
    removed_dialects = _NormalizeRemovedDialects(
        args.remove_representations, new_representations
    )
  has_rep_updates = bool(new_representations or removed_dialects)

  raw_metadata = util.GetView(
      catalog_id, namespace_id, view_id, project_id=project_id
  )
  try:
    view_data = json.loads(raw_metadata)
  except ValueError as e:
    raise util.HttpRequestFailError(
        f'Failed to parse HTTP response as JSON: {e}'
    ) from e
  metadata = view_data.get('metadata', view_data)

  requirements = []
  view_uuid = metadata.get('view-uuid')
  if view_uuid:
    requirements.append({'type': 'assert-view-uuid', 'uuid': view_uuid})

  current_version = None
  if has_rep_updates:
    current_version = _FindCurrentViewVersion(metadata)
    if current_version is None:
      raise exceptions.Error(
          'Current view version '
          f"[{metadata.get('current-version-id')}] was not found in view "
          'metadata; cannot safely update representations.'
      )
    versions = metadata.get('versions')
    if isinstance(versions, list) and versions:
      version_ids = [
          v['version-id']
          for v in versions
          if isinstance(v, dict) and _IsInt(v.get('version-id'))
      ]
      if version_ids:
        requirements.append({
            'type': 'assert-last-assigned-version-id',
            'last-assigned-version-id': max(version_ids),
        })
    schema_id = _GetCurrentSchemaId(metadata, current_version)
    if schema_id is not None:
      requirements.append({
          'type': 'assert-current-schema-id',
          'current-schema-id': schema_id,
      })

  current_properties = metadata.get('properties', {})
  updates = []
  removals = []
  if args.clear_properties:
    removals.extend(current_properties.keys())
  if args.remove_properties:
    for prop in args.remove_properties:
      if prop not in removals:
        removals.append(prop)

  if removals:
    updates.append({'action': 'remove-properties', 'removals': removals})

  if args.update_properties:
    updates.append(
        {'action': 'set-properties', 'updates': args.update_properties}
    )

  if has_rep_updates:
    updates.append({
        'action': 'add-view-version',
        'view-version': _BuildUpdatedViewVersion(
            metadata,
            current_version,
            namespace_id,
            new_representations,
            removed_dialects,
        ),
    })
    updates.append({
        'action': 'set-current-view-version',
        'view-version-id': -1,
    })

  return {
      'identifier': {
          'name': view_id,
          'namespace': [namespace_id],
      },
      'requirements': requirements,
      'updates': updates,
  }


@base.ReleaseTracks(base.ReleaseTrack.ALPHA, base.ReleaseTrack.BETA)
@base.DefaultUniverseOnly
@base.RegionalEndpointsSupported
class Update(base.UpdateCommand):
  """Update a BigLake Iceberg view."""

  detailed_help = {
      'EXAMPLES': help_text,
  }

  @classmethod
  def Args(cls, parser):
    flags.AddViewResourceArg(parser, 'to update', positional=True)
    arguments.AddViewUpdateArgs(parser)

  def Run(self, args):
    view_ref = args.CONCEPTS.view.Parse()
    catalog_id = view_ref.catalogsId
    namespace_id = view_ref.namespacesId
    view_id = view_ref.viewsId
    project_id = view_ref.projectsId

    if args.IsSpecified('update_from_file'):
      commit_request = _LoadCommitRequestFromFile(args.update_from_file)
    else:
      commit_request = _BuildCommitRequestFromFlags(
          args, catalog_id, namespace_id, view_id, project_id
      )

    response_json = util.UpdateView(
        catalog_id,
        namespace_id,
        view_id,
        commit_request,
        project_id=project_id,
    )
    view_name = util.GetViewName(
        catalog_id, namespace_id, view_id, project_id=project_id
    )
    log.UpdatedResource(view_name, 'view')
    return json.loads(response_json)
