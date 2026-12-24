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
"""Routing policy YAML conversion and diffing for VirtualModels."""

import re

from googlecloudsdk.api_lib.util import apis
from googlecloudsdk.command_lib.export import util as export_util
from googlecloudsdk.core import exceptions
from googlecloudsdk.core import properties
from googlecloudsdk.core import yaml
from googlecloudsdk.core.resource import resource_property

_EXPECTED_KIND = 'VirtualModel'
_MODEL_ENDPOINT_PATTERN = re.compile(
    r'^projects/[^/]+/locations/[^/]+/modelEndpoints/[^/]+$'
)

_ALLOWED_RAW_PREDICT_API_STANDARDS = frozenset({
    'OPEN_AI_CHAT_V1',
    'ANTHROPIC_MESSAGES_V1',
})

_ALLOWED_TOP_LEVEL_KEYS = frozenset({
    'apiVersion',
    'kind',
    'metadata',
    'targets',
    'interfaces',
    'routingRules',
    'defaultModelEndpoint',
})

_ALLOWED_METADATA_KEYS = frozenset({
    'name',
    'displayName',
    'description',
    'labels',
    'etag',
})

_ALLOWED_INTERFACE_KEYS = frozenset({
    'url',
    'protocolBinding',
    'apiStandard',
    'wrappingProtocol',
    'model',
    'publisher',
})

_ALLOWED_ROUTING_RULE_KEYS = frozenset({
    'id',
    'static',
    'priorityWithHealthcheck',
})

_ALLOWED_PRIORITY_CANDIDATE_KEYS = frozenset({
    'modelEndpoint',
    'failureStatusCodes',
})

_MUTABLE_UPDATE_FIELDS = (
    'defaultModelEndpoint',
    'description',
    'displayName',
    'interfaces',
    'labels',
    'routingRules',
    'targets',
)


class VirtualModelConfigError(exceptions.Error):
  """Raised when the VirtualModel YAML routing policy configuration is invalid."""


def GetSchemaPath(api_version='v1alpha1', for_help=False):
  """Returns the YAML validation schema path for VirtualModel policies."""
  return export_util.GetSchemaPath(
      'networkservices', api_version, _EXPECTED_KIND, for_help=for_help
  )


def _GetExpectedApiVersion(api_version):
  """Returns the expected YAML apiVersion for the active universe domain."""
  return 'networkservices.{}/{}'.format(
      properties.VALUES.core.universe_domain.Get(), api_version
  )


def _GetModelEndpointPrefix():
  """Returns the full resource name prefix for Agent Registry endpoints."""
  return '//agentregistry.{}/'.format(
      properties.VALUES.core.universe_domain.Get()
  )


def _ValidateAllowedKeys(data, allowed_keys, context):
  """Raises VirtualModelConfigError if unknown keys are present in data."""
  unknown_keys = sorted(str(k) for k in set(data.keys()) - allowed_keys)
  if unknown_keys:
    raise VirtualModelConfigError(
        'Unknown field(s) in {}: {}. Allowed fields are: {}.'.format(
            context, ', '.join(unknown_keys), ', '.join(sorted(allowed_keys))
        )
    )


def _RequireNonEmptyString(value, field_name, required=False):
  """Validates a non-empty string field and returns its stripped value."""
  if not isinstance(value, str) or not value.strip():
    if required:
      raise VirtualModelConfigError(
          '`{}` is required and must be a non-empty string.'.format(field_name)
      )
    raise VirtualModelConfigError(
        '`{}` must be a non-empty string.'.format(field_name)
    )
  return value.strip()


def _ValidateModelEndpoint(model_endpoint, field_name):
  """Validates an Agent Registry ModelEndpoint resource reference."""
  if not isinstance(model_endpoint, str) or not model_endpoint.strip():
    raise VirtualModelConfigError(
        '`{}` must be a non-empty string referencing an Agent Registry '
        'ModelEndpoint.'.format(field_name)
    )
  endpoint_ref = model_endpoint.strip()
  expected_prefix = _GetModelEndpointPrefix()
  relative_ref = endpoint_ref
  if endpoint_ref.startswith('//'):
    relative_ref = (
        endpoint_ref[len(expected_prefix) :]
        if endpoint_ref.startswith(expected_prefix)
        else ''
    )
  if not _MODEL_ENDPOINT_PATTERN.match(relative_ref):
    raise VirtualModelConfigError(
        '`{}` must be an explicit reference to an Agent Registry ModelEndpoint'
        ' in the format'
        ' `projects/{{project}}/locations/{{location}}/modelEndpoints/'
        '{{model_endpoint}}` or `{}projects/{{project}}/locations/'
        '{{location}}/modelEndpoints/{{model_endpoint}}`, got `{}`.'.format(
            field_name, expected_prefix, endpoint_ref
        )
    )
  return endpoint_ref


