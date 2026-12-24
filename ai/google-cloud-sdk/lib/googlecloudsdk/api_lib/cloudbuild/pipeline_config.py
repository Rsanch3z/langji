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
"""Parse pipeline config files and derive their update masks."""

import collections
import os

from apitools.base.protorpclite import messages as proto_messages
from apitools.base.py import encoding as apitools_encoding
from googlecloudsdk.api_lib.cloudbuild import cloudbuild_util
from googlecloudsdk.calliope import exceptions as c_exceptions
from googlecloudsdk.core import resources
from googlecloudsdk.core import yaml
from googlecloudsdk.core.resource import resource_property
from googlecloudsdk.core.util import files

# Fields of the Pipeline resource that the user is allowed to set. Everything
# else on the message is OUTPUT_ONLY, so it must never reach the update mask:
# the server rejects a mask that names an output-only field, which would make
# re-applying an exported pipeline fail. The order is significant only in that
# it fixes the order of the paths in the generated mask.
_MUTABLE_FIELDS = (
    'config',
    'displayName',
    'description',
    'serviceAccount',
    'annotations',
    'labels',
)

# Empty defaults substituted when a mutable field is explicitly null or blank
# in YAML (e.g. `displayName:` or `labels: null`). `apitools` decodes `None` by
# resetting the field on the message, which would omit it from the update mask
# instead of clearing it on the server.
_MUTABLE_FIELD_DEFAULTS = {
    'config': {},
    'displayName': '',
    'description': '',
    'serviceAccount': '',
    'annotations': {},
    'labels': {},
}

# Resource identity and server-generated fields to drop from the request body.
# `name` is resolved via the resource argument (and passed as the PATCH target
# path) rather than sent in the body. Most output-only fields are harmless to
# leave in the parsed message, because the mask allowlist keeps them out of the
# update. The etag is the exception: the server validates it, so an exported
# pipeline could not be re-applied without first hitting a checksum mismatch.
_IGNORED_FIELDS = ('etag', 'name')

# Top-level key that declares the pipeline's triggers inline. It is not a field
# of the Pipeline resource: `triggers` lists PipelineTrigger definitions, so it
# is split off before the pipeline is decoded and handed back raw to be
# converted by pipeline_trigger_config.LoadNestedTriggers.
_TRIGGERS_FIELD = 'triggers'

# Map fields whose user-defined keys must stay verbatim instead of being
# normalized from snake_case to camelCase.
_SKIP_CAMEL_CASE = frozenset([
    'annotations',
    'envMap',
    'env_map',
    'labels',
    'params',
    'secretEnv',
    'secret_env',
    'substitutions',
])

# A decoded pipeline config file.
#
# Attributes:
#   pipeline: messages.Pipeline, the decoded pipeline.
#   triggers: list|None, the raw `triggers` list, or None if the file has none.
PipelineConfig = collections.namedtuple(
    'PipelineConfig', ['pipeline', 'triggers']
)


def ComputeUpdateMask(pipeline):
  """Computes the update mask covering the fields set on a pipeline.

  A field is included whenever the definition assigns it a value, even if that
  value is empty (e.g. `displayName: ""`), so that a field can be cleared
  declaratively. Fields the definition omits are absent from the mask and are
  therefore left untouched by the server.

  Args:
    pipeline: messages.Pipeline, the pipeline to derive the mask from.

  Raises:
    c_exceptions.BadFileException: If the pipeline sets no mutable field. An
      empty mask must never be sent, because the server treats a missing mask
      as a request to replace every field of the stored pipeline.

  Returns:
    str, a comma-separated update mask.
  """
  fields = [
      resource_property.ConvertToSnakeCase(name)
      for name in _MUTABLE_FIELDS
      if pipeline.get_assigned_value(name) is not None
  ]
  if not fields:
    raise c_exceptions.BadFileException(
        'Pipeline definition does not set any of the following fields: [{}].'
        .format(', '.join(_MUTABLE_FIELDS))
    )
  return ','.join(fields)


def _ReadYamlMapping(path):
  """Reads a pipeline config file into a dict.

  Args:
    path: str, path to the JSON or YAML data to be decoded.

  Raises:
    c_exceptions.BadFileException: If the file is missing, cannot be parsed, or
      does not hold a mapping.

  Returns:
    dict, the decoded contents of the file.
  """
  path = files.ExpandHomeDir(path)
  if not os.path.exists(path) or os.path.isdir(path):
    raise c_exceptions.BadFileException(
        'Pipeline configuration file [{}] does not exist.'.format(path)
    )

  try:
    data = yaml.load_path(path)
  except Exception as e:
    raise c_exceptions.BadFileException(
        'Could not parse YAML/JSON from file [{}]: {}'.format(path, e)
    )

  if not data:
    raise c_exceptions.BadFileException(
        'Pipeline configuration file [{}] is empty.'.format(path)
    )

  if not isinstance(data, dict):
    raise c_exceptions.BadFileException(
        'Pipeline configuration file [{}] must contain a YAML mapping.'.format(
            path
        )
    )

  return data


