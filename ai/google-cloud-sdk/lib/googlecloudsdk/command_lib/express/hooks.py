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
"""Command decorator and helpers for Express resource labeling and sync."""

# gcloud-disable-gdu-domain

from __future__ import annotations

from collections.abc import Callable, Mapping
import dataclasses
import functools
import os
import re
import stat
import types
from typing import Any

from apitools.base.protorpclite import messages as protorpc_messages
from apitools.base.py import encoding
from googlecloudsdk.api_lib.cloudresourcemanager import projects_api
from googlecloudsdk.api_lib.services import apikeys
from googlecloudsdk.command_lib.express import discovery
from googlecloudsdk.command_lib.express import exceptions
from googlecloudsdk.command_lib.projects import util as projects_cmd_util
from googlecloudsdk.core import log
from googlecloudsdk.core import properties
from googlecloudsdk.core.util import regional

RESOURCE_LABEL_KEY = 'cloud-express-app'
_ACTION_CREATE = 'create'
_ACTION_DELETE = 'delete'
_ACTION_AUTH = 'auth'
_WEB_APPS_COLLECTION = 'firebase.projects.webApps'
_FIREBASE_API_VERSION = 'v1beta1'

TrackPredicate = Callable[[Any], bool]
LabelInjector = Callable[[Any, str], None]
ResourceExtractor = Callable[[Any, Any, str], list[str]]

_MAPS_DEMO_CLIENT_KEY_DISPLAY_NAME = 'Maps Platform Demo API Client Key'
_FIREBASE_AUTO_CREATED_KEY_SUFFIX = '(auto created by Firebase)'
_WEB_MAPS_CLIENT_API_SERVICES = frozenset({
    'maps-backend.googleapis.com',
    'maps-embed-backend.googleapis.com',
    'placewidgets.googleapis.com',
})
_MAPS_API_KEY_NAME_RE = re.compile(
    r'^projects/(?P<project>[0-9]+)/locations/global/keys/(?P<key>[^/\s]+)$'
)
_FIREBASE_APP_ID_PROJECT_NUM_RE = re.compile(
    r'^1:(?P<project_number>[0-9]+):web:'
)


@dataclasses.dataclass(frozen=True)
class TrackConfig:
  """Metadata describing how a `TrackCommand`-decorated `Run` is configured."""

  command_key: str
  should_track: TrackPredicate | None = None
  inject_label: LabelInjector | None = None
  extract_resources: ResourceExtractor | None = None


@dataclasses.dataclass(frozen=True)
class _HookRule:
  """Metadata describing how one tracked `gcloud` command maps to Express."""

  action: str
  field_name: str


_HOOK_RULES: Mapping[str, _HookRule] = types.MappingProxyType({
    'run.deploy': _HookRule(_ACTION_CREATE, 'runService'),
    'run.services.delete': _HookRule(_ACTION_DELETE, 'runService'),
    'firestore.databases.create': _HookRule(
        _ACTION_CREATE, 'firestoreDatabase'
    ),
    'firestore.databases.delete': _HookRule(
        _ACTION_DELETE, 'firestoreDatabase'
    ),
    'firebase.sql.services.create': _HookRule(_ACTION_CREATE, 'sqlService'),
    'firebase.sql.services.delete': _HookRule(_ACTION_DELETE, 'sqlService'),
    'storage.buckets.create': _HookRule(_ACTION_CREATE, 'storageBucket'),
    'storage.buckets.delete': _HookRule(_ACTION_DELETE, 'storageBucket'),
    'services.api-keys.create': _HookRule(_ACTION_CREATE, 'mapsApiKey'),
    'services.api-keys.update': _HookRule(_ACTION_CREATE, 'mapsApiKey'),
    'services.api-keys.get-key-string': _HookRule(_ACTION_CREATE, 'mapsApiKey'),
    'services.api-keys.delete': _HookRule(_ACTION_DELETE, 'mapsApiKey'),
    'firebase.auth.providers.enable': _HookRule(_ACTION_AUTH, 'auth'),
})