def _ParseTargets(targets_data, messages):
  """Parses the `targets` section of the YAML configuration."""
  if not isinstance(targets_data, dict) or not targets_data:
    raise VirtualModelConfigError(
        '`targets` must be a non-empty mapping containing `resources`.'
    )

  _ValidateAllowedKeys(targets_data, frozenset({'resources'}), 'targets')
  resources_list = targets_data['resources']
  if not isinstance(resources_list, list):
    raise VirtualModelConfigError(
        '`targets.resources` must be a list of target resource URIs.'
    )

  cleaned_uris = [
      _RequireNonEmptyString(uri, 'targets.resources[{}]'.format(idx))
      for idx, uri in enumerate(resources_list)
  ]
  if not cleaned_uris:
    return []
  return [messages.VirtualModelTarget(resources=cleaned_uris)]


def _ParseEnumValue(enum_str, enum_cls, field_name, context):
  """Parses an UPPER_SNAKE_CASE protorpc enum string for a YAML interface field."""
  normalized = enum_str.strip()
  try:
    return enum_cls(normalized)
  except TypeError as e:
    valid_values = [name for name, _ in enum_cls.to_dict().items()]
    raise VirtualModelConfigError(
        'Invalid `{}` value `{}` in {}. Valid values are: {}.'.format(
            field_name, enum_str, context, ', '.join(sorted(valid_values))
        )
    ) from e


def _ParseInterfaces(policy_dict, messages):
  """Parses `interfaces` from the YAML configuration."""
  raw_interfaces = policy_dict.get('interfaces')
  if not isinstance(raw_interfaces, list) or not raw_interfaces:
    raise VirtualModelConfigError(
        '`interfaces` is required and must be a non-empty list of model '
        'interfaces.'
    )

  protocol_enum_cls = messages.ModelInterface.ProtocolBindingValueValuesEnum
  api_standard_enum_cls = messages.ModelInterface.ApiStandardValueValuesEnum
  wrapping_enum_cls = messages.ModelInterface.WrappingProtocolValueValuesEnum
  interfaces = []
  for idx, iface_dict in enumerate(raw_interfaces):
    context = 'interfaces[{}]'.format(idx)
    if not isinstance(iface_dict, dict):
      raise VirtualModelConfigError('`{}` must be a mapping.'.format(context))
    _ValidateAllowedKeys(iface_dict, _ALLOWED_INTERFACE_KEYS, context)

    model = _RequireNonEmptyString(
        iface_dict.get('model'), '{}.model'.format(context), required=True
    )
    url = _RequireNonEmptyString(
        iface_dict.get('url'), '{}.url'.format(context), required=True
    )

    if 'protocolBinding' in iface_dict:
      protocol_binding = _RequireNonEmptyString(
          iface_dict['protocolBinding'], '{}.protocolBinding'.format(context)
      )
      parsed_protocol_binding = _ParseEnumValue(
          protocol_binding,
          protocol_enum_cls,
          'protocolBinding',
          context,
      )
      if (
          parsed_protocol_binding
          == protocol_enum_cls.PROTOCOL_BINDING_UNSPECIFIED
      ):
        raise VirtualModelConfigError(
            '`{}.protocolBinding` cannot be `PROTOCOL_BINDING_UNSPECIFIED`.'
            .format(context)
        )
    else:
      parsed_protocol_binding = protocol_enum_cls.HTTP_JSON

    # Keep interface config explicit aside from defaulting protocolBinding to
    # HTTP_JSON.
    api_standard = _RequireNonEmptyString(
        iface_dict.get('apiStandard'),
        '{}.apiStandard'.format(context),
        required=True,
    )
    parsed_api_standard = _ParseEnumValue(
        api_standard,
        api_standard_enum_cls,
        'apiStandard',
        context,
    )

    resolved_wrapping = None
    if 'wrappingProtocol' in iface_dict:
      wrapping_protocol = _RequireNonEmptyString(
          iface_dict['wrappingProtocol'], '{}.wrappingProtocol'.format(context)
      )
      parsed_wrapping = _ParseEnumValue(
          wrapping_protocol,
          wrapping_enum_cls,
          'wrappingProtocol',
          context,
      )
      if parsed_wrapping != wrapping_enum_cls.WRAPPING_PROTOCOL_UNSPECIFIED:
        resolved_wrapping = parsed_wrapping

    if (
        resolved_wrapping == wrapping_enum_cls.RAW_PREDICT
        and str(parsed_api_standard) not in _ALLOWED_RAW_PREDICT_API_STANDARDS
    ):
      raise VirtualModelConfigError(
          '`{}.wrappingProtocol` (`RAW_PREDICT`) is only supported when '
          '`apiStandard` is `OPEN_AI_CHAT_V1` or `ANTHROPIC_MESSAGES_V1`.'
          .format(context)
      )

    resolved_publisher = None
    if 'publisher' in iface_dict:
      resolved_publisher = _RequireNonEmptyString(
          iface_dict['publisher'], '{}.publisher'.format(context)
      )

    iface_msg = messages.ModelInterface(
        model=model,
        url=url,
        protocolBinding=parsed_protocol_binding,
        apiStandard=parsed_api_standard,
    )
    if resolved_wrapping is not None:
      iface_msg.wrappingProtocol = resolved_wrapping
    if resolved_publisher is not None:
      iface_msg.publisher = resolved_publisher
    interfaces.append(iface_msg)

  return interfaces


