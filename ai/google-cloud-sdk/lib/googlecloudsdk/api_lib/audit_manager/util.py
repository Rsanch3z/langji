# -*- coding: utf-8 -*- #
# Copyright 2024 Google LLC. All Rights Reserved.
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
"""Utilities for Audit Manager API, Client Generation Functions."""

from googlecloudsdk.api_lib.audit_manager import constants
from googlecloudsdk.api_lib.util import apis
from googlecloudsdk.calliope import exceptions as calliope_exceptions
from googlecloudsdk.core import properties
from googlecloudsdk.core.util import regional


def GetClientInstance(
    *,
    api_version: constants.ApiVersion,
    no_http: bool = False,
    location: str | None = None,
):
  """Returns an Audit Manager API client instance."""
  effective_location = (
      None if not location or location == 'global' else location
  )
  try:
    endpoint_override = properties.VALUES.api_endpoint_overrides.Property(
        'auditmanager'
    ).Get()
  except properties.NoSuchPropertyError:
    endpoint_override = None

  if (
      not no_http
      and not endpoint_override
      and effective_location is None
      and regional.IsRegionalEndpointRequired()
  ):
    raise calliope_exceptions.InvalidArgumentException(
        '--location',
        'A regional location must be provided when regional endpoint mode'
        ' (regional/endpoint_mode=regional) is enabled. Specify'
        ' --location=<REGION> or use'
        ' --endpoint-mode=global|regional-preferred.',
    )

  return apis.GetClientInstance(
      'auditmanager',
      api_version.value,
      no_http=no_http,
      location=effective_location,
  )


def GetMessagesModule(*, api_version: constants.ApiVersion, client=None):
  if client is not None:
    return client.MESSAGES_MODULE
  return apis.GetMessagesModule('auditmanager', api_version.value)