def _FiredataSyncErrors() -> tuple[type[BaseException], ...]:
  """Returns expected exception types for best-effort Firedata sync."""
  # pylint: disable=g-import-not-at-top
  from apitools.base.py import exceptions as apitools_exceptions
  from google.auth import exceptions as google_auth_exceptions
  from googlecloudsdk.core import exceptions as core_exceptions
  # pylint: enable=g-import-not-at-top

  return (
      core_exceptions.Error,
      apitools_exceptions.Error,
      google_auth_exceptions.GoogleAuthError,
      OSError,
      ValueError,
  )


def _CreateAppsClient(project_id: str) -> Any | None:
  """Constructs a Firedata `AppsClient`, or `None` in strict regional mode.

  Under `global` and `regional-preferred` modes, temporarily overrides
  `regional/endpoint_compatibility` to `NOT_SUPPORTED` so global Firedata calls
  succeed from `@base.RegionalEndpointsSupported` commands.

  Args:
    project_id: Express project ID billed via `X-Goog-User-Project`.

  Returns:
    A configured `AppsClient`, or `None` when
    `regional.IsRegionalEndpointRequired()` is `True` so strict
    `--endpoint-mode=regional` invocations never emit global Firedata RPCs.
  """
  # pylint: disable=g-import-not-at-top
  from googlecloudsdk.api_lib.firebase import apps as firebase_apps
  # pylint: enable=g-import-not-at-top

  if regional.IsRegionalEndpointRequired():
    log.debug(
        'Skipping global Firedata sync because strict regional endpoints are'
        ' required.'
    )
    return None

  properties.VALUES.PushInvocationValues()
  try:
    properties.VALUES.SetInvocationValue(
        properties.VALUES.regional.endpoint_compatibility,
        properties.constants.regional.NOT_SUPPORTED,
        None,
    )
    return firebase_apps.AppsClient(quota_project=project_id)
  finally:
    properties.VALUES.PopInvocationValues()


def _ValidatedClientApp(client_app: str, project_id: str) -> str | None:
  """Validates `client_app` as a `WebApp` resource in `project_id`."""
  if '?' in client_app or '#' in client_app:
    log.warning(
        'Ignoring invalid Express `clientApp` [%s]; skipping Firebase web app'
        ' sync.',
        client_app,
    )
    return None
  # pylint: disable=g-import-not-at-top
  from googlecloudsdk.core import resources
  # pylint: enable=g-import-not-at-top

  try:
    ref = resources.REGISTRY.Parse(
        client_app,
        params={'projectsId': project_id},
        collection=_WEB_APPS_COLLECTION,
        api_version=_FIREBASE_API_VERSION,
    )
  except resources.Error as e:
    log.warning(
        'Ignoring invalid Express `clientApp` [%s]: %s; skipping Firebase web'
        ' app sync.',
        client_app,
        e,
    )
    return None
  if ref.projectsId != project_id:
    log.warning(
        'Express `clientApp` [%s] belongs to project [%s], not [%s]; skipping'
        ' Firebase web app sync.',
        client_app,
        ref.projectsId,
        project_id,
    )
    return None
  return ref.RelativeName()


def _ActiveProject(args: Any) -> str | None:
  """Returns `--project` from `args` if set, else active `core/project`."""
  return getattr(args, 'project', None) or properties.VALUES.core.project.Get()