def _ParseStaticAction(static_spec, messages, context):
  """Parses a `static` routing rule."""
  model_endpoint = _ValidateModelEndpoint(static_spec, context)
  return messages.StaticRouting(modelEndpoint=model_endpoint)


def _ParsePriorityAction(priority_list, messages, context):
  """Parses a `priorityWithHealthcheck` routing rule."""
  if not isinstance(priority_list, list) or not priority_list:
    raise VirtualModelConfigError(
        '`{}` must be a non-empty list of priority candidates.'.format(context)
    )

  candidates = []
  for idx, item in enumerate(priority_list):
    item_context = '{}[{}]'.format(context, idx)
    if not isinstance(item, dict):
      raise VirtualModelConfigError(
          '`{}` must be a mapping.'.format(item_context)
      )
    _ValidateAllowedKeys(item, _ALLOWED_PRIORITY_CANDIDATE_KEYS, item_context)
    if 'modelEndpoint' not in item:
      raise VirtualModelConfigError(
          '`{}.modelEndpoint` is required and must reference an Agent Registry '
          'ModelEndpoint.'.format(item_context)
      )
    candidate_ref = _ValidateModelEndpoint(
        item['modelEndpoint'], '{}.modelEndpoint'.format(item_context)
    )

    failure_codes = []
    if 'failureStatusCodes' in item:
      raw_codes = item['failureStatusCodes']
      if not isinstance(raw_codes, list) or not raw_codes:
        raise VirtualModelConfigError(
            '`{}.failureStatusCodes` must be a non-empty list of HTTP status '
            'code integers.'.format(item_context)
        )
      for code in raw_codes:
        if isinstance(code, bool) or not isinstance(code, int):
          raise VirtualModelConfigError(
              'Each status code in `{}.failureStatusCodes` must be an integer.'
              .format(item_context)
          )
        failure_codes.append(code)

    candidates.append(
        messages.ModelCandidate(
            modelEndpoint=candidate_ref,
            failureStatusCodes=failure_codes,
        )
    )

  return messages.PriorityRouting(
      healthCheck=messages.PriorityRoutingHealthCheckStrategy(
          candidates=candidates
      )
  )


def _ParseRoutingRules(routing_rules_data, messages):
  """Parses `routingRules` from the YAML configuration."""
  if not isinstance(routing_rules_data, list) or not routing_rules_data:
    raise VirtualModelConfigError(
        '`routingRules` is required and must be a non-empty list of routing '
        'rules.'
    )

  rules = []
  for idx, rule_dict in enumerate(routing_rules_data):
    context = 'routingRules[{}]'.format(idx)
    if not isinstance(rule_dict, dict):
      raise VirtualModelConfigError('`{}` must be a mapping.'.format(context))
    _ValidateAllowedKeys(rule_dict, _ALLOWED_ROUTING_RULE_KEYS, context)

    has_static = 'static' in rule_dict
    has_priority = 'priorityWithHealthcheck' in rule_dict
    if has_static == has_priority:
      raise VirtualModelConfigError(
          'Exactly one of `static` or `priorityWithHealthcheck` must be '
          'specified in `{}`.'.format(context)
      )

    rule_msg = messages.RoutingRule()
    if 'id' in rule_dict:
      rule_msg.id = _RequireNonEmptyString(
          rule_dict['id'], '{}.id'.format(context)
      )

    if has_static:
      rule_msg.staticRoute = _ParseStaticAction(
          rule_dict['static'], messages, '{}.static'.format(context)
      )
    else:
      rule_msg.priorityRoute = _ParsePriorityAction(
          rule_dict['priorityWithHealthcheck'],
          messages,
          '{}.priorityWithHealthcheck'.format(context),
      )
    rules.append(rule_msg)

  return rules


