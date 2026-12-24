#!/usr/bin/env python
"""BQ CLI helper functions for IDs."""

import collections
import re
import sys
from typing import Any, Optional, Tuple, Type, Union
from absl import app
import bq_utils
from utils import bq_error
from pyglib import stringutil

collections_abc = collections
if sys.version_info > (3, 8):
  collections_abc = collections.abc

# Characters that are not valid in any BigQuery resource ID and would alter the
# structure of a REST request URL if interpolated into a path segment.
# Sub-delims such as '&', '=', and ';' are not blocked here because flexible
# BigQuery table names can contain them and rejecting '?', '#', '%', and '/'
# prevents delimiter injection into query parameters or path segments.
_INVALID_RESOURCE_ID_CHARS = re.compile(r'[/\\?#%\x00-\x1f\x7f]')
_VALID_LOCATION_PATTERN = re.compile(r'[A-Za-z0-9_-]+')

# Reference fields whose values are interpolated as single path segments in REST
# request URLs.
_RESOURCE_ID_FIELDS = frozenset((
    'projectId',
    'datasetId',
    'tableId',
    'modelId',
    'routineId',
    'policyId',
    'jobId',
    'location',
    'reservationId',
    'capacityCommitmentId',
    'reservationAssignmentId',
    'reservationGroupId',
    'connectionId',
))

# Reference fields whose values are slash-delimited Data Transfer resource names
# (e.g., 'projects/<projectId>/locations/<location>/transferConfigs/<id>').
_TRANSFER_RESOURCE_NAME_FIELDS = frozenset((
    'transferConfigName',
    'transferRunName',
))


def validate_resource_id(field_name: str, value: str) -> None:
  """Checks that a resource ID can be used as a single REST path segment.

  Only project IDs may contain ':', e.g. 'example.com:my-project'. In other
  resource IDs, ':' starts a custom method name in the request path. Table IDs
  may end with a BigQuery streaming-buffer decorator suffix ('%-s' or '%+s').
  Location values must match `[A-Za-z0-9_-]+` (including the '-' wildcard).

  Args:
    field_name: The name of the ID field, e.g. 'datasetId'.
    value: The resource ID to check.

  Raises:
    bq_error.BigqueryInvalidResourceIdError: If the resource ID is not valid.
  """
  if not isinstance(value, str) or not value:
    raise bq_error.BigqueryInvalidResourceIdError(
        f'Invalid {field_name} {value!r}: resource ID must be a non-empty'
        ' string.'
    )
  if field_name == 'location':
    if not _VALID_LOCATION_PATTERN.fullmatch(value):
      raise bq_error.BigqueryInvalidResourceIdError(
          f'Invalid location {value!r}: location values may only contain'
          ' letters, digits, underscores, and hyphens.'
      )
    return
  checked_value = value
  if (
      field_name == 'tableId'
      and len(value) > 3
      and value.endswith(('%-s', '%+s'))
  ):
    checked_value = value[:-3]
  if (
      checked_value in ('.', '..')
      or _INVALID_RESOURCE_ID_CHARS.search(checked_value)
      or (field_name != 'projectId' and ':' in checked_value)
  ):
    raise bq_error.BigqueryInvalidResourceIdError(
        f'Invalid {field_name} {value!r}: resource IDs cannot be "." or'
        ' ".." or contain "/", "\\", "?", "#", "%", control characters or,'
        ' except for project IDs, ":".'
    )


def validate_transfer_resource_name(field_name: str, value: str) -> None:
  """Checks that a slash-delimited Data Transfer resource name is valid.

  Validates each path segment individually, permitting ':' only in the
  project ID segment immediately following 'projects', and applying location
  validation to the segment immediately following 'locations'.

  Args:
    field_name: The name of the resource field, e.g. 'transferConfigName'.
    value: The full or partial Data Transfer resource name to check.

  Raises:
    bq_error.BigqueryInvalidResourceIdError: If any segment is empty or invalid.
  """
  segments = value.split('/')
  if not value or any(not segment for segment in segments):
    raise bq_error.BigqueryInvalidResourceIdError(
        f'Invalid {field_name} {value!r}: resource name cannot contain'
        ' empty path segments.'
    )
  for index, segment in enumerate(segments):
    if index == 1 and segments[0] == 'projects':
      validate_resource_id('projectId', segment)
    elif (index == 1 and segments[0] == 'locations') or (
        index == 3 and segments[0] == 'projects' and segments[2] == 'locations'
    ):
      validate_resource_id('location', segment)
    else:
      validate_resource_id(field_name, segment)