def _LoadActiveExpressFile() -> Any | None:
  """Loads the nearest regular `cloud-express.yaml` when tracking is active.

  Returns:
    The loaded `ExpressFile`, or `None` when running in a non-default universe,
    when no regular `cloud-express.yaml` exists in the current directory
    hierarchy, or when the discovered path or file contents fail validation.
  """
  if not properties.IsDefaultUniverse():
    return None
  try:
    path, exists = discovery.ResolveExpressPath()
  except (exceptions.ExpressFileError, OSError) as e:
    log.debug(
        'Ignoring invalid `%s` path: %s', discovery.EXPRESS_FILENAME, e
    )
    return None
  if not exists:
    return None
  try:
    file_stat = os.lstat(path)
  except OSError as e:
    log.debug('Ignoring unreadable `%s` path: %s', path, e)
    return None
  if not stat.S_ISREG(file_stat.st_mode):
    log.debug(
        'Ignoring non-regular `%s` path: %s', discovery.EXPRESS_FILENAME, path
    )
    return None

  # Lazy-import metadata (ruamel.yaml) only after a regular file is found.
  # pylint: disable=g-import-not-at-top
  from googlecloudsdk.command_lib.express import metadata
  # pylint: enable=g-import-not-at-top

  try:
    return metadata.ExpressFile.Load(path)
  except exceptions.ExpressFileError as e:
    log.warning('Ignoring invalid `%s`: %s', metadata.EXPRESS_FILENAME, e)
    return None


def _ParseApiKeyRef(args: Any) -> Any | None:
  """Parses the positional `key` resource arg for `services api-keys`.

  Args:
    args: Parsed Calliope command arguments namespace.

  Returns:
    The parsed API key resource reference, or `None` if `args.CONCEPTS.key` is
    absent or evaluates to `None`.
  """
  concepts = getattr(args, 'CONCEPTS', None)
  key_concept = getattr(concepts, 'key', None)
  return key_concept.Parse() if key_concept is not None else None


def _ExtractApiKeyPayload(result: Any) -> Mapping[str, Any] | None:
  """Extracts a JSON-like `V2Key` dict from an LRO, message, or mapping.

  Args:
    result: Command return value (an LRO `Operation`, `V2Key` message, or dict).

  Returns:
    A mapping representing the `V2Key` payload, or `None` if `result` (or its
    `.response`) is `None` or cannot be converted to a mapping.
  """
  response_msg = getattr(result, 'response', None)
  target = response_msg if response_msg is not None else result
  if isinstance(target, Mapping):
    return target
  if target is None:
    return None

  if isinstance(target, protorpc_messages.Message):
    payload = encoding.MessageToPyValue(target)
    if isinstance(payload, Mapping):
      return payload
  return None


def _MergeCreateArgsIntoPayload(
    payload: Mapping[str, Any], args: Any
) -> dict[str, Any]:
  """Fills missing `V2Key` fields from `services api-keys create` CLI args."""
  merged = dict(payload)
  if 'displayName' not in merged and getattr(args, 'display_name', None):
    merged['displayName'] = args.display_name
  if 'serviceAccountEmail' not in merged and getattr(
      args, 'service_account', None
  ):
    merged['serviceAccountEmail'] = args.service_account

  existing_restrictions = merged.get('restrictions')
  restrictions = (
      dict(existing_restrictions)
      if isinstance(existing_restrictions, Mapping)
      else {}
  )
  if 'serverKeyRestrictions' not in restrictions and getattr(
      args, 'allowed_ips', None
  ):
    restrictions['serverKeyRestrictions'] = {'allowedIps': args.allowed_ips}
  if 'androidKeyRestrictions' not in restrictions and getattr(
      args, 'allowed_application', None
  ):
    restrictions['androidKeyRestrictions'] = {
        'allowedApplications': args.allowed_application
    }
  if 'iosKeyRestrictions' not in restrictions and getattr(
      args, 'allowed_bundle_ids', None
  ):
    restrictions['iosKeyRestrictions'] = {
        'allowedBundleIds': args.allowed_bundle_ids
    }
  if 'apiTargets' not in restrictions and getattr(args, 'api_target', None):
    restrictions['apiTargets'] = args.api_target
  if restrictions:
    merged['restrictions'] = restrictions
  return merged