def ParseRoutingPolicyYaml(yaml_contents, api_version):
  """Parses a VirtualModel YAML policy string into (yaml_id, VirtualModel).

  Args:
    yaml_contents: str, The YAML policy contents.
    api_version: str, The Network Services API version (e.g. 'v1alpha1').

  Returns:
    tuple[str | None, messages.VirtualModel]: The short resource ID from
    `metadata.name` (or None if omitted) and the constructed `VirtualModel`
    message.

  Raises:
    VirtualModelConfigError: If the YAML contents are invalid.
  """
  try:
    policy_dict = yaml.load(yaml_contents)
  except yaml.YAMLParseError as e:
    raise VirtualModelConfigError(
        'Failed to parse routing policy YAML: {}'.format(e)
    ) from e

  if not isinstance(policy_dict, dict):
    raise VirtualModelConfigError(
        'Routing policy YAML must be a YAML mapping/object.'
    )

  _ValidateAllowedKeys(policy_dict, _ALLOWED_TOP_LEVEL_KEYS, 'root')

  expected_api_version = _GetExpectedApiVersion(api_version)
  if 'apiVersion' in policy_dict:
    api_version_field = policy_dict['apiVersion']
    if (
        not isinstance(api_version_field, str)
        or api_version_field.strip() != expected_api_version
    ):
      raise VirtualModelConfigError(
          'Unsupported `apiVersion` `{}`. Expected `{}`.'.format(
              api_version_field, expected_api_version
          )
      )

  if 'kind' in policy_dict:
    kind_field = policy_dict['kind']
    if not isinstance(kind_field, str) or kind_field.strip() != _EXPECTED_KIND:
      raise VirtualModelConfigError(
          'Unsupported `kind` `{}`. Expected `{}`.'.format(
              kind_field, _EXPECTED_KIND
          )
      )

  metadata = {}
  if 'metadata' in policy_dict:
    if not isinstance(policy_dict['metadata'], dict):
      raise VirtualModelConfigError('`metadata` must be a mapping.')
    metadata = policy_dict['metadata']
    _ValidateAllowedKeys(metadata, _ALLOWED_METADATA_KEYS, 'metadata')

  virtual_model_id = None
  if 'name' in metadata:
    virtual_model_id = _RequireNonEmptyString(metadata['name'], 'metadata.name')

  messages = apis.GetMessagesModule('networkservices', api_version)
  virtual_model = messages.VirtualModel()

  if 'displayName' in metadata:
    if not isinstance(metadata['displayName'], str):
      raise VirtualModelConfigError('`metadata.displayName` must be a string.')
    virtual_model.displayName = metadata['displayName'].strip()

  if 'description' in metadata:
    if not isinstance(metadata['description'], str):
      raise VirtualModelConfigError('`metadata.description` must be a string.')
    virtual_model.description = metadata['description'].strip()

  if 'etag' in metadata:
    virtual_model.etag = _RequireNonEmptyString(
        metadata['etag'], 'metadata.etag'
    )

  if 'labels' in metadata:
    labels_dict = metadata['labels']
    if not isinstance(labels_dict, dict):
      raise VirtualModelConfigError(
          '`metadata.labels` must be a key-value mapping of strings.'
      )
    cleaned_labels = {}
    for k, v in labels_dict.items():
      if not isinstance(k, str) or not isinstance(v, str):
        raise VirtualModelConfigError(
            'All keys and values in `metadata.labels` must be strings.'
        )
      cleaned_key = k.strip()
      if not cleaned_key:
        raise VirtualModelConfigError(
            'All keys in `metadata.labels` must be non-empty strings.'
        )
      cleaned_labels[cleaned_key] = v.strip()
    virtual_model.labels = messages.VirtualModel.LabelsValue(
        additionalProperties=[
            messages.VirtualModel.LabelsValue.AdditionalProperty(key=k, value=v)
            for k, v in sorted(cleaned_labels.items())
        ]
    )

  if 'targets' in policy_dict:
    virtual_model.targets = _ParseTargets(policy_dict['targets'], messages)

  virtual_model.interfaces = _ParseInterfaces(policy_dict, messages)
  virtual_model.routingRules = _ParseRoutingRules(
      policy_dict.get('routingRules'), messages
  )

  if 'defaultModelEndpoint' in policy_dict:
    virtual_model.defaultModelEndpoint = _ValidateModelEndpoint(
        policy_dict['defaultModelEndpoint'], 'defaultModelEndpoint'
    )

  return virtual_model_id, virtual_model