def ExtractPipelineId(path):
  """Reads the pipeline ID declared by a pipeline config file.

  This resolves the pipeline resource argument when the user gives no ID on the
  command line. It deliberately reports any problem with the file as a missing
  ID rather than raising, leaving LoadPipelineConfigFromPath as the single
  place that diagnoses malformed definitions, since it produces a far more
  precise message than resource argument resolution could. When `name` in the
  file is a full resource name (`projects/*/locations/*/pipelines/<id>`), only
  the trailing pipeline ID is returned so explicit `--region` and `--project`
  flags are not silently overridden.

  Args:
    path: str, path to the JSON or YAML data to be decoded.

  Returns:
    str or None, the pipeline ID in `name`, or None if the file declares none.
  """
  try:
    data = _ReadYamlMapping(path)
  except c_exceptions.BadFileException:
    return None

  name = data.get('name')
  if not isinstance(name, str):
    return None
  name = name.strip()
  if not name:
    return None

  registry = resources.REGISTRY.Clone()
  registry.RegisterApiByName('cloudbuild', 'v1')
  try:
    return registry.ParseRelativeName(
        name,
        collection='cloudbuild.projects.locations.pipelines',
    ).Name()
  except resources.Error:
    return name


def _NormalizeKeys(value, preserve_keys=False):
  """Recursively converts snake_case proto field keys to camelCase.

  Keys directly inside user-defined map fields (`_SKIP_CAMEL_CASE`) are
  preserved verbatim while any nested message values (such as
  `ParameterDefinition` under `config.metadata.params`) still have their
  field keys normalized.

  Args:
    value: object, parsed YAML value (dict, list, or scalar).
    preserve_keys: bool, whether dict keys at this level are user-defined map
      keys that must not be camelCased.

  Returns:
    object, copy of `value` with proto field keys converted to camelCase.
  """
  if isinstance(value, dict):
    normalized = {}
    for key, item in value.items():
      if preserve_keys or not isinstance(key, str):
        out_key = key
      else:
        out_key = cloudbuild_util.SnakeToCamelString(key)
      next_preserve = not preserve_keys and key in _SKIP_CAMEL_CASE
      normalized[out_key] = _NormalizeKeys(item, preserve_keys=next_preserve)
    return normalized
  if isinstance(value, list):
    return [_NormalizeKeys(elem) for elem in value]
  return value


def _CollectInvalidFields(value, prefix=''):
  """Recursively collects unrecognized fields and invalid enum values.

  `apitools` records both unknown field names and invalid or explicit `null`
  enum values in `all_unrecognized_fields()`, marking enum entries with
  `Variant.ENUM`. Explicit `null` values on singular enum fields are ignored so
  they behave like other unset nullable fields, while non-null invalid enum
  values are collected separately for a clearer error message.

  Args:
    value: object, decoded proto message, list, or scalar.
    prefix: str, dotted path prefix from the root Pipeline message.

  Returns:
    tuple[list[str], list[str]], `(unrecognized_fields, invalid_enums)` with
    dotted paths from the root Pipeline message.
  """
  unrecognized = []
  invalid_enums = []
  if isinstance(value, proto_messages.Message):
    for name in value.all_unrecognized_fields():
      field_path = '{}.{}'.format(prefix, name) if prefix else name
      raw_val, variant = value.get_unrecognized_field_info(name)
      if variant == proto_messages.Variant.ENUM:
        if raw_val is None:
          continue
        invalid_enums.append('{}={!r}'.format(field_path, raw_val))
      else:
        unrecognized.append(field_path)
    for field in value.all_fields():
      field_val = getattr(value, field.name)
      if field_val is None:
        continue
      # `additionalProperties` is the standard field name used by `apitools` to
      # represent map types in generated proto messages.
      if field.name == 'additionalProperties' and isinstance(field_val, list):
        for item in field_val:
          item_prefix = '{}[{}]'.format(prefix, item.key)
          sub_unrecognized, sub_invalid_enums = _CollectInvalidFields(
              item.value, item_prefix
          )
          unrecognized.extend(sub_unrecognized)
          invalid_enums.extend(sub_invalid_enums)
        continue
      next_prefix = (
          '{}.{}'.format(prefix, field.name) if prefix else field.name
      )
      sub_unrecognized, sub_invalid_enums = _CollectInvalidFields(
          field_val, next_prefix
      )
      unrecognized.extend(sub_unrecognized)
      invalid_enums.extend(sub_invalid_enums)
  elif isinstance(value, list):
    for i, item in enumerate(value):
      item_prefix = '{}[{}]'.format(prefix, i)
      sub_unrecognized, sub_invalid_enums = _CollectInvalidFields(
          item, item_prefix
      )
      unrecognized.extend(sub_unrecognized)
      invalid_enums.extend(sub_invalid_enums)
  return unrecognized, invalid_enums