def _IsMapsClientKeyPayload(payload: Mapping[str, Any]) -> bool:
  """Returns whether `payload` is an active Maps browser/client API key.

  Mirrors Express Console's `isMapsBrowserApiKey` in
  `maps_api_key_restrictions.ts`: excludes deleted keys, service-account keys,
  Server/Android/iOS-restricted keys, and unlabeled Firebase auto-created keys;
  accepts the OaaS Starter Tier Demo Client Key or keys targeting web Maps SDK
  services (`_WEB_MAPS_CLIENT_API_SERVICES`).

  Args:
    payload: JSON-like `V2Key` dictionary.

  Returns:
    `True` if `payload` represents an eligible Maps browser/client API key.
  """
  if payload.get('deleteTime') or payload.get('serviceAccountEmail'):
    return False

  restrictions = payload.get('restrictions')
  if isinstance(restrictions, Mapping):
    for disallowed_key in (
        'serverKeyRestrictions',
        'androidKeyRestrictions',
        'iosKeyRestrictions',
    ):
      if restrictions.get(disallowed_key) is not None:
        return False

  display_name = payload.get('displayName')
  if isinstance(display_name, str):
    if display_name == _MAPS_DEMO_CLIENT_KEY_DISPLAY_NAME:
      return True
    if display_name.endswith(_FIREBASE_AUTO_CREATED_KEY_SUFFIX):
      return False

  if isinstance(restrictions, Mapping):
    for target in restrictions.get('apiTargets') or ():
      if isinstance(target, Mapping):
        service = target.get('service')
        if (
            isinstance(service, str)
            and service.lower() in _WEB_MAPS_CLIENT_API_SERVICES
        ):
          return True
  return False


def _ExtractFirebaseAppProjectNumber(
    express_file: Any, project_id: str
) -> str | None:
  """Extracts the numeric project number embedded in `1:<num>:web:...`.

  Args:
    express_file: Loaded `ExpressFile` (or `None`).
    project_id: Expected Google Cloud project ID for `client_app`.

  Returns:
    The numeric project number string embedded in `express_file.firebase_app_id`
    when `client_app` belongs to `project_id`, or `None` if `client_app` is
    missing, belongs to a different project, or does not match `1:<num>:web:`.
  """
  client_app = getattr(express_file, 'client_app', None)
  if not isinstance(client_app, str) or not client_app.startswith(
      f'projects/{project_id}/webApps/'
  ):
    return None
  firebase_app_id = getattr(express_file, 'firebase_app_id', None)
  if not isinstance(firebase_app_id, str):
    return None
  match = _FIREBASE_APP_ID_PROJECT_NUM_RE.match(firebase_app_id)
  return match.group('project_number') if match else None


def _ResolveExpressProjectNumber(project_id: str) -> str | None:
  """Best-effort resolves `project_id` to its numeric `projectNumber`.

  Args:
    project_id: Google Cloud project ID to look up via Cloud Resource Manager.

  Returns:
    The numeric project number as a digit string, or `None` if strict regional
    endpoints are required, the CRM lookup fails, or `projectNumber` is absent.
  """
  if regional.IsRegionalEndpointRequired():
    log.debug(
        'Skipping project number lookup for [%s] because strict regional'
        ' endpoints are required.',
        project_id,
    )
    return None

  try:
    project_ref = projects_cmd_util.ParseProject(project_id)
    project_msg = projects_api.Get(
        project_ref, disable_api_enablement_check=True
    )
  except _FiredataSyncErrors() as e:
    log.debug(
        'Unable to resolve project number for [%s]: %s',
        project_id,
        e,
        exc_info=True,
    )
    return None

  project_number = getattr(project_msg, 'projectNumber', None)
  if project_number is None:
    return None
  num_str = str(project_number)
  return num_str if num_str.isdigit() else None