def _ExtractShortId(resource_name):
  """Extracts the trailing resource ID from a relative resource name."""
  if not resource_name:
    return None
  return resource_name.rsplit('/', 1)[-1]


def _LabelsToDict(labels_value):
  """Converts a VirtualModel LabelsValue message into a sorted dict."""
  if not labels_value or not labels_value.additionalProperties:
    return {}
  return {
      prop.key: prop.value
      for prop in sorted(labels_value.additionalProperties, key=lambda p: p.key)
  }


def _InterfaceToDict(iface):
  """Converts a ModelInterface message into a YAML-serializable dict."""
  iface_dict = {'url': iface.url}
  if (
      iface.protocolBinding is not None
      and str(iface.protocolBinding) != 'PROTOCOL_BINDING_UNSPECIFIED'
  ):
    iface_dict['protocolBinding'] = str(iface.protocolBinding)
  if (
      iface.apiStandard is not None
      and str(iface.apiStandard) != 'API_STANDARD_UNSPECIFIED'
  ):
    iface_dict['apiStandard'] = str(iface.apiStandard)
  if (
      iface.wrappingProtocol is not None
      and str(iface.wrappingProtocol) != 'WRAPPING_PROTOCOL_UNSPECIFIED'
  ):
    iface_dict['wrappingProtocol'] = str(iface.wrappingProtocol)
  if iface.model:
    iface_dict['model'] = iface.model
  if iface.publisher:
    iface_dict['publisher'] = iface.publisher
  return iface_dict


def _RoutingRuleToDict(rule):
  """Converts a RoutingRule message into a YAML-serializable dict."""
  rule_dict = {}
  if rule.id:
    rule_dict['id'] = rule.id

  if rule.staticRoute is not None and rule.staticRoute.modelEndpoint:
    rule_dict['static'] = rule.staticRoute.modelEndpoint
  elif (
      rule.priorityRoute is not None
      and rule.priorityRoute.healthCheck is not None
  ):
    candidates = []
    for candidate in rule.priorityRoute.healthCheck.candidates:
      candidate_dict = {'modelEndpoint': candidate.modelEndpoint}
      if candidate.failureStatusCodes:
        candidate_dict['failureStatusCodes'] = list(
            candidate.failureStatusCodes
        )
      candidates.append(candidate_dict)
    rule_dict['priorityWithHealthcheck'] = candidates
  else:
    raise VirtualModelConfigError(
        'Cannot export VirtualModel routing rule without a supported '
        '`staticRoute` or `priorityRoute.healthCheck` action.'
    )
  return rule_dict


def _TargetsToResources(targets):
  """Flattens VirtualModel targets into an ordered list of resource URIs."""
  target_resources = []
  for target in targets or []:
    target_resources.extend(target.resources or [])
  return target_resources


def VirtualModelToPolicyYaml(virtual_model, api_version):
  """Converts a VirtualModel API message into an editable routing-policy dict.

  Omits output-only fields (`createTime`, `updateTime`, `modelEndpoint`) and
  server-assigned `etag` so the resulting YAML can be edited and passed cleanly
  to `virtual-models import`.

  Args:
    virtual_model: messages.VirtualModel, The retrieved VirtualModel message.
    api_version: str, The Network Services API version (e.g. 'v1alpha1').

  Returns:
    dict: Ordered YAML-serializable routing policy mapping.
  """
  policy_dict = {
      'apiVersion': _GetExpectedApiVersion(api_version),
      'kind': _EXPECTED_KIND,
  }

  metadata = {}
  short_id = _ExtractShortId(virtual_model.name)
  if short_id:
    metadata['name'] = short_id
  if virtual_model.displayName:
    metadata['displayName'] = virtual_model.displayName
  if virtual_model.description:
    metadata['description'] = virtual_model.description
  labels = _LabelsToDict(virtual_model.labels)
  if labels:
    metadata['labels'] = labels
  if metadata:
    policy_dict['metadata'] = metadata

  target_resources = _TargetsToResources(virtual_model.targets)
  if target_resources:
    policy_dict['targets'] = {'resources': target_resources}

  if virtual_model.interfaces:
    policy_dict['interfaces'] = [
        _InterfaceToDict(iface) for iface in virtual_model.interfaces
    ]
  if virtual_model.routingRules:
    policy_dict['routingRules'] = [
        _RoutingRuleToDict(rule) for rule in virtual_model.routingRules
    ]
  if virtual_model.defaultModelEndpoint:
    policy_dict['defaultModelEndpoint'] = virtual_model.defaultModelEndpoint

  return policy_dict