def LoadPipelineConfigFromPath(path, messages):
  """Loads a pipeline config file into a Pipeline message.

  The file may also declare the pipeline's triggers inline in a top-level
  `triggers` list, which is returned undecoded.

  Args:
    path: str, path to the JSON or YAML data to be decoded.
    messages: module, the messages module that has a Pipeline type.

  Raises:
    c_exceptions.BadFileException: If the file is missing, cannot be parsed, or
      does not describe a pipeline.

  Returns:
    PipelineConfig, the decoded pipeline and its raw nested triggers list.
  """
  data = _ReadYamlMapping(path)
  clean_data = dict(data)

  # The nested triggers section is not a pipeline field, so it must come out
  # before the decoder sees it or it would be reported as unrecognized.
  triggers = clean_data.pop(_TRIGGERS_FIELD, None)

  clean_data = _NormalizeKeys(clean_data)

  for field in _IGNORED_FIELDS:
    clean_data.pop(field, None)

  for field, empty_val in _MUTABLE_FIELD_DEFAULTS.items():
    if field in clean_data and clean_data[field] is None:
      clean_data[field] = empty_val

  try:
    pipeline = apitools_encoding.PyValueToMessage(messages.Pipeline, clean_data)
  except Exception as e:
    raise c_exceptions.BadFileException(
        'Failed to parse Pipeline definition into API message: {}'.format(e)
    )

  # Keys that match no field (and invalid enum values) are stored as
  # unrecognized fields by the decoder rather than raising, which would turn a
  # typo into a definition that applies cleanly but drops the setting.
  unrecognized_fields, invalid_enums = _CollectInvalidFields(pipeline)
  if unrecognized_fields:
    raise c_exceptions.BadFileException(
        'Pipeline configuration file [{}] contains unrecognized fields: [{}].'
        .format(path, ', '.join(sorted(unrecognized_fields)))
    )
  if invalid_enums:
    raise c_exceptions.BadFileException(
        'Pipeline configuration file [{}] contains invalid enum values: [{}].'
        .format(path, ', '.join(sorted(invalid_enums)))
    )

  return PipelineConfig(pipeline=pipeline, triggers=triggers)


def LoadInlinePipelineFromPath(path, messages, service_account=None):
  """Loads a pipeline config file into an InlinePipeline message.

  Uses LoadPipelineConfigFromPath so that `pipelines run --file` and `pipelines
  apply --file` share the exact same YAML parser and validation rules. Metadata
  fields that only apply to persisted Pipeline resources (such as `name`,
  `displayName`, `description`, `labels`, `annotations`, and `triggers`) are
  ignored.

  Args:
    path: str, path to the JSON or YAML data to be decoded.
    messages: module, the messages module that has an InlinePipeline type.
    service_account: str|None, optional orchestration service account resource
      name (`projects/{project}/serviceAccounts/{email}`) that overrides the
      top-level `serviceAccount` field in the pipeline file.

  Raises:
    c_exceptions.BadFileException: If the file is missing, cannot be parsed,
      does not describe a pipeline, omits required `config`, or omits
      `serviceAccount` when `service_account` is not provided.
    c_exceptions.InvalidArgumentException: If `service_account` is explicitly
      provided as an empty or whitespace-only string.

  Returns:
    messages.InlinePipeline, the decoded inline pipeline definition.
  """
  config = LoadPipelineConfigFromPath(path, messages)
  if (
      config.pipeline.config is None
      or config.pipeline.config == messages.PipelineConfig()
  ):
    raise c_exceptions.BadFileException(
        'Inline pipeline file [{}] must specify a non-empty `config`.'.format(
            path
        )
    )
  if service_account is not None:
    resolved_sa = service_account.strip()
    if not resolved_sa:
      raise c_exceptions.InvalidArgumentException(
          '--service-account',
          'Must specify a non-empty service account.',
      )
  else:
    resolved_sa = (config.pipeline.serviceAccount or '').strip()
    if not resolved_sa:
      raise c_exceptions.BadFileException(
          'Inline pipeline file [{}] must specify a non-empty `serviceAccount`,'
          ' or provide `--service-account`.'.format(path)
      )
  return messages.InlinePipeline(
      config=config.pipeline.config,
      serviceAccount=resolved_sa,
  )
