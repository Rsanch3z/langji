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
"""API client for VirtualModel operations in Network Services."""

from googlecloudsdk.api_lib import network_services as ns_api
from googlecloudsdk.api_lib.util import waiter
from googlecloudsdk.core import resources


class VirtualModelsClient:
  """Client for VirtualModel operations in the Network Services API.

  Attributes:
    client: Apitools client instance for the Network Services API.
    messages: Apitools messages module for the Network Services API.
  """

  def __init__(self, release_track):
    """Initializes the instance.

    Args:
      release_track: base.ReleaseTrack, Release track for selecting the API
        version.
    """
    self.client = ns_api.GetClientInstance(release_track)
    self.messages = ns_api.GetMessagesModule(release_track)
    self._service = self.client.projects_locations_virtualModels
    self._operations_service = self.client.projects_locations_operations

  def Get(self, virtual_model_ref):
    """Calls GetVirtualModel and returns the VirtualModel message.

    Args:
      virtual_model_ref: resources.Resource, Parsed VirtualModel resource ref.

    Returns:
      messages.VirtualModel: The fetched VirtualModel resource.
    """
    request_cls = (
        self.messages.NetworkservicesProjectsLocationsVirtualModelsGetRequest
    )
    request = request_cls(name=virtual_model_ref.RelativeName())
    return self._service.Get(request)

  def Create(self, virtual_model_ref, virtual_model):
    """Calls CreateVirtualModel and returns the long-running operation.

    Args:
      virtual_model_ref: resources.Resource, Parsed VirtualModel resource ref.
      virtual_model: messages.VirtualModel, Resource payload to create.

    Returns:
      messages.Operation: The created long-running operation.
    """
    virtual_model.name = virtual_model_ref.RelativeName()
    request_cls = (
        self.messages.NetworkservicesProjectsLocationsVirtualModelsCreateRequest
    )
    request = request_cls(
        parent=virtual_model_ref.Parent().RelativeName(),
        virtualModelId=virtual_model_ref.Name(),
        virtualModel=virtual_model,
    )
    return self._service.Create(request)

  def Patch(self, virtual_model_ref, virtual_model, update_mask):
    """Calls PatchVirtualModel and returns the long-running operation.

    Args:
      virtual_model_ref: resources.Resource, Parsed VirtualModel resource ref.
      virtual_model: messages.VirtualModel, Updated resource payload.
      update_mask: str, Comma-separated snake_case fields to update.

    Returns:
      messages.Operation: The patch long-running operation.
    """
    virtual_model.name = virtual_model_ref.RelativeName()
    request_cls = (
        self.messages.NetworkservicesProjectsLocationsVirtualModelsPatchRequest
    )
    request = request_cls(
        name=virtual_model_ref.RelativeName(),
        virtualModel=virtual_model,
        updateMask=update_mask,
    )
    return self._service.Patch(request)

  def WaitForOperation(self, operation, message):
    """Polls a VirtualModel LRO until completion and returns the resource.

    Args:
      operation: messages.Operation, Long-running operation to poll.
      message: str, Progress tracker status message.

    Returns:
      messages.VirtualModel: The resulting VirtualModel resource.
    """
    op_ref = resources.REGISTRY.ParseRelativeName(
        operation.name,
        collection='networkservices.projects.locations.operations',
    )
    return waiter.WaitFor(
        waiter.CloudOperationPoller(self._service, self._operations_service),
        op_ref,
        message,
    )