def validate_project_resource_name(value: str) -> None:
  """Checks that a project resource name has the form 'projects/<projectId>'.

  Args:
    value: The project resource name to check.

  Raises:
    bq_error.BigqueryInvalidResourceIdError: If the resource name does not have
      the 2-segment form 'projects/<projectId>' or the project ID is invalid.
  """
  if not isinstance(value, str):
    raise bq_error.BigqueryInvalidResourceIdError(
        f'Invalid projectReference {value!r}: expected "projects/<projectId>".'
    )
  segments = value.split('/')
  if len(segments) != 2 or segments[0] != 'projects':
    raise bq_error.BigqueryInvalidResourceIdError(
        f'Invalid projectReference {value!r}: expected "projects/<projectId>".'
    )
  validate_resource_id('projectId', segments[1])


def format_project_location_path(project_id: str, location: str) -> str:
  """Validates project and location IDs and formats a parent resource path.

  Args:
    project_id: BigQuery project ID.
    location: BigQuery location ID (including '-' wildcard).

  Returns:
    Formatted `'projects/<project_id>/locations/<location>'` path string.

  Raises:
    bq_error.BigqueryInvalidResourceIdError: If project_id or location is
      invalid.
  """
  validate_resource_id('projectId', project_id)
  validate_resource_id('location', location)
  return f'projects/{project_id}/locations/{location}'