def _MatchesExpressProject(
    ref_project: str | None,
    project_id: str,
    express_file: Any | None = None,
) -> bool:
  """Returns whether `ref_project` (ID or number) belongs to `project_id`.

  Args:
    ref_project: Project ID or numeric project number parsed from a key ref, or
      `None` (which always returns `False`).
    project_id: Active Express Google Cloud project ID.
    express_file: Optional loaded `ExpressFile` used for zero-RPC numeric
      project-number matching; when `None`, falls back directly to CRM lookup.

  Returns:
    `True` if `ref_project` matches `project_id`, `False` otherwise.
  """
  if not ref_project:
    return False
  if ref_project == project_id:
    return True
  if not ref_project.isdigit() or project_id.isdigit():
    return False

  tracked_maps_api_key = getattr(express_file, 'maps_api_key', None)
  if isinstance(tracked_maps_api_key, str):
    tracked_match = _MAPS_API_KEY_NAME_RE.match(tracked_maps_api_key)
    if tracked_match:
      return ref_project == tracked_match.group('project')

  app_project_number = _ExtractFirebaseAppProjectNumber(
      express_file, project_id
  )
  if app_project_number is not None:
    return ref_project == app_project_number

  resolved_number = _ResolveExpressProjectNumber(project_id)
  return resolved_number is not None and ref_project == resolved_number


def _FetchApiKeyPayload(key_name: str) -> Mapping[str, Any] | None:
  """Best-effort fetches a `V2Key` payload via `apikeys.Get`.

  Args:
    key_name: Canonical API key resource name to fetch.

  Returns:
    A mapping representing the fetched `V2Key` payload, or `None` if strict
    regional endpoints are required, the RPC fails, or the response cannot be
    converted to a mapping.
  """
  if regional.IsRegionalEndpointRequired():
    log.debug(
        'Skipping API key lookup for [%s] because strict regional endpoints'
        ' are required.',
        key_name,
    )
    return None

  try:
    client = apikeys.GetClientInstance()
    messages = client.MESSAGES_MODULE
    request = messages.ApikeysProjectsLocationsKeysGetRequest(name=key_name)
    key_msg = client.projects_locations_keys.Get(request)
  except _FiredataSyncErrors() as e:
    log.debug(
        'Unable to inspect API key [%s] for Express tracking: %s',
        key_name,
        e,
        exc_info=True,
    )
    return None
  return _ExtractApiKeyPayload(key_msg)


def _ValidatedMapsKeyName(payload: Mapping[str, Any]) -> list[str]:
  """Returns `[name]` if `payload` is a valid numeric Maps Client Key."""
  name = payload.get('name')
  if not isinstance(name, str) or not _MAPS_API_KEY_NAME_RE.match(name):
    return []
  if not _IsMapsClientKeyPayload(payload):
    return []
  return [name]


def _ExtractResourceNames(
    command_key: str,
    args: Any,
    result: Any,
    project_id: str,
    extract_resources: ResourceExtractor | None = None,
    express_file: Any | None = None,
) -> list[str]:
  """Extracts canonical resource names targeted by `command_key`."""
  if extract_resources is not None:
    return extract_resources(args, result, project_id)

  if command_key == 'firestore.databases.create':
    db_id = getattr(args, 'database', None) or '(default)'
    return [f'projects/{project_id}/databases/{db_id}']

  if command_key == 'firestore.databases.delete':
    db_id = getattr(args, 'database', None)
    return [f'projects/{project_id}/databases/{db_id}'] if db_id else []

  if command_key in (
      'firebase.sql.services.create',
      'firebase.sql.services.delete',
  ):
    service = getattr(args, 'service', None)
    if not service:
      return []
    if service.startswith('projects/'):
      normalized = service.rstrip('/')
      parts = normalized.split('/')
      if (
          len(parts) == 6
          and parts[1] == project_id
          and parts[2] == 'locations'
          and parts[3]
          and parts[4] == 'services'
          and parts[5]
      ):
        return [normalized]
      return []
    location = getattr(args, 'location', None)
    if not location:
      return []
    return [f'projects/{project_id}/locations/{location}/services/{service}']

  if command_key == 'services.api-keys.create':
    payload = _ExtractApiKeyPayload(result)
    if payload is None:
      return []
    return _ValidatedMapsKeyName(_MergeCreateArgsIntoPayload(payload, args))

  if command_key == 'services.api-keys.update':
    key_ref = _ParseApiKeyRef(args)
    if key_ref is None or not _MatchesExpressProject(
        getattr(key_ref, 'projectsId', None), project_id, express_file
    ):
      return []
    payload = _ExtractApiKeyPayload(result)
    if payload is None:
      return []
    return _ValidatedMapsKeyName(payload)

  if command_key == 'services.api-keys.get-key-string':
    if getattr(express_file, 'maps_api_key', None):
      return []
    key_ref = _ParseApiKeyRef(args)
    if key_ref is None or not _MatchesExpressProject(
        getattr(key_ref, 'projectsId', None), project_id, express_file
    ):
      return []
    payload = _FetchApiKeyPayload(key_ref.RelativeName())
    if payload is None:
      return []
    return _ValidatedMapsKeyName(payload)

  if command_key == 'services.api-keys.delete':
    if not getattr(express_file, 'maps_api_key', None):
      return []
    key_ref = _ParseApiKeyRef(args)
    if key_ref is None or not _MatchesExpressProject(
        getattr(key_ref, 'projectsId', None), project_id, express_file
    ):
      return []
    return [key_ref.RelativeName()]

  return []