def _NormalizeScalar(value):
  return value or None


def _NormalizeRoutingRule(rule):
  """Returns a canonical comparison key for a RoutingRule message."""
  rule_id = rule.id or None
  if rule.staticRoute is not None and rule.staticRoute.modelEndpoint:
    return ('static', rule_id, rule.staticRoute.modelEndpoint)
  if (
      rule.priorityRoute is not None
      and rule.priorityRoute.healthCheck is not None
  ):
    return (
        'priority',
        rule_id,
        tuple(
            (c.modelEndpoint, tuple(c.failureStatusCodes or ()))
            for c in rule.priorityRoute.healthCheck.candidates or []
        ),
    )
  return ('raw', rule_id, rule.staticRoute, rule.priorityRoute)


def _FieldDiffers(field_name, updated_vm, existing_vm):
  """Returns whether a mutable VirtualModel field differs from existing_vm."""
  if field_name == 'labels':
    return _LabelsToDict(updated_vm.labels) != _LabelsToDict(existing_vm.labels)
  if field_name == 'interfaces':
    return [_InterfaceToDict(i) for i in updated_vm.interfaces or []] != [
        _InterfaceToDict(i) for i in existing_vm.interfaces or []
    ]
  if field_name == 'targets':
    return _TargetsToResources(updated_vm.targets) != _TargetsToResources(
        existing_vm.targets
    )
  if field_name == 'routingRules':
    return [
        _NormalizeRoutingRule(r) for r in updated_vm.routingRules or []
    ] != [_NormalizeRoutingRule(r) for r in existing_vm.routingRules or []]
  return _NormalizeScalar(
      updated_vm.get_assigned_value(field_name)
  ) != _NormalizeScalar(existing_vm.get_assigned_value(field_name))


def VirtualModelsAreEquivalent(existing_vm, imported_vm, api_version):
  """Returns whether imported_vm matches existing_vm in mutable policy data.

  Args:
    existing_vm: messages.VirtualModel | None, Existing VirtualModel resource.
    imported_vm: messages.VirtualModel | None, Parsed VirtualModel resource.
    api_version: str, Network Services API version (e.g. 'v1alpha1').

  Returns:
    bool: True if mutable policy fields and specified etag match.
  """
  del api_version
  if existing_vm is None or imported_vm is None:
    return False
  if imported_vm.etag is not None and imported_vm.etag != existing_vm.etag:
    return False
  for rule in existing_vm.routingRules or []:
    if _NormalizeRoutingRule(rule)[0] == 'raw':
      return False
  for rule in imported_vm.routingRules or []:
    if _NormalizeRoutingRule(rule)[0] == 'raw':
      return False
  return not any(
      _FieldDiffers(name, imported_vm, existing_vm)
      for name in _MUTABLE_UPDATE_FIELDS
  )


def ComputeUpdateMask(virtual_model, existing_vm):
  """Computes a comma-separated snake_case updateMask for changed fields.

  Args:
    virtual_model: messages.VirtualModel, Parsed VirtualModel resource.
    existing_vm: messages.VirtualModel, Existing VirtualModel resource.

  Returns:
    str: Comma-separated snake_case field paths that changed.

  Raises:
    VirtualModelConfigError: If no updatable fields changed.
  """
  fields = [
      resource_property.ConvertToSnakeCase(name)
      for name in _MUTABLE_UPDATE_FIELDS
      if _FieldDiffers(name, virtual_model, existing_vm)
  ]
  if not fields:
    if (
        virtual_model.etag is not None
        and virtual_model.etag != existing_vm.etag
    ):
      raise VirtualModelConfigError(
          'Specified `metadata.etag` ({}) does not match existing resource'
          ' etag ({}), and no updatable fields changed.'.format(
              virtual_model.etag, existing_vm.etag
          )
      )
    raise VirtualModelConfigError(
        'Routing policy makes no changes to updatable fields.'
    )
  return ','.join(fields)