class ApiClientHelper:
  """Static helper methods and classes not provided by the discovery client."""

  def __init__(self, *unused_args, **unused_kwds):
    raise NotImplementedError('Cannot instantiate static class ApiClientHelper')

  class Reference(collections_abc.Mapping):
    """Base class for Reference objects returned by apiclient."""

    _required_fields = frozenset()
    _optional_fields = frozenset()
    _format_str = ''
    typename: Optional[str] = None

    def __init__(self, **kwds):
      # pylint: disable=unidiomatic-typecheck Check if this isn't a subclass.
      if type(self) == ApiClientHelper.Reference:
        self.typename: str = 'unimplemented'
        raise NotImplementedError(
            'Cannot instantiate abstract class ApiClientHelper.Reference'
        )
      for name in self._required_fields:
        if not kwds.get(name, ''):
          raise ValueError(
              'Missing required argument %s to %s'
              % (name, self.__class__.__name__)
          )
        setattr(self, name, kwds[name])
      for name in self._optional_fields:
        if kwds.get(name, ''):
          setattr(self, name, kwds[name])
      # Checked after all required fields are verified present so missing-field
      # errors are always reported first.
      for name in sorted(self._required_fields | self._optional_fields):
        if value := kwds.get(name):
          if name in _RESOURCE_ID_FIELDS:
            validate_resource_id(name, value)
          elif name in _TRANSFER_RESOURCE_NAME_FIELDS:
            validate_transfer_resource_name(name, value)

    @classmethod
    def Create(cls, **kwds: Any) -> 'ApiClientHelper.Reference':
      """Factory method for this class."""
      args = dict(
          (k, v)
          for k, v in kwds.items()
          if k in cls._required_fields.union(cls._optional_fields)
      )
      obj = cls(**args)
      if cls.typename:
        resource = ApiClientHelper.get_resource_name_from_type_name(
            cls.typename
        )
        bq_utils.SetBqCliUserAgentResource(resource, overwrite=False)
      return obj

    def __iter__(self):
      return iter(self._required_fields.union(self._optional_fields))

    def __getitem__(self, key):
      if key in self._optional_fields:
        if key in self.__dict__:
          return self.__dict__[key]
        else:
          return None
      if key in self._required_fields:
        return self.__dict__[key]
      raise KeyError(key)

    def __hash__(self):
      return hash(str(self))

    def __len__(self):
      return len(self._required_fields.union(self._optional_fields))

    def __str__(self):
      return stringutil.ensure_str(self._format_str % dict(self))

    def __repr__(self):
      return "%s '%s'" % (self.typename, self)

    def __eq__(self, other):
      d = dict(other)
      return all(
          getattr(self, name, None) == d.get(name, None)
          for name in self._required_fields.union(self._optional_fields)
      )

  class JobReference(Reference):
    """A JobReference."""

    _required_fields = frozenset(('projectId', 'jobId'))
    _optional_fields = frozenset(('location',))
    _format_str = '%(projectId)s:%(jobId)s'
    typename = 'job'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      self.jobId: str = kwds['jobId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

    def GetProjectReference(self) -> 'ApiClientHelper.ProjectReference':
      return ApiClientHelper.ProjectReference.Create(projectId=self.projectId)  # pyrefly: ignore[bad-return]

  class ProjectReference(Reference):
    """A ProjectReference."""

    _required_fields = frozenset(('projectId',))
    _format_str = '%(projectId)s'
    typename = 'project'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

    def GetDatasetReference(
        self, dataset_id: str
    ) -> 'ApiClientHelper.DatasetReference':
      return ApiClientHelper.DatasetReference.Create(  # pyrefly: ignore[bad-return]
          projectId=self.projectId, datasetId=dataset_id
      )

    def GetTableReference(
        self, dataset_id: str, table_id: str
    ) -> 'ApiClientHelper.TableReference':
      return ApiClientHelper.TableReference.Create(  # pyrefly: ignore[bad-return]
          projectId=self.projectId, datasetId=dataset_id, tableId=table_id
      )

  class DatasetReference(Reference):
    """A DatasetReference."""

    _required_fields = frozenset(('projectId', 'datasetId'))
    _format_str = '%(projectId)s:%(datasetId)s'
    typename = 'dataset'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      self.datasetId: str = kwds['datasetId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

    def GetProjectReference(self) -> 'ApiClientHelper.ProjectReference':
      return ApiClientHelper.ProjectReference.Create(projectId=self.projectId)  # pyrefly: ignore[bad-return]

    def GetTableReference(
        self, table_id: str
    ) -> 'ApiClientHelper.TableReference':
      return ApiClientHelper.TableReference.Create(  # pyrefly: ignore[bad-return]
          projectId=self.projectId, datasetId=self.datasetId, tableId=table_id
      )


  class TableReference(Reference):
    """A TableReference."""

    _required_fields = frozenset(('projectId', 'datasetId', 'tableId'))
    _format_str = '%(projectId)s:%(datasetId)s.%(tableId)s'
    typename = 'table'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      self.datasetId: str = kwds['datasetId']
      self.tableId: str = kwds['tableId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

    def GetDatasetReference(self) -> 'ApiClientHelper.DatasetReference':
      return ApiClientHelper.DatasetReference.Create(  # pyrefly: ignore[bad-return]
          projectId=self.projectId, datasetId=self.datasetId
      )

    def GetProjectReference(self) -> 'ApiClientHelper.ProjectReference':
      return ApiClientHelper.ProjectReference.Create(projectId=self.projectId)  # pyrefly: ignore[bad-return]

  class ModelReference(Reference):
    _required_fields = frozenset(('projectId', 'datasetId', 'modelId'))
    _format_str = '%(projectId)s:%(datasetId)s.%(modelId)s'
    typename = 'model'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      self.datasetId: str = kwds['datasetId']
      self.modelId: str = kwds['modelId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

  class RoutineReference(Reference):
    """A RoutineReference."""

    _required_fields = frozenset(('projectId', 'datasetId', 'routineId'))
    _format_str = '%(projectId)s:%(datasetId)s.%(routineId)s'
    _path_str = (
        'projects/%(projectId)s/datasets/%(datasetId)s/routines/%(routineId)s'
    )

    typename = 'routine'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      self.datasetId: str = kwds['datasetId']
      self.routineId: str = kwds['routineId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

    def path(self) -> str:
      return self._path_str % dict(self)

  class RowAccessPolicyReference(Reference):
    _required_fields = frozenset(
        ('projectId', 'datasetId', 'tableId', 'policyId')
    )
    _format_str = '%(projectId)s:%(datasetId)s.%(tableId)s.%(policyId)s'
    typename = 'row access policy'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      self.datasetId: str = kwds['datasetId']
      self.tableId: str = kwds['tableId']
      self.policyId: str = kwds['policyId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

  class TransferConfigReference(Reference):
    _required_fields = frozenset(('transferConfigName',))
    _format_str = '%(transferConfigName)s'
    typename = 'transfer config'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.transferConfigName: str = kwds['transferConfigName']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

  class TransferRunReference(Reference):
    _required_fields = frozenset(('transferRunName',))
    _format_str = '%(transferRunName)s'
    typename = 'transfer run'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.transferRunName: str = kwds['transferRunName']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

  class NextPageTokenReference(Reference):
    _required_fields = frozenset(('pageTokenId',))
    _format_str = '%(pageTokenId)s'
    typename = 'page token'

  class TransferLogReference(TransferRunReference):
    typename = 'transfer log'

  class EncryptionServiceAccount(Reference):
    _required_fields = frozenset(('serviceAccount',))
    _format_str = '%(serviceAccount)s'
    # typename is set to none because the EncryptionServiceAccount does not
    # store a 'reference', so when the object info is printed, it will omit
    # an unnecessary line that would have tried to print a reference in other
    # cases, i.e. datasets, tables, etc.
    typename = None

  class ReservationReference(Reference):
    """A reference to a BigQuery reservation."""
    _required_fields = frozenset(('projectId', 'location', 'reservationId'))
    _format_str = '%(projectId)s:%(location)s.%(reservationId)s'
    _path_str = 'projects/%(projectId)s/locations/%(location)s/reservations/%(reservationId)s'
    typename = 'reservation'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      self.location: str = kwds['location']
      self.reservationId: str = kwds['reservationId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

    def path(self) -> str:  # pylint: disable=invalid-name Legacy
      return self._path_str % dict(self)

  class CapacityCommitmentReference(Reference):
    """Helper class to provide a reference to capacity commitment."""

    _required_fields = frozenset(
        ('projectId', 'location', 'capacityCommitmentId')
    )
    _format_str = '%(projectId)s:%(location)s.%(capacityCommitmentId)s'
    _path_str = 'projects/%(projectId)s/locations/%(location)s/capacityCommitments/%(capacityCommitmentId)s'
    typename = 'capacity commitment'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      self.location: str = kwds['location']
      self.capacityCommitmentId: str = kwds['capacityCommitmentId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

    def path(self) -> str:  # pylint: disable=invalid-name Legacy
      return self._path_str % dict(self)

  class ReservationAssignmentReference(Reference):
    """Helper class to provide a reference to reservation assignment."""

    _required_fields = frozenset(('projectId', 'location', 'reservationId'))
    _optional_fields = frozenset(('reservationAssignmentId',))
    _format_str = '%(projectId)s:%(location)s.%(reservationId)s.%(reservationAssignmentId)s'
    _path_str = 'projects/%(projectId)s/locations/%(location)s/reservations/%(reservationId)s/assignments/%(reservationAssignmentId)s'
    _reservation_format_str = '%(projectId)s:%(location)s.%(reservationId)s'
    typename = 'reservation assignment'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds.get('projectId', '')
      self.location: str = kwds.get('location', '')
      self.reservationId: str = kwds.get('reservationId', '')
      self.reservationAssignmentId: str = kwds.get(
          'reservationAssignmentId', ''
      )
      # pylint: enable=invalid-name
      super().__init__(**kwds)

    def path(self) -> str:  # pylint: disable=invalid-name Legacy
      return self._path_str % dict(self)

    def reservation_path(self) -> str:  # pylint: disable=invalid-name Legacy
      return self._reservation_format_str % dict(self)

  class BiReservationReference(Reference):
    """Helper class to provide a reference to bi reservation."""

    _required_fields = frozenset(('projectId', 'location'))
    _format_str = '%(projectId)s:%(location)s'
    _path_str = 'projects/%(projectId)s/locations/%(location)s/biReservation'
    _create_path_str = 'projects/%(projectId)s/locations/%(location)s'
    typename = 'bi reservation'

    def path(self) -> str:  # pylint: disable=invalid-name Legacy
      return self._path_str % dict(self)

    def create_path(self) -> str:  # pylint: disable=invalid-name Legacy
      return self._create_path_str % dict(self)

  class ReservationGroupReference(Reference):
    """Helper class to provide a reference to reservation group."""

    _required_fields = frozenset(
        ('projectId', 'location', 'reservationGroupId')
    )
    _format_str = '%(projectId)s:%(location)s.%(reservationGroupId)s'
    _path_str = 'projects/%(projectId)s/locations/%(location)s/reservationGroups/%(reservationGroupId)s'
    typename = 'reservation group'

    def __init__(self, **kwds):
      # pylint: disable=invalid-name Aligns with API
      self.projectId: str = kwds['projectId']
      self.location: str = kwds['location']
      self.reservationGroupId: str = kwds['reservationGroupId']
      # pylint: enable=invalid-name
      super().__init__(**kwds)

    def path(self) -> str:  # pylint: disable=invalid-name Legacy
      return self._path_str % dict(self)

  class ConnectionReference(Reference):
    _required_fields = frozenset(('projectId', 'location', 'connectionId'))
    _format_str = '%(projectId)s.%(location)s.%(connectionId)s'
    _path_str = 'projects/%(projectId)s/locations/%(location)s/connections/%(connectionId)s'
    typename = 'connection'

    def path(self) -> str:  # pylint: disable=invalid-name Legacy
      return self._path_str % dict(self)

  @staticmethod
  def get_resource_name_from_type_name(name: str) -> str:
    """Get resource name from typename for the user agent string."""
    return bq_utils.Pluralize(name)


def typecheck(  # pylint: disable=invalid-name
    obj: ApiClientHelper.Reference,
    types: Union[
        Type[Optional[ApiClientHelper.Reference]],
        Tuple[Type[Optional[ApiClientHelper.Reference]], ...],
    ],
    message: Optional[str] = None,
    method: Optional[str] = None,
    # In code on the surface, taking user input, we throw a usage error.
    is_usage_error: bool = False,
) -> None:
  """Ensure the obj is the correct type, or throw a BigqueryTypeError."""
  if not isinstance(obj, types):
    if not message:
      if method:
        message = 'Invalid reference for %s: %r' % (method, obj)
      else:
        message = 'Type of %r is not one of %s' % (obj, types)
    if is_usage_error:
      raise app.UsageError(message)
    else:
      raise bq_error.BigqueryTypeError(message)