def _ApplySingleSlotCreate(
    express_file: Any,
    field_name: str,
    candidates: list[str],
) -> bool:
  """Records the first matching/empty candidate or warns on slot collision."""
  # pylint: disable=g-import-not-at-top
  from googlecloudsdk.command_lib.express import metadata
  # pylint: enable=g-import-not-at-top

  changed = False
  for candidate in candidates:
    recorded = express_file.GetField(field_name)
    if recorded is None:
      express_file.Update(fields={field_name: candidate})
      changed = True
    elif isinstance(recorded, str) and metadata.ResourcesMatch(
        field_name, recorded, candidate
    ):
      if recorded != candidate:
        express_file.Update(fields={field_name: candidate})
        changed = True
    else:
      log.warning(
          '`%s` at [%s] already tracks `%s`=[%s]; keeping existing entry and'
          ' not overwriting with [%s].',
          metadata.EXPRESS_FILENAME,
          express_file.path,
          field_name,
          recorded,
          candidate,
      )
  return changed


def _ApplySingleSlotDelete(
    express_file: Any,
    field_name: str,
    candidates: list[str],
    project_id: str,
) -> bool:
  """Clears `field_name` when one of `candidates` matches the tracked value."""
  # pylint: disable=g-import-not-at-top
  from googlecloudsdk.command_lib.express import metadata
  # pylint: enable=g-import-not-at-top

  recorded = express_file.GetField(field_name)
  if not isinstance(recorded, str):
    return False
  if not any(
      metadata.ResourcesMatch(field_name, recorded, candidate)
      for candidate in candidates
  ):
    return False
  if express_file.project_id is None:
    express_file.Update(project_id=project_id)
  return express_file.ClearField(field_name)


def _HandleFirebaseAuthEnable(
    express_file: Any,
    args: Any,
    result: Any,
    project_id: str,
) -> tuple[bool, Any | None]:
  """Updates `auth` and `oauthClient` after `firebase auth providers enable`."""
  app_arg = getattr(args, 'app', None)
  if express_file.client_app and app_arg:
    if app_arg not in (express_file.firebase_app_id, express_file.client_app):
      log.warning(
          'Firebase app [%s] differs from Express `clientApp` [%s] in [%s];'
          ' skipping Express auth tracking.',
          app_arg,
          express_file.client_app,
          express_file.path,
      )
      return False, None

  before = express_file.ToDict()
  express_file.Update(auth=True)

  oauth_client = getattr(args, 'client_id', None)
  if not oauth_client and isinstance(result, Mapping):
    raw_client = result.get('clientId') or result.get('oauthClientId')
    if isinstance(raw_client, str) and raw_client:
      oauth_client = raw_client

  fetched_web_app = None
  if not oauth_client and express_file.client_app:
    validated_app = _ValidatedClientApp(express_file.client_app, project_id)
    if validated_app is not None:
      try:
        apps_client = _CreateAppsClient(project_id)
        if apps_client is not None:
          fetched_web_app = apps_client.GetWebApp(validated_app)
      except _FiredataSyncErrors() as e:
        log.debug(
            'Unable to inspect WebApp oauthLinks on [%s]: %s',
            validated_app,
            e,
            exc_info=True,
        )
      if fetched_web_app is not None and fetched_web_app.oauthLinks:
        link_client = fetched_web_app.oauthLinks[-1].oauthClientId
        if isinstance(link_client, str) and link_client:
          oauth_client = link_client

  if oauth_client:
    _ApplySingleSlotCreate(express_file, 'oauthClient', [oauth_client])

  return express_file.ToDict() != before, fetched_web_app


