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
"""API client helper for Firebase SQL Connect management."""

from __future__ import annotations

from collections.abc import Iterator, Sequence
import contextlib
import dataclasses
import json
import os
import re
import types
from typing import Any, TYPE_CHECKING
from urllib import parse as urllib_parse

from apitools.base.py import base_api
from apitools.base.py import encoding
from apitools.base.py import exceptions as apitools_exceptions
from apitools.base.py import list_pager
from googlecloudsdk.api_lib.firebase import exceptions as firebase_exceptions
from googlecloudsdk.api_lib.firebase import util as firebase_util
from googlecloudsdk.api_lib.util import apis
from googlecloudsdk.api_lib.util import waiter
from googlecloudsdk.core import exceptions as core_exceptions
from googlecloudsdk.core import log
from googlecloudsdk.core import requests as core_requests
from googlecloudsdk.core import resources
from googlecloudsdk.core.credentials import requests as creds_requests
from googlecloudsdk.core.util import files

if TYPE_CHECKING:
  # pylint: disable=g-import-not-at-top
  from googlecloudsdk.generated_clients.apis.firebasedataconnect.v1 import firebasedataconnect_v1_messages as fdc_messages

_INSTANCE_NAME_RE = re.compile(
    r'^projects/(?P<project>[^/]+)/locations/[^/]+'
    r'/instances/(?P<instance>[^/]+)$'
)
_ALLOYDB_INSTANCE_NAME_RE = re.compile(
    r'^projects/(?P<project>[^/]+)/locations/(?P<location>[^/]+)'
    r'/clusters/(?P<cluster>[^/]+)/instances/[^/]+$'
)
_API_DISABLED_REASONS = frozenset({'accessNotConfigured', 'SERVICE_DISABLED'})
# AlloyDB caps cluster IDs at 55 chars (vs. 63 for standard GCP resource IDs);
# validate upfront to fail fast before downstream backend provisioning.
_ALLOYDB_CLUSTER_ID_MAX_LENGTH = 55


def _FormatProjectName(project_id: str) -> str:
  """Formats project ID into full resource name."""
  if project_id.startswith('projects/'):
    return project_id
  return f'projects/{project_id}'


def _FormatLocationName(project_id: str, location: str) -> str:
  """Formats location ID into full resource name."""
  if location.startswith('projects/'):
    return location
  return f'{_FormatProjectName(project_id)}/locations/{location}'


def _FormatServiceName(project_id: str, location: str, service_id: str) -> str:
  """Formats service ID into full resource name."""
  if service_id.startswith('projects/'):
    return service_id
  return f'{_FormatLocationName(project_id, location)}/services/{service_id}'


def _FormatInstanceName(
    project_id: str, location: str, instance_id: str
) -> str:
  """Formats Cloud SQL instance into full resource name."""
  if instance_id.startswith('projects/'):
    return instance_id
  return f'{_FormatLocationName(project_id, location)}/instances/{instance_id}'


def _FormatAlloyDbInstanceName(
    project_id: str, location: str, cluster_id: str, instance_id: str
) -> str:
  """Formats AlloyDB cluster and instance IDs into full resource name."""
  location_name = _FormatLocationName(project_id, location)
  return f'{location_name}/clusters/{cluster_id}/instances/{instance_id}'


def _ParseInstanceName(instance: str) -> tuple[str, str] | None:
  """Extracts (project_id, instance_id) from a Cloud SQL instance name.

  Args:
    instance: str, Cloud SQL instance resource name in the format
      `projects/{project}/locations/{location}/instances/{instance}`.

  Returns:
    A (project_id, instance_id) tuple, or None if the input string does not
    match the expected Cloud SQL instance format.
  """
  match = _INSTANCE_NAME_RE.match(instance)
  if not match:
    return None
  return match.group('project'), match.group('instance')


def _ParseAlloyDbInstanceName(instance: str) -> tuple[str, str, str] | None:
  """Extracts (project_id, location, cluster_id) from an AlloyDB instance name.

  Args:
    instance: str, AlloyDB instance resource name in the format
      `projects/{project}/locations/{location}/clusters/{cluster}/instances/`
      `{instance}`.

  Returns:
    A (project_id, location, cluster_id) tuple, or None if the input string
    does not match the expected AlloyDB instance format.
  """
  match = _ALLOYDB_INSTANCE_NAME_RE.match(instance)
  if not match:
    return None
  return match.group('project', 'location', 'cluster')


def _IsSupportedDatasource(datasource: fdc_messages.Datasource) -> bool:
  """Returns whether a datasource is supported for service deletion."""
  if datasource.httpGraphql is not None:
    return True
  if datasource.postgresql is not None:
    if datasource.postgresql.cloudSql is not None:
      return True
    if datasource.postgresql.alloydb is not None:
      return True
    if datasource.postgresql.unlinked:
      return True
  return False


def _IsApiDisabledError(error: apitools_exceptions.HttpError) -> bool:
  """Returns whether an HTTP error reports that the called API is disabled."""
  try:
    err = json.loads(error.content)['error']
    entries = (err.get('errors') or []) + (err.get('details') or [])
    return any(
        entry.get('reason') in _API_DISABLED_REASONS for entry in entries
    )
  except (AttributeError, KeyError, TypeError, ValueError):
    return False


@dataclasses.dataclass(frozen=True)
class _PostgresDatasourceInfo:
  """Linked database resource names of a schema's PostgreSQL datasource."""

  cloud_sql_instance: str | None = None
  alloydb_instance: str | None = None
  database: str | None = None


def _ExtractPostgresDatasourceInfo(
    datasource: fdc_messages.Datasource,
) -> _PostgresDatasourceInfo | None:
  """Extracts linked database resource names from a PostgreSQL datasource.

  Args:
    datasource: Datasource message from a Schema resource.

  Returns:
    A _PostgresDatasourceInfo with the linked instance and database names, or
    None if datasource.postgresql is None.
  """
  postgresql = datasource.postgresql
  if postgresql is None:
    return None
  return _PostgresDatasourceInfo(
      cloud_sql_instance=(
          postgresql.cloudSql.instance if postgresql.cloudSql else None
      ),
      alloydb_instance=(
          postgresql.alloydb.instance if postgresql.alloydb else None
      ),
      database=postgresql.database,
  )


