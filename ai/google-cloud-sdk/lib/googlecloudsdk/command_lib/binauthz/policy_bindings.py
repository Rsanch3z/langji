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
"""Hooks for Binary Authorization policy-bindings commands."""

from __future__ import annotations

from typing import Any

from googlecloudsdk.api_lib.util import apis
from googlecloudsdk.command_lib.util.apis import update

_API_NAME = 'binaryauthorization'
_API_VERSION = 'v2alpha'


def ModifyUpdateRequest(unused_ref: Any, args: Any, request: Any) -> Any:
  """Builds the partial updateMask and clears gates on --clear-gate."""
  del unused_ref
  binding = request.trustPolicyBinding
  update_fields = []

  if args.IsSpecified('policy'):
    binding.trustPolicyRevision = None
    update_fields.append('trustPolicy')
  elif args.IsSpecified('policy_revision'):
    binding.trustPolicy = None
    update_fields.append('trustPolicyRevision')

  if args.IsSpecified('resource_selectors'):
    update_fields.append('resourceSelectors')

  if args.IsSpecified('enforcement_mode'):
    update_fields.append('enforcementMode')

  if args.IsSpecified('custom_gate'):
    binding.googleCloudGate = None
    update_fields.append('customGate')
  elif args.IsSpecified('google_cloud_gate'):
    binding.customGate = None
    update_fields.append('googleCloudGate')
  elif args.IsSpecified('clear_gate') and args.clear_gate:
    # Include both absent oneof fields in updateMask so fieldmask.ClonePaths
    # clears the server's active gate without overwriting concurrent edits.
    if binding is None:
      messages = apis.GetMessagesModule(_API_NAME, _API_VERSION)
      binding = messages.TrustPolicyBinding()
      request.trustPolicyBinding = binding
    binding.customGate = None
    binding.googleCloudGate = None
    update_fields.extend(['customGate', 'googleCloudGate'])

  if not update_fields:
    raise update.NoFieldsSpecifiedError(
        'Must specify at least one valid parameter to update.'
    )

  request.updateMask = ','.join(sorted(update_fields))
  return request