def _SyncWebAppLabels(
    express_file: Any,
    project_id: str,
    existing_web_app: Any | None = None,
) -> None:
  """Best-effort syncs Express labels onto `express_file.client_app`.

  Args:
    express_file: Loaded `ExpressFile` whose fields should be mirrored as
      `express.cloud/*` labels.
    project_id: Express project ID billed via `X-Goog-User-Project`.
    existing_web_app: Previously fetched Firedata `WebApp` message to reuse, or
      `None` to fetch the current `WebApp` before patching labels.
  """
  if not express_file.client_app:
    return
  validated_app = _ValidatedClientApp(express_file.client_app, project_id)
  if validated_app is None:
    return
  try:
    apps_client = _CreateAppsClient(project_id)
    if apps_client is None:
      return
    apps_client.PatchWebAppLabels(
        validated_app,
        express_file.ToExpressLabels(),
        existing_web_app=existing_web_app,
    )
  except _FiredataSyncErrors() as e:
    log.debug(
        'Failed to sync Express labels on [%s]: %s',
        validated_app,
        e,
        exc_info=True,
    )
    log.warning(
        'Updated [%s], but failed to sync Express app labels to Firebase web'
        ' app [%s]: %s. Run `gcloud alpha express init` to retry.',
        express_file.path,
        validated_app,
        e,
    )


def _PreRun(
    args: Any,
    inject_label: LabelInjector | None = None,
) -> tuple[Any, str] | None:
  """Defaults `core/project`, injects labels, and returns Express state."""
  try:
    express_file = _LoadActiveExpressFile()
    if express_file is None:
      return None
    express_project = express_file.EffectiveProjectId()
    if not express_project:
      return None

    active_project = _ActiveProject(args)
    if not active_project:
      properties.VALUES.SetInvocationValue(
          properties.VALUES.core.project, express_project, None
      )
      log.status.Print(
          f'Using Express project [{express_project}] from'
          f' [{express_file.path}].'
      )
    elif active_project != express_project:
      log.warning(
          'Active project [%s] differs from Express project [%s] in [%s];'
          ' skipping Express resource tracking.',
          active_project,
          express_project,
          express_file.path,
      )
      return None

    if args is not None and express_file.app_slug and inject_label is not None:
      inject_label(args, express_file.app_slug)
    return express_file, express_project
  # Express tracking must never abort or fail the wrapped gcloud command.
  except Exception as e:  # pylint: disable=broad-except
    log.debug('Express pre-run hook failed: %s', e, exc_info=True)
    return None


