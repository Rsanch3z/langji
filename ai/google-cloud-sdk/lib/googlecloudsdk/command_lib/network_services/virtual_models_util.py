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
"""CLI flag and resource utilities for VirtualModels commands."""

from googlecloudsdk.api_lib import network_services as ns_api
from googlecloudsdk.calliope import base
from googlecloudsdk.calliope import exceptions as calliope_exceptions
from googlecloudsdk.calliope.concepts import concepts
from googlecloudsdk.command_lib.export import util as core_export_util
from googlecloudsdk.command_lib.util.apis import yaml_data
from googlecloudsdk.command_lib.util.concepts import concept_parsers


def GetVirtualModelResourceSpec(api_version):
  """Returns the ResourceSpec for VirtualModel.

  Args:
    api_version: str, The Network Services API version (e.g. 'v1alpha1').

  Returns:
    concepts.ResourceSpec: Resource specification for `virtualModel`.
  """
  data = yaml_data.ResourceYAMLData.FromPath('network_services.virtualModel')
  return concepts.ResourceSpec.FromYaml(
      data.GetData(), api_version=api_version
  )


def AddVirtualModelResourceArg(parser, verb, release_track):
  """Adds the required positional VirtualModel resource argument.

  Args:
    parser: argparse.ArgumentParser, Calliope argument parser to mutate.
    verb: str, Short verb phrase appended to the group help text.
    release_track: base.ReleaseTrack, Release track for API version lookup.
  """
  api_version = ns_api.API_VERSION_FOR_TRACK[release_track]
  concept_parsers.ConceptParser.ForResource(
      'virtual_model',
      GetVirtualModelResourceSpec(api_version),
      'Virtual model {}.'.format(verb),
      required=True,
  ).AddToParser(parser)


def AddImportFlags(parser, release_track):
  """Registers flags for `virtual-models import`.

  Args:
    parser: argparse.ArgumentParser, Calliope argument parser to mutate.
    release_track: base.ReleaseTrack, Release track for API version lookup.
  """
  AddVirtualModelResourceArg(parser, 'to import', release_track)
  core_export_util.AddImportFlags(parser)
  base.ASYNC_FLAG.AddToParser(parser)


def AddExportFlags(parser, release_track):
  """Registers flags for `virtual-models export`.

  Args:
    parser: argparse.ArgumentParser, Calliope argument parser to mutate.
    release_track: base.ReleaseTrack, Release track for API version lookup.
  """
  AddVirtualModelResourceArg(parser, 'to export', release_track)
  core_export_util.AddExportFlags(parser)


def ValidateVirtualModelNameMatch(virtual_model_ref, yaml_id):
  """Ensures positional VIRTUAL_MODEL agrees with YAML `metadata.name`.

  Args:
    virtual_model_ref: resources.Resource, Parsed positional VirtualModel ref.
    yaml_id: str | None, Optional `metadata.name` from YAML; None skips check.

  Raises:
    calliope_exceptions.InvalidArgumentException: If `yaml_id` is provided and
      differs from `virtual_model_ref.Name()`.
  """
  if yaml_id is not None and virtual_model_ref.Name() != yaml_id:
    raise calliope_exceptions.InvalidArgumentException(
        'VIRTUAL_MODEL',
        'Positional virtual model ID [{}] does not match `metadata.name` [{}] '
        'in the routing policy YAML.'.format(
            virtual_model_ref.Name(), yaml_id
        ),
    )
