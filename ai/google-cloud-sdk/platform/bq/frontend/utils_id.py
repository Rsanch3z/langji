#!/usr/bin/env python
"""BQ CLI helper functions for IDs for the frontend."""

import re
from clients import utils as bq_client_utils
from utils import bq_id_utils

_PROJECT_RESOURCE_PATTERN = re.compile(r'projects/([^/]+)')
_TRANSFER_PROJECT_PREFIX_PATTERN = re.compile(r'projects/([^/]+)(?:/|$)')


def FormatDataTransferIdentifiers(
    client,
    transfer_identifier: str,
    field_name: str = 'transferConfigName',
) -> str:
  """Formats a transfer config or run identifier.

  Transfer configuration/run commands should be able to support different
  formats of how the user could input the project information. This function
  will take the user input and create a uniform transfer config or
  transfer run reference that can be used for various commands.

  This function will also set the client's project id to the specified
  project id.

  Args:
    client: The BigQuery CLI client used for fallback project resolution.
    transfer_identifier: The raw transfer config or transfer run identifier.
    field_name: The resource field name reported in validation errors (e.g.,
      'transferConfigName' or 'transferRunName').

  Returns:
    The formatted transfer config or run.

  Raises:
    bq_error.BigqueryInvalidResourceIdError: If any resource name segment is
      invalid.
  """

  formatted_identifier = transfer_identifier
  match = _TRANSFER_PROJECT_PREFIX_PATTERN.match(transfer_identifier)
  if not match:
    formatted_identifier = (
        'projects/'
        + bq_client_utils.GetProjectReference(id_fallbacks=client).projectId
        + '/'
        + transfer_identifier
    )
  bq_id_utils.validate_transfer_resource_name(field_name, formatted_identifier)
  if match:
    # TODO(b/324243535): Refactor out this side-effect.
    client.project_id = match.group(1)

  return formatted_identifier


def FormatProjectIdentifier(client, project_id: str) -> str:
  """Formats a project identifier.

  If the user specifies a project with "projects/${PROJECT_ID}", isolate the
  project id and return it.

  This function will also set the client's project id to the specified
  project id.

  Returns:
    The project is.

  Raises:
    bq_error.BigqueryInvalidResourceIdError: If the project ID is invalid.
  """

  match = _PROJECT_RESOURCE_PATTERN.fullmatch(project_id)
  formatted_identifier = match.group(1) if match else project_id
  if formatted_identifier:
    bq_id_utils.validate_resource_id('projectId', formatted_identifier)
  if match:
    # TODO(b/324243535): Refactor out this side-effect.
    client.project_id = formatted_identifier

  return formatted_identifier