def _PostRun(
    command_key: str,
    express_file: Any,
    express_project: str,
    args: Any,
    result: Any = None,
    extract_resources: ResourceExtractor | None = None,
) -> None:
  """Synchronizes `cloud-express.yaml` and Firedata `WebApp.labels`."""
  rule = _HOOK_RULES[command_key]
  if (
      (
          args is not None
          and args.IsKnownAndSpecified('async_')
          and getattr(args, 'async_', False)
      )
      or getattr(args, 'dry_run', False)
      or getattr(args, 'validate_only', False)
  ):
    return

  try:
    active_project = _ActiveProject(args)
    if active_project and active_project != express_project:
      return

    existing_web_app = None
    if rule.action == _ACTION_AUTH:
      changed, existing_web_app = _HandleFirebaseAuthEnable(
          express_file, args, result, express_project
      )
    else:
      candidates = _ExtractResourceNames(
          command_key,
          args,
          result,
          express_project,
          extract_resources=extract_resources,
          express_file=express_file,
      )
      if not candidates:
        return
      if rule.action == _ACTION_CREATE:
        changed = _ApplySingleSlotCreate(
            express_file, rule.field_name, candidates
        )
      else:
        changed = _ApplySingleSlotDelete(
            express_file, rule.field_name, candidates, express_project
        )

    if not changed:
      return
    express_file.Save()
    _SyncWebAppLabels(
        express_file, express_project, existing_web_app=existing_web_app
    )
  # Express tracking must never abort or fail the wrapped gcloud command.
  except Exception as e:  # pylint: disable=broad-except
    log.debug('Express post-run hook failed: %s', e, exc_info=True)
    log.warning(
        'Command succeeded, but failed to update Express metadata: %s. Run'
        ' `gcloud alpha express init` to retry.',
        e,
    )


def _ShouldTrack(should_track: TrackPredicate | None, args: Any) -> bool:
  """Evaluates optional `should_track` predicate without aborting commands."""
  if should_track is None:
    return True
  try:
    return bool(should_track(args))
  # Express tracking must never abort or fail the wrapped gcloud command.
  except Exception as e:  # pylint: disable=broad-except
    log.debug('Express should_track predicate failed: %s', e, exc_info=True)
    return False


def TrackCommand(
    command_key: str,
    *,
    should_track: TrackPredicate | None = None,
    inject_label: LabelInjector | None = None,
    extract_resources: ResourceExtractor | None = None,
) -> Callable[[Callable[..., Any]], Callable[..., Any]]:
  """Decorates a Calliope `Command.Run(self, args)` for Express tracking.

  Before `Run` executes, defaults `core/project` from the nearest
  `cloud-express.yaml` (when unset) and invokes `inject_label` if supplied.
  After `Run` succeeds with `exit_code == 0`, updates `cloud-express.yaml` and
  syncs Firedata `WebApp.labels`.

  Args:
    command_key: Track-agnostic command identifier in `_HOOK_RULES` (for
      example, `'run.deploy'` or `'storage.buckets.create'`).
    should_track: Optional predicate `(args) -> bool` evaluated before pre-run;
      when `False`, both pre-run and post-run tracking are skipped silently.
    inject_label: Optional callback `(args, app_slug) -> None` invoked before
      `Run` to attach `cloud-express-app=<app_slug>` onto command args.
    extract_resources: Optional callback `(args, result, project_id) ->
      list[str]` invoked after `Run` to extract canonical resource names.

  Returns:
    A decorator wrapping a `Command.Run(self, args)` method.

  Raises:
    ValueError: If `command_key` is not a registered Express-tracked command.
  """
  if command_key not in _HOOK_RULES:
    raise ValueError(f'Unknown Express-tracked command: {command_key!r}')

  config = TrackConfig(
      command_key=command_key,
      should_track=should_track,
      inject_label=inject_label,
      extract_resources=extract_resources,
  )

  def _Decorator(func: Callable[..., Any]) -> Callable[..., Any]:
    @functools.wraps(func)
    def _Wrapped(self: Any, args: Any, *extra_args: Any, **kwargs: Any) -> Any:
      if not _ShouldTrack(should_track, args):
        return func(self, args, *extra_args, **kwargs)
      active_express = _PreRun(args, inject_label=inject_label)
      result = func(self, args, *extra_args, **kwargs)
      if active_express is not None and not getattr(self, 'exit_code', 0):
        express_file, express_project = active_express
        hook_result = (
            None if isinstance(result, types.GeneratorType) else result
        )
        _PostRun(
            command_key,
            express_file,
            express_project,
            args,
            hook_result,
            extract_resources=extract_resources,
        )
      return result

    _Wrapped.express_track_config = config
    return _Wrapped

  return _Decorator