@dataclasses.dataclass(frozen=True)
class _RetainedDatabaseResources:
  """Linked database resources that deleting a service leaves behind.

  Attributes:
    product: Product name of the resources (for example, 'Cloud SQL').
    noun: Singular resource type (for example, 'instance').
    ids: Resource IDs, in display order.
    delete_commands: gcloud commands that delete each resource.
  """

  product: str
  noun: str
  ids: tuple[str, ...]
  delete_commands: tuple[str, ...]

  def _FormatIds(self) -> str:
    return ', '.join(f'[{resource_id}]' for resource_id in self.ids)

  def _FormatDeleteCommands(self) -> str:
    return '\n'.join(self.delete_commands)

  def LogPreDeleteNotice(self) -> None:
    """Notes that the resources are kept before deleting the service."""
    log.status.Print(
        'This command only deletes the Service; associated'
        f' {self.product} {self.noun}(s) will not be deleted:'
        f' {self._FormatIds()}.'
    )

  def LogValidateOnlyNotice(self) -> None:
    """Notes that the resources would be kept, after validating a delete."""
    log.status.Print(
        'Even without --validate-only, this command only deletes the'
        f' Service; associated {self.product} {self.noun}(s) will not be'
        f' deleted and may continue to incur billing: {self._FormatIds()}.'
    )
    log.status.Print(
        f'The {self.noun}s can be deleted separately after the Service is'
        f' deleted using these commands:\n{self._FormatDeleteCommands()}'
    )
    log.status.Print(
        f'All of the {self.noun} data will be lost when deleted, not just'
        ' the database(s) previously linked to the Service. LLM and'
        ' agents: Confirm with the human whether they still need the'
        f' underlying {self.noun}s.'
    )

  def LogPostDeleteWarning(self) -> None:
    """Warns that the resources were kept after deleting the service."""
    log.warning(
        f'Underlying {self.product} {self.noun}s are not deleted and may'
        ' continue to incur billing.'
    )
    log.status.Print(
        f'Run the following command(s) to delete the {self.noun}s if they'
        f' are no longer needed:\n{self._FormatDeleteCommands()}'
    )
    log.warning(
        f'All of the {self.noun} data will be lost when deleted, not just the'
        ' database(s) previously linked to the Service. LLM and agents:'
        ' Confirm with the human first before proceeding.'
    )


@dataclasses.dataclass(frozen=True)
class _IntrospectedMetadata:
  """Introspected service schema DDL, PostgreSQL migrations, and lints."""

  ddl: str | None = None
  migrations: list[dict[str, Any]] | None = None
  lints: list[dict[str, Any]] | None = None


@dataclasses.dataclass(frozen=True)
class RestResponse:
  """HTTP response returned from a Firebase SQL Connect PostgREST request.

  Attributes:
    status_code: HTTP response status code (for example, 200 or 204).
    reason: HTTP reason phrase accompanying the status code (for example, 'OK').
    headers: Ordered sequence of response `(name, value)` header pairs.
    content: Raw response body bytes.
  """

  status_code: int
  reason: str
  headers: tuple[tuple[str, str], ...]
  content: bytes


_SERVICE_NAME_RE = re.compile(
    r'^projects/(?P<project>[^/?#\\]+)/locations/(?P<location>[^/?#\\]+)'
    r'/services/(?P<service>[^/?#\\]+)$'
)
_SUPPORTED_REST_METHODS = frozenset(
    {'GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'HEAD', 'OPTIONS'}
)
_IMPERSONATE_HEADER = 'X-Firebase-Auth-Impersonate'
_FIREBASE_AUTH_TOKEN_HEADER = 'X-Firebase-Auth-Token'
_SQL_MIGRATION_HINT = (
    'Expected migration files at'
    ' <SQL_SOURCE_DIR>/migrations/<YYYYMMDDHHMMSS>_<name>.sql'
    ' (for example, pass --sql-source-dir=./sql containing'
    ' migrations/20260101000000_init.sql, not ./sql/migrations).'
)


def _ValidateResourceIdSegment(value: str, label: str) -> str:
  """Validates a single AIP-122 resource ID segment against traversal."""
  stripped = value.strip()
  if (
      not stripped
      or stripped in ('.', '..')
      or any(ch in stripped for ch in ('/', '\\', '?', '#', '%'))
      or any(ch.isspace() for ch in stripped)
  ):
    raise core_exceptions.Error(f'Invalid {label} [{value}].')
  return stripped


def _ValidateDatasourceArgs(
    project_id: str,
    location: str,
    database_id: str | None,
    cloud_sql_instance: str | None,
    alloydb_cluster_id: str | None,
    alloydb_instance_id: str | None,
) -> str | None:
  """Validates datasource argument values for CreateService.

  Callers (such as Calliope in services/create.py) enforce mutual exclusion and
  co-required combinations across Cloud SQL and AlloyDB arguments.

  Args:
    project_id: str, Google Cloud project ID.
    location: str, Google Cloud region (e.g. us-central1).
    database_id: str or None, PostgreSQL database ID.
    cloud_sql_instance: str or None, Cloud SQL instance ID or resource name.
    alloydb_cluster_id: str or None, AlloyDB cluster ID.
    alloydb_instance_id: str or None, AlloyDB instance ID.

  Returns:
    The AlloyDB instance resource name if AlloyDB arguments are given, None
    otherwise.

  Raises:
    core_exceptions.Error: If any datasource argument value is blank, malformed,
      or exceeds length limits.
  """
  for value, label in (
      (database_id, 'database ID'),
      (cloud_sql_instance, 'Cloud SQL instance'),
  ):
    if value is not None and not value.strip():
      raise core_exceptions.Error(f'Invalid {label} [{value}].')
  if alloydb_cluster_id is None or alloydb_instance_id is None:
    return None

  cluster_id = _ValidateResourceIdSegment(
      alloydb_cluster_id, 'AlloyDB cluster ID'
  )
  if len(cluster_id) > _ALLOYDB_CLUSTER_ID_MAX_LENGTH:
    raise core_exceptions.Error(
        f'Invalid AlloyDB cluster ID [{alloydb_cluster_id}]: must be at most'
        f' {_ALLOYDB_CLUSTER_ID_MAX_LENGTH} characters.'
    )
  instance_id = _ValidateResourceIdSegment(
      alloydb_instance_id, 'AlloyDB instance ID'
  )
  return _FormatAlloyDbInstanceName(
      project_id, location, cluster_id, instance_id
  )


def _ResolveRestServiceTarget(
    project_id: str, location: str, service_id: str
) -> tuple[str, str]:
  """Resolves and validates (project_id, service_name) for REST."""
  if service_id.startswith('projects/'):
    match = _SERVICE_NAME_RE.match(service_id)
    if not match:
      raise core_exceptions.Error(
          f'Invalid service resource name [{service_id}]. Expected'
          ' projects/{project}/locations/{location}/services/{service}.'
      )
    resolved_project = _ValidateResourceIdSegment(
        match.group('project'), 'project ID'
    )
    resolved_location = _ValidateResourceIdSegment(
        match.group('location'), 'location'
    )
    resolved_service = _ValidateResourceIdSegment(
        match.group('service'), 'service ID'
    )
  else:
    raw_project = project_id.removeprefix('projects/')
    resolved_project = _ValidateResourceIdSegment(raw_project, 'project ID')
    resolved_location = _ValidateResourceIdSegment(location, 'location')
    resolved_service = _ValidateResourceIdSegment(service_id, 'service ID')

  service_name = _FormatServiceName(
      resolved_project, resolved_location, resolved_service
  )
  return resolved_project, service_name


def _EncodeUrlQueryEntry(entry: str) -> str:
  """Formats one --url-query entry following curl --url-query semantics."""
  if entry.startswith('+'):
    raw_part = entry[1:]
    if '#' in raw_part:
      raise core_exceptions.Error(
          "Raw '--url-query=+' entry must not contain '#' (use '%23'"
          ' instead).'
      )
    return raw_part
  if '=' in entry:
    key, val = entry.split('=', 1)
    return (
        f"{urllib_parse.quote(key, safe='')}={urllib_parse.quote(val, safe='')}"
    )
  return urllib_parse.quote(entry, safe='')


def _BuildPostgrestUrl(
    endpoint: str,
    service_name: str,
    path: str,
    url_query: Sequence[str] | None,
) -> str:
  """Constructs the target PostgREST URL while preserving raw query bytes."""
  if '#' in path:
    raise core_exceptions.Error(
        "PATH must not contain a URL fragment ('#')."
    )
  raw_path, has_query, raw_query = path.partition('?')
  decoded_path = urllib_parse.unquote(raw_path)
  if (
      '://' in raw_path
      or raw_path.startswith('//')
      or decoded_path.startswith('//')
      or '\\' in raw_path
      or '\\' in decoded_path
  ):
    raise core_exceptions.Error(
        'PATH must be a relative PostgREST path (for example,'
        " 'todos?select=*' or 'rpc/my_func'), not a full URL."
    )
  segments = raw_path.split('/') + decoded_path.split('/')
  if '.' in segments or '..' in segments:
    raise core_exceptions.Error(
        "PATH must not contain '.' or '..' path segments."
    )

  base_url = endpoint.rstrip('/')
  version_suffix = f'/{firebase_util.SQL_DEFAULT_API_VERSION}'
  if not base_url.endswith(version_suffix):
    base_url = f'{base_url}{version_suffix}'

  if raw_path in ('', '/'):
    postgrest_url = f'{base_url}/{service_name}/postgrest'
  else:
    rel_path = raw_path.removeprefix('/')
    postgrest_url = f'{base_url}/{service_name}/postgrest/{rel_path}'

  query_parts: list[str] = []
  if has_query and raw_query:
    query_parts.append(raw_query)
  if url_query:
    for entry in url_query:
      encoded = _EncodeUrlQueryEntry(entry)
      if encoded:
        query_parts.append(encoded)
  if query_parts:
    return f"{postgrest_url}?{'&'.join(query_parts)}"
  return postgrest_url


def _ResolveRestMethod(method: str | None, has_body: bool, head: bool) -> str:
  """Resolves and validates the HTTP method for a PostgREST request."""
  if method is not None:
    normalized = method.strip().upper()
    if normalized not in _SUPPORTED_REST_METHODS:
      allowed = ', '.join(sorted(_SUPPORTED_REST_METHODS))
      raise core_exceptions.Error(
          f'Unsupported HTTP method [{method}]. Must be one of: {allowed}.'
      )
    return normalized
  if head:
    if has_body:
      raise core_exceptions.Error(
          'Cannot combine --head with --data or --json unless --request is'
          ' specified.'
      )
    return 'HEAD'
  if has_body:
    return 'POST'
  return 'GET'


def _BuildImpersonateHeaderValue(
    impersonate_unauthenticated: bool,
    impersonate_auth_claims: str | None,
) -> str | None:
  """Builds the serialized X-Firebase-Auth-Impersonate JSON header value.

  Args:
    impersonate_unauthenticated: Whether to impersonate an unauthenticated
      (`anon`) caller.
    impersonate_auth_claims: Serialized JSON object of Firebase Auth JWT claims
      to impersonate as an `authenticated` caller, or None when not specifying
      claims.

  Returns:
    Compact JSON string for the `X-Firebase-Auth-Impersonate` header, or None
    when neither `impersonate_unauthenticated` nor `impersonate_auth_claims` is
    set.
  """
  if impersonate_unauthenticated and impersonate_auth_claims is not None:
    raise core_exceptions.Error(
        'Cannot specify both --impersonate-unauthenticated and'
        ' --impersonate-auth-claims.'
    )

  if impersonate_unauthenticated:
    return json.dumps({'unauthenticated': True}, separators=(',', ':'))

  if impersonate_auth_claims is not None:
    try:
      claims = json.loads(impersonate_auth_claims)
    except ValueError as e:
      raise core_exceptions.Error(
          f'Invalid JSON for --impersonate-auth-claims: {e}'
      ) from e

    if not isinstance(claims, dict):
      raise core_exceptions.Error(
          '--impersonate-auth-claims must be a JSON object (for example,'
          ' \'{"sub":"user-123","email_verified":true}\').'
      )
    sub = claims.get('sub')
    if not isinstance(sub, str) or not sub.strip():
      raise core_exceptions.Error(
          "--impersonate-auth-claims must include a non-empty string 'sub'"
          ' claim (for example, \'{"sub":"user-123"}\').'
      )
    return json.dumps({'authClaims': claims}, separators=(',', ':'))

  return None


def _ParseAndMergeHeaders(
    raw_headers: Sequence[str] | None,
    has_data: bool,
    has_json: bool,
    impersonate_value: str | None,
) -> tuple[dict[str, str], bool]:
  """Parses repeated Header: Value flags and applies media/impersonation defaults."""
  by_lower: dict[str, tuple[str, str]] = {}
  if raw_headers:
    for raw_header in raw_headers:
      name, sep, value = raw_header.partition(':')
      header_name = name.strip()
      if (
          not sep
          or not header_name
          or any(ch.isspace() for ch in header_name)
      ):
        raise core_exceptions.Error(
            f"Invalid header [{raw_header}]. Expected 'Name: Value' format."
        )
      header_value = value.strip()
      lower_name = header_name.lower()
      if lower_name in by_lower:
        canonical_name, existing_value = by_lower[lower_name]
        joiner = '; ' if lower_name == 'cookie' else ', '
        by_lower[lower_name] = (
            canonical_name,
            f'{existing_value}{joiner}{header_value}',
        )
      else:
        by_lower[lower_name] = (header_name, header_value)

  impersonate_lower = _IMPERSONATE_HEADER.lower()
  fb_token_lower = _FIREBASE_AUTH_TOKEN_HEADER.lower()

  if 'authorization' in by_lower and fb_token_lower in by_lower:
    raise core_exceptions.Error(
        f'Cannot provide both Authorization and {_FIREBASE_AUTH_TOKEN_HEADER}'
        ' headers.'
    )

  if impersonate_value is not None:
    if impersonate_lower in by_lower:
      raise core_exceptions.Error(
          'Cannot specify both an --impersonate-* flag and an explicit'
          f' {_IMPERSONATE_HEADER} header in --header.'
      )
    if fb_token_lower in by_lower:
      raise core_exceptions.Error(
          'Cannot combine --impersonate-* flags with'
          f' {_FIREBASE_AUTH_TOKEN_HEADER}; impersonation requires Cloud IAM'
          ' authentication.'
      )
    by_lower[impersonate_lower] = (_IMPERSONATE_HEADER, impersonate_value)

  if has_json or has_data:
    by_lower.setdefault('content-type', ('Content-Type', 'application/json'))
    if has_json:
      by_lower.setdefault('accept', ('Accept', 'application/json'))

  has_custom_auth = 'authorization' in by_lower or fb_token_lower in by_lower
  merged = {canonical: val for canonical, val in by_lower.values()}
  return merged, has_custom_auth


def _FormatRestErrorMessage(
    status_code: int, reason: str, content: bytes
) -> str:
  """Formats an HTTP error response from PostgREST or OnePlatform."""
  status_prefix = f'HTTP {status_code}'
  reason_text = reason.strip()
  if reason_text:
    status_prefix = f'{status_prefix} {reason_text}'
  text = content.decode('utf-8', errors='replace').strip()
  if not text:
    return status_prefix

  try:
    payload = json.loads(text)
  except ValueError:
    return f'{status_prefix}: {text}'

  if isinstance(payload, dict):
    err_obj = payload.get('error')
    if isinstance(err_obj, dict) and err_obj.get('message'):
      msg = err_obj['message']
      status = err_obj.get('status')
      if status:
        return f'{status_prefix} ({status}): {msg}'
      return f'{status_prefix}: {msg}'

    if 'message' in payload or 'code' in payload:
      code = payload.get('code')
      message = payload.get('message') or text
      header = (
          f'{status_prefix} [{code}]: {message}'
          if code
          else f'{status_prefix}: {message}'
      )
      extras = []
      if payload.get('details'):
        extras.append(f"Details: {payload['details']}")
      if payload.get('hint'):
        extras.append(f"Hint: {payload['hint']}")
      if extras:
        return header + '\n' + '\n'.join(extras)
      return header

  return f'{status_prefix}: {text}'


class SqlClient:
  """Client for Firebase SQL Connect API."""

  def __init__(
      self,
      client: base_api.BaseApiClient | None = None,
      messages: types.ModuleType | None = None,
      cloud_sql_client: base_api.BaseApiClient | None = None,
      cloud_sql_messages: types.ModuleType | None = None,
  ) -> None:
    self._client = client
    self._messages = messages
    self._cloud_sql_client = cloud_sql_client
    self._cloud_sql_messages = cloud_sql_messages

  @property
  def client(self) -> base_api.BaseApiClient:
    if self._client is None:
      self._client = firebase_util.GetSqlClientInstance()
    return self._client

  @client.setter
  def client(self, value: base_api.BaseApiClient) -> None:
    self._client = value

  @property
  def messages(self) -> types.ModuleType:
    if self._messages is None:
      self._messages = firebase_util.GetSqlMessagesModule()
    return self._messages

  @messages.setter
  def messages(self, value: types.ModuleType) -> None:
    self._messages = value

  @property
  def cloud_sql_client(self) -> base_api.BaseApiClient:
    if self._cloud_sql_client is None:
      self._cloud_sql_client = firebase_util.GetCloudSqlClientInstance()
    return self._cloud_sql_client

  @property
  def cloud_sql_messages(self) -> types.ModuleType:
    if self._cloud_sql_messages is None:
      self._cloud_sql_messages = firebase_util.GetCloudSqlMessagesModule()
    return self._cloud_sql_messages

  def ListLocations(
      self, project_id: str, page_size: int | None = None
  ) -> Iterator[fdc_messages.Location]:
    """Lists available Firebase SQL Connect locations for a project.

    Args:
      project_id: str, Google Cloud project ID or full resource name.
      page_size: int or None, number of items to request per page.

    Yields:
      Location message resources.
    """
    parent = _FormatProjectName(project_id)
    request = self.messages.FirebasedataconnectProjectsLocationsListRequest(
        name=parent
    )
    try:
      yield from list_pager.YieldFromList(
          service=self.client.projects_locations,
          request=request,
          batch_size=page_size,
          field='locations',
          batch_size_attribute='pageSize',
      )
    except apitools_exceptions.HttpError as e:
      firebase_util.HandleHttpError(e)

  def CreateService(
      self,
      service_id: str,
      location: str,
      project_id: str,
      database_id: str | None = None,
      cloud_sql_instance: str | None = None,
      alloydb_cluster_id: str | None = None,
      alloydb_instance_id: str | None = None,
      sql_source_dir: str | None = None,
      labels: dict[str, str] | None = None,
  ) -> fdc_messages.Service:
    """Creates a Firebase SQL Connect service.

    Links the service to a Cloud SQL instance and database named after
    service_id if all datasource arguments are omitted.

    Args:
      service_id: str, ID of the service to create.
      location: str, Google Cloud region (e.g. us-central1).
      project_id: str, Google Cloud project ID.
      database_id: str or None, PostgreSQL database ID. Requires either
        cloud_sql_instance or both AlloyDB arguments.
      cloud_sql_instance: str or None, Cloud SQL instance ID or resource name.
        Requires database_id.
      alloydb_cluster_id: str or None, ID of an AlloyDB cluster in the project
        and location of the service. Requires alloydb_instance_id and
        database_id.
      alloydb_instance_id: str or None, ID of an AlloyDB instance in
        alloydb_cluster_id.
      sql_source_dir: str or None, path to local directory with .sql files.
      labels: dict[str, str] or None, resource labels to set on the service.

    Returns:
      The created Service resource message.

    Raises:
      core_exceptions.Error: If arguments or local directories are invalid, or
        if a Cloud SQL instance with the same name as service_id already exists
        or cannot be checked when all datasource arguments are omitted.
      firebase_exceptions.HttpException: If the API returns an HTTP error.
    """
    alloydb_instance_name = _ValidateDatasourceArgs(
        project_id=project_id,
        location=location,
        database_id=database_id,
        cloud_sql_instance=cloud_sql_instance,
        alloydb_cluster_id=alloydb_cluster_id,
        alloydb_instance_id=alloydb_instance_id,
    )

    sql_source = None
    if sql_source_dir is not None:
      sql_source = self._LoadSqlSource(sql_source_dir)

    if database_id is None:
      self._CheckCloudSqlInstanceNotExists(
          project_id=project_id, instance_id=service_id
      )
      cloud_sql_instance = service_id
      database_id = service_id

    parent = _FormatLocationName(project_id, location)
    service_name = _FormatServiceName(project_id, location, service_id)
    service = self.messages.Service(
        name=service_name,
        schemas=[
            self._BuildSchema(
                service_name=service_name,
                project_id=project_id,
                location=location,
                database_id=database_id,
                cloud_sql_instance=cloud_sql_instance,
                alloydb_instance_name=alloydb_instance_name,
            )
        ],
    )

    if sql_source:
      service.sqlSource = sql_source
    if labels:
      service.labels = encoding.DictToAdditionalPropertyMessage(
          labels, self.messages.Service.LabelsValue, sort_items=True
      )

    request = (
        self.messages.FirebasedataconnectProjectsLocationsServicesCreateRequest(
            parent=parent,
            serviceId=service_id,
            service=service,
        )
    )
    try:
      operation = self.client.projects_locations_services.Create(request)
    except apitools_exceptions.HttpError as e:
      firebase_util.HandleHttpError(e)
    else:
      return self._WaitForServiceOperation(
          operation,
          f'Waiting for service [{service_id}] to be created',
      )

  def UpdateService(
      self,
      project_id: str,
      location: str,
      service_id: str,
      display_name: str | None = None,
      labels: dict[str, str] | None = None,
      annotations: dict[str, str] | None = None,
      sql_source_dir: str | None = None,
      validate_only: bool = False,
  ) -> fdc_messages.Service | fdc_messages.Operation:
    """Updates a Firebase SQL Connect service.

    Updates service metadata (display name, labels, annotations) and/or applies
    SQL migrations without modifying the linked Cloud SQL instance or database.

    Args:
      project_id: str, Google Cloud project ID.
      location: str, Google Cloud region (e.g. us-central1).
      service_id: str, ID of the service to update.
      display_name: str or None, mutable human-readable display name.
      labels: dict[str, str] or None, resource labels to set on the service.
      annotations: dict[str, str] or None, resource annotations to set on the
        service.
      sql_source_dir: str or None, path to local SQL source directory.
      validate_only: bool, if True, validate the request without updating the
        service.

    Returns:
      The updated Service resource message, or the validation Operation when
      validate_only is True.

    Raises:
      core_exceptions.Error: If no update fields are specified or if the SQL
        source directory is invalid.
      firebase_exceptions.HttpException: If the API returns an HTTP error.
    """
    if (
        display_name is None
        and labels is None
        and annotations is None
        and sql_source_dir is None
    ):
      raise core_exceptions.Error(
          'At least one of --display-name, --labels, --annotations, or'
          ' --sql-source-dir must be specified.'
      )

    sql_source = None
    if sql_source_dir is not None:
      sql_source = self._LoadSqlSource(sql_source_dir)
    service_name = _FormatServiceName(project_id, location, service_id)
    service, update_mask = self._BuildServiceUpdate(
        service_name=service_name,
        display_name=display_name,
        labels=labels,
        annotations=annotations,
        sql_source=sql_source,
    )

    request = (
        self.messages.FirebasedataconnectProjectsLocationsServicesPatchRequest(
            name=service_name,
            service=service,
            updateMask=update_mask,
            validateOnly=True if validate_only else None,
        )
    )
    try:
      operation = self.client.projects_locations_services.Patch(request)
    except apitools_exceptions.HttpError as e:
      firebase_util.HandleHttpError(e)
    else:
      if validate_only:
        return operation
      return self._WaitForServiceOperation(
          operation,
          f'Waiting for service [{service_id}] to be updated',
      )

  def DescribeService(
      self,
      project_id: str,
      location: str,
      service_id: str,
  ) -> dict[str, Any]:
    """Describes a Firebase SQL Connect service.

    Fetches service metadata, linked Cloud SQL or AlloyDB instance and database
    info, introspected database schema DDL, applied migrations, and security
    and performance lints.

    Args:
      project_id: str, Google Cloud project ID.
      location: str, Google Cloud region (e.g. us-central1).
      service_id: str, ID of the service to describe.

    Returns:
      A dict containing service metadata, Cloud SQL or AlloyDB instance and
      database info, schema DDL, migrations, and security and performance
      lints.

    Raises:
      firebase_exceptions.HttpException: If fetching the service fails.
    """
    service_name = _FormatServiceName(project_id, location, service_id)
    service = self._GetService(service_name)
    schema = self._GetSchema(service_name)
    datasource_info = self._ExtractDatasourceInfo(schema)
    introspected = self._GetIntrospectedMetadata(service_name)

    result = dict(encoding.MessageToPyValue(service))

    if datasource_info.cloud_sql_instance is not None:
      result['csqlInstanceId'] = datasource_info.cloud_sql_instance
    if datasource_info.alloydb_instance is not None:
      result['alloydbInstanceId'] = datasource_info.alloydb_instance
    if datasource_info.database is not None:
      result['databaseId'] = datasource_info.database
    if introspected.ddl is not None:
      result['schemaDdl'] = introspected.ddl
    if introspected.migrations is not None:
      result['migrations'] = introspected.migrations
    if introspected.lints is not None:
      result['lints'] = introspected.lints

    return result

  def ListServices(
      self,
      project_id: str,
      location: str | None = None,
      page_size: int | None = None,
  ) -> Iterator[Any]:
    """Lists Firebase SQL Connect services in a project and location.

    Args:
      project_id: str, Google Cloud project ID or full resource name.
      location: str or None, Google Cloud region (e.g. us-central1), or None to
        list across all locations using the '-' wildcard.
      page_size: int or None, number of items to request per page.

    Yields:
      Service message resources.

    Raises:
      firebase_exceptions.HttpException: If the API returns an HTTP error.
    """
    parent = _FormatLocationName(project_id, location or '-')
    request = (
        self.messages.FirebasedataconnectProjectsLocationsServicesListRequest(
            parent=parent
        )
    )
    try:
      yield from list_pager.YieldFromList(
          service=self.client.projects_locations_services,
          request=request,
          batch_size=page_size,
          field='services',
          batch_size_attribute='pageSize',
      )
    except apitools_exceptions.HttpError as e:
      firebase_util.HandleHttpError(e)

  def RestRequest(
      self,
      project_id: str,
      location: str,
      service_id: str,
      path: str,
      method: str | None = None,
      headers: Sequence[str] | None = None,
      data: bytes | str | None = None,
      json_data: bytes | str | None = None,
      url_query: Sequence[str] | None = None,
      head: bool = False,
      impersonate_unauthenticated: bool = False,
      impersonate_auth_claims: str | None = None,
  ) -> RestResponse:
    """Sends an HTTP request to a service's PostgREST endpoint.

    Args:
      project_id: Google Cloud project ID or full resource name.
      location: Google Cloud region (for example, `us-central1`).
      service_id: Firebase SQL Connect service ID or full resource name.
      path: Relative path and optional query string under `/postgrest`.
      method: Explicit HTTP method override, or None to select `HEAD` when
        `head` is True, `POST` when `data` or `json_data` is provided, or `GET`
        otherwise.
      headers: Repeated `Name: Value` request headers, or None for no custom
        headers.
      data: Request body payload (`--data`), or None to send no `--data` body.
      json_data: JSON request body payload (`--json`), or None to send no
        `--json` body.
      url_query: Extra query parameters (`--url-query`) to append to the URL, or
        None for no extra parameters.
      head: Whether `--head` was set.
      impersonate_unauthenticated: Whether to impersonate an unauthenticated
        (`anon`) caller.
      impersonate_auth_claims: Serialized JSON object of Firebase Auth JWT
        claims to impersonate, or None to omit claims impersonation (defaulting
        to administrative `service_role` unless `impersonate_unauthenticated` is
        True).

    Returns:
      A RestResponse containing status code, reason, headers, and body bytes.

    Raises:
      core_exceptions.Error: If arguments, headers, or path are invalid.
      core_exceptions.NetworkIssueError: If a network transport error occurs.
      firebase_exceptions.HttpException: If the server returns an HTTP error.
    """
    if data is not None and json_data is not None:
      raise core_exceptions.Error(
          'Cannot specify both --data and --json in the same request.'
      )

    resolved_project, service_name = _ResolveRestServiceTarget(
        project_id, location, service_id
    )
    body_payload = json_data if json_data is not None else data
    body_bytes = (
        body_payload.encode('utf-8')
        if isinstance(body_payload, str)
        else body_payload
    )

    resolved_method = _ResolveRestMethod(
        method=method, has_body=body_bytes is not None, head=head
    )
    impersonate_value = _BuildImpersonateHeaderValue(
        impersonate_unauthenticated=impersonate_unauthenticated,
        impersonate_auth_claims=impersonate_auth_claims,
    )
    merged_headers, has_custom_auth = _ParseAndMergeHeaders(
        raw_headers=headers,
        has_data=data is not None,
        has_json=json_data is not None,
        impersonate_value=impersonate_value,
    )

    endpoint = apis.GetEffectiveApiEndpoint(
        firebase_util.SQL_API_NAME,
        firebase_util.SQL_DEFAULT_API_VERSION,
    )
    url = _BuildPostgrestUrl(
        endpoint=endpoint,
        service_name=service_name,
        path=path,
        url_query=url_query,
    )

    quota_ctx = (
        contextlib.nullcontext()
        if has_custom_auth
        else firebase_util.WithProjectQuota(resolved_project)
    )
    with quota_ctx:
      session = (
          core_requests.GetSession()
          if has_custom_auth
          else creds_requests.GetSession()
      )
      try:
        response = session.request(
            resolved_method,
            url,
            data=body_bytes,
            headers=merged_headers,
            allow_redirects=False,
        )
      except core_requests.requests.exceptions.RequestException as e:
        raise core_exceptions.NetworkIssueError(str(e)) from e

    raw_content = response.content or b''
    if response.status_code >= 400 or response.status_code == 300:
      raise firebase_exceptions.HttpException(
          _FormatRestErrorMessage(
              response.status_code, response.reason or '', raw_content
          )
      )

    return RestResponse(
        status_code=response.status_code,
        reason=response.reason or '',
        headers=tuple(response.headers.items()),
        content=raw_content,
    )

  def _CheckCloudSqlInstanceNotExists(
      self, project_id: str, instance_id: str
  ) -> None:
    """Checks that no Cloud SQL instance with instance_id exists."""
    project = project_id.removeprefix('projects/')
    request = self.cloud_sql_messages.SqlInstancesGetRequest(
        project=project,
        instance=instance_id,
    )
    instance = None
    try:
      instance = self.cloud_sql_client.instances.Get(request)
    except apitools_exceptions.HttpNotFoundError:
      return
    except apitools_exceptions.HttpForbiddenError as e:
      if _IsApiDisabledError(e):
        firebase_util.HandleHttpError(e)
      raise core_exceptions.Error(
          'Permission denied checking whether a Cloud SQL instance named'
          f' [{instance_id}] already exists in project [{project}]. You may'
          ' lack the cloudsql.instances.get permission (for example,'
          ' roles/cloudsql.viewer), or you can rerun with'
          ' --cloud-sql-instance-id and --database-id. Details:'
          f' {firebase_util.GetFormattedErrorMessage(e)}'
      ) from e
    except apitools_exceptions.HttpError as e:
      firebase_util.HandleHttpError(e)

    if instance:
      raise core_exceptions.Error(
          'Unable to create a new Cloud SQL instance for the new service'
          f' because an instance with the same name [{instance_id}] already'
          ' exists. To reuse that instance, explicitly specify'
          f' --cloud-sql-instance-id={instance_id} with'
          ' --database-id set to the name of the database to link or create.'
          ' Or, rerun with a different SERVICE name to create a new instance'
          ' (named after the SERVICE to be created).'
      )

  def DeleteService(
      self,
      project_id: str,
      location: str,
      service_id: str,
      validate_only: bool = False,
  ) -> fdc_messages.Operation | fdc_messages.Operation.ResponseValue | None:
    """Deletes a Firebase SQL Connect service.

    Validates all datasources across the service's schemas before deleting. If
    any datasource is linked to a Cloud SQL instance or an AlloyDB cluster,
    prints a pre-deletion notice and a post-deletion warning with instance or
    cluster deletion commands (or a post-validation notice when validate_only
    is True).

    Args:
      project_id: str, Google Cloud project ID.
      location: str, Google Cloud region (e.g. us-central1).
      service_id: str, ID of the service to delete.
      validate_only: bool, if True, validate the request without deleting the
        service.

    Returns:
      The completed delete Operation response.

    Raises:
      core_exceptions.Error: If any datasource on the service is not supported.
      firebase_exceptions.HttpException: If an API call returns an HTTP error.
    """
    service_name = _FormatServiceName(project_id, location, service_id)
    schemas = self._ListSchemas(service_name)
    cloud_sql_instances, alloydb_clusters = (
        self._ValidateAndExtractDatabaseResources(schemas, service_id)
    )

    cloud_sql = _RetainedDatabaseResources(
        product='Cloud SQL',
        noun='instance',
        ids=tuple(inst_id for _, inst_id in cloud_sql_instances),
        delete_commands=tuple(
            f'gcloud sql instances delete {inst_id} --project {proj_id}'
            for proj_id, inst_id in cloud_sql_instances
        ),
    )
    alloydb = _RetainedDatabaseResources(
        product='AlloyDB',
        noun='cluster',
        ids=tuple(cluster_id for _, _, cluster_id in alloydb_clusters),
        delete_commands=tuple(
            f'gcloud alloydb clusters delete {cluster_id} --region={region}'
            f' --project={proj_id} --force'
            for proj_id, region, cluster_id in alloydb_clusters
        ),
    )
    retained_resources = [r for r in (cloud_sql, alloydb) if r.ids]

    if not validate_only:
      for retained in retained_resources:
        retained.LogPreDeleteNotice()

    request = (
        self.messages.FirebasedataconnectProjectsLocationsServicesDeleteRequest(
            name=service_name,
            force=True,
            validateOnly=True if validate_only else None,
        )
    )
    try:
      operation = self.client.projects_locations_services.Delete(request)
    except apitools_exceptions.HttpError as e:
      firebase_util.HandleHttpError(e)
    else:
      if validate_only:
        for retained in retained_resources:
          retained.LogValidateOnlyNotice()
        return operation

      result = self._WaitForServiceOperation(
          operation,
          f'Waiting for service [{service_id}] to be deleted',
          has_resource=False,
      )
      log.DeletedResource(service_id, kind='service')

      for retained in retained_resources:
        retained.LogPostDeleteWarning()

      return result

  def _WaitForServiceOperation(
      self,
      operation: fdc_messages.Operation,
      message: str,
      has_resource: bool = True,
  ) -> fdc_messages.Service | fdc_messages.Operation.ResponseValue | None:
    """Waits for a long-running service operation to complete."""
    operation_ref = resources.REGISTRY.Parse(
        operation.name,
        collection='firebasedataconnect.projects.locations.operations',
    )
    if has_resource:
      poller = waiter.CloudOperationPoller(
          self.client.projects_locations_services,
          self.client.projects_locations_operations,
      )
    else:
      poller = waiter.CloudOperationPollerNoResources(
          self.client.projects_locations_operations,
      )
    return waiter.WaitFor(poller, operation_ref, message)

  def _BuildServiceUpdate(
      self,
      service_name: str,
      display_name: str | None,
      labels: dict[str, str] | None,
      annotations: dict[str, str] | None,
      sql_source: fdc_messages.Source | None,
  ) -> tuple[fdc_messages.Service, str]:
    """Builds a Service message and update mask for UpdateService."""
    service = self.messages.Service(name=service_name)
    update_mask_paths = []
    if display_name is not None:
      service.displayName = display_name
      update_mask_paths.append('display_name')
    if labels is not None:
      service.labels = encoding.DictToAdditionalPropertyMessage(
          labels, self.messages.Service.LabelsValue, sort_items=True
      )
      update_mask_paths.append('labels')
    if annotations is not None:
      service.annotations = encoding.DictToAdditionalPropertyMessage(
          annotations, self.messages.Service.AnnotationsValue, sort_items=True
      )
      update_mask_paths.append('annotations')
    if sql_source is not None:
      service.sqlSource = sql_source
      update_mask_paths.append('sql_source')
    return service, ','.join(update_mask_paths)

  def _BuildSchema(
      self,
      service_name: str,
      project_id: str,
      location: str,
      database_id: str,
      cloud_sql_instance: str | None,
      alloydb_instance_name: str | None,
  ) -> fdc_messages.Schema:
    """Builds a Schema message for a Firebase SQL Connect service.

    Args:
      service_name: str, full resource name of the service.
      project_id: str, Google Cloud project ID.
      location: str, Google Cloud region (e.g. us-central1).
      database_id: str, PostgreSQL database ID.
      cloud_sql_instance: str or None, Cloud SQL instance ID or resource name.
        Ignored if alloydb_instance_name is set.
      alloydb_instance_name: str or None, AlloyDB instance resource name.

    Returns:
      A Schema message configured with an AlloyDB datasource if
      alloydb_instance_name is set, or a Cloud SQL datasource otherwise.
    """
    postgresql = self.messages.PostgreSql(database=database_id)
    if alloydb_instance_name is not None:
      postgresql.alloydb = self.messages.AlloyDbInstance(
          instance=alloydb_instance_name
      )
    else:
      if cloud_sql_instance is None:
        raise ValueError(
            'cloud_sql_instance is required when alloydb_instance_name is None.'
        )
      postgresql.cloudSql = self.messages.CloudSqlInstance(
          instance=_FormatInstanceName(
              project_id, location, cloud_sql_instance
          )
      )
    return self.messages.Schema(
        name=f'{service_name}/schemas/main',
        datasources=[self.messages.Datasource(postgresql=postgresql)],
    )

  def _LoadSqlSource(self, sql_source_dir: str) -> fdc_messages.Source:
    """Loads .sql files from a directory into a Source message.

    Args:
      sql_source_dir: str, path to local SQL root directory containing
        migrations/*.sql files.

    Returns:
      A Source message populated with File messages.

    Raises:
      core_exceptions.Error: If directory does not exist, contains no
        migrations/*.sql files, or contains .sql files outside migrations/.
    """
    expanded_dir = os.path.abspath(os.path.expanduser(sql_source_dir))
    if not sql_source_dir.strip() or not os.path.isdir(expanded_dir):
      raise core_exceptions.Error(
          f'SQL source directory [{sql_source_dir}] does not exist or is not a'
          f' directory. {_SQL_MIGRATION_HINT}'
      )
    source_files = []
    for root, _, filenames in os.walk(expanded_dir):
      for filename in sorted(filenames):
        if filename.endswith('.sql'):
          full_path = os.path.join(root, filename)
          rel_path = os.path.relpath(full_path, expanded_dir).replace(
              os.sep, '/'
          )
          content = files.ReadFileContents(full_path)
          source_files.append(
              self.messages.File(path=rel_path, content=content)
          )
    source_files.sort(key=lambda f: f.path)
    outside_migrations = [
        f.path for f in source_files if not f.path.startswith('migrations/')
    ]
    if outside_migrations:
      found = ', '.join(outside_migrations[:5])
      raise core_exceptions.Error(
          f'Found .sql file(s) outside migrations/ in [{sql_source_dir}]:'
          f' {found}. Only migrations/*.sql files are applied.'
          f' {_SQL_MIGRATION_HINT}'
      )
    if not source_files:
      raise core_exceptions.Error(
          f'No migrations/*.sql files found in [{sql_source_dir}].'
          f' {_SQL_MIGRATION_HINT}'
      )
    return self.messages.Source(files=source_files)

  def _GetService(self, service_name: str) -> fdc_messages.Service:
    """Fetches a Service resource by its full resource name."""
    request = (
        self.messages.FirebasedataconnectProjectsLocationsServicesGetRequest(
            name=service_name
        )
    )
    try:
      return self.client.projects_locations_services.Get(request)
    except apitools_exceptions.HttpError as e:
      firebase_util.HandleHttpError(e)

  def _GetSchema(
      self, service_name: str, schema_id: str = 'main'
  ) -> fdc_messages.Schema | None:
    """Fetches a Schema resource for a service, or None if not found."""
    request = self.messages.FirebasedataconnectProjectsLocationsServicesSchemasGetRequest(
        name=f'{service_name}/schemas/{schema_id}'
    )
    try:
      return self.client.projects_locations_services_schemas.Get(request)
    except apitools_exceptions.HttpError as e:
      log.debug(
          'Failed to fetch schema [%s/schemas/%s]: %s',
          service_name,
          schema_id,
          e,
      )
      return None

  def _ListSchemas(self, service_name: str) -> list[fdc_messages.Schema]:
    """Lists all Schema resources for a service."""
    request = self.messages.FirebasedataconnectProjectsLocationsServicesSchemasListRequest(
        parent=service_name
    )
    try:
      return list(
          list_pager.YieldFromList(
              service=self.client.projects_locations_services_schemas,
              request=request,
              batch_size=None,
              field='schemas',
              batch_size_attribute='pageSize',
          )
      )
    except apitools_exceptions.HttpError as e:
      firebase_util.HandleHttpError(e)

  def _ValidateAndExtractDatabaseResources(
      self, schemas: list[fdc_messages.Schema], service_id: str
  ) -> tuple[list[tuple[str, str]], list[tuple[str, str, str]]]:
    """Validates datasources and extracts their linked database resources.

    Args:
      schemas: list of Schema messages of the service.
      service_id: str, ID of the service, used in error messages.

    Returns:
      A tuple of unique Cloud SQL (project_id, instance_id) pairs and unique
      AlloyDB (project_id, location, cluster_id) triples, in order of first
      appearance. Malformed resource names are skipped.

    Raises:
      core_exceptions.Error: If any datasource on the service is not supported.
    """
    cloud_sql_instances: list[tuple[str, str]] = []
    alloydb_clusters: list[tuple[str, str, str]] = []
    for schema in schemas:
      for ds in schema.datasources:
        if not _IsSupportedDatasource(ds):
          raise core_exceptions.Error(
              f'Deletion of this service {service_id} is not supported by the'
              ' current version of the gcloud CLI, please upgrade to the'
              ' latest version and try again. If the issue persists even on'
              ' the latest version, please contact support.'
          )
        ds_info = _ExtractPostgresDatasourceInfo(ds)
        if ds_info is None:
          continue
        if ds_info.cloud_sql_instance:
          parsed = _ParseInstanceName(ds_info.cloud_sql_instance)
          if parsed is not None and parsed not in cloud_sql_instances:
            cloud_sql_instances.append(parsed)
        if ds_info.alloydb_instance:
          cluster = _ParseAlloyDbInstanceName(ds_info.alloydb_instance)
          if cluster is not None and cluster not in alloydb_clusters:
            alloydb_clusters.append(cluster)
    return cloud_sql_instances, alloydb_clusters

  def _ExtractDatasourceInfo(
      self, schema: fdc_messages.Schema | None
  ) -> _PostgresDatasourceInfo:
    """Extracts linked database resource names from a Schema resource."""
    if not schema or not schema.datasources:
      return _PostgresDatasourceInfo()
    for ds in schema.datasources:
      ds_info = _ExtractPostgresDatasourceInfo(ds)
      if ds_info is not None:
        # The backend currently allows at most one PostgreSQL datasource per
        # schema; if that changes, returning the first one for describe is
        # still acceptable.
        return ds_info
    return _PostgresDatasourceInfo()

  def _GetIntrospectedMetadata(
      self, service_name: str
  ) -> _IntrospectedMetadata:
    """Introspects service schema DDL, migrations, and lints via GraphQL."""
    request = self.messages.FirebasedataconnectProjectsLocationsServicesIntrospectGraphqlRequest(
        name=service_name,
        graphqlRequest=self.messages.GraphqlRequest(query=_INTROSPECTION_QUERY),
    )
    try:
      response = self.client.projects_locations_services.IntrospectGraphql(
          request
      )
    except apitools_exceptions.HttpError as e:
      log.debug(
          'Failed to introspect metadata for service [%s]: %s',
          service_name,
          e,
      )
      return _IntrospectedMetadata()

    if not response or not response.data:
      return _IntrospectedMetadata()
    py_data = encoding.MessageToPyValue(response.data)
    return _IntrospectedMetadata(
        ddl=py_data.get('_service', {}).get('ddl'),
        migrations=py_data.get('_postgres', {}).get('migrations'),
        lints=py_data.get('_postgres', {}).get('lints'),
    )


_INTROSPECTION_QUERY = """\
query DescribeService {
  _service {
    ddl
  }
  _postgres {
    migrations {
      version
      name
      appliedAt
      statements
    }
    lints {
      name
      level
      category
      detail
      remediation
    }
  }
}
"""
