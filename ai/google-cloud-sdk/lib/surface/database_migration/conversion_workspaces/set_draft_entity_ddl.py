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
"""Command to set the draft DDL of an entity in a conversion workspace."""

import argparse

from googlecloudsdk.api_lib.database_migration import resource_args
from googlecloudsdk.calliope import base
from googlecloudsdk.calliope import exceptions
from googlecloudsdk.command_lib.database_migration.conversion_workspaces import command_mixin
from googlecloudsdk.command_lib.database_migration.conversion_workspaces import flags as cw_flags
from googlecloudsdk.core import log


@base.RegionalEndpointsSupported
@base.Hidden
@base.ReleaseTracks(base.ReleaseTrack.GA)
@base.DefaultUniverseOnly
class SetDraftEntityDdl(
    command_mixin.ConversionWorkspacesCommandMixin,
    base.Command,
):
  """Set the draft DDL of an entity in a Database Migration conversion workspace."""

  detailed_help = {
      'DESCRIPTION': (
          """
        {command} updates the draft DDL of a database entity in a Database
        Migration Service conversion workspace. Provide the DDL either inline
        with `--ddl` or from a local file with `--ddl-file`. Optionally specify
        `--ddl-kind` to record user-edited (`user-edit`) or AI-generated (`ai`)
        DDL, and `--based-on-ddl-kind` to indicate which DDL a user edit is
        based on.
      """
      ),
      'EXAMPLES': (
          """\
        To set the draft DDL of a table from a string in a conversion workspace
        in location `us-central1`, run:

            $ {command} my-conversion-workspace --region=us-central1 --entity-name=public.my_table --entity-type=table --ddl="CREATE TABLE public.my_table (id INT);"

        To set the draft DDL of a view from a local file, run:

            $ {command} my-conversion-workspace --region=us-central1 --entity-name=public.my_view --entity-type=view --ddl-file=/path/to/view.sql
      """
      ),
  }

  @staticmethod
  def Args(parser: argparse.ArgumentParser) -> None:
    """Args is called by calliope to gather arguments for this command.

    Args:
      parser: An argparse parser that you can use to add arguments that go on
        the command line after this command. Positional arguments are allowed.
    """
    resource_args.AddConversionWorkspaceResourceArg(
        parser, 'to set draft entity DDL for'
    )
    cw_flags.AddEntityNameFlag(parser)
    cw_flags.AddEntityTypeFlag(parser)
    cw_flags.AddDdlFlags(parser)
    cw_flags.AddDdlKindFlag(parser)
    cw_flags.AddBasedOnDdlKindFlag(parser)

  def Run(
      self,
      args: argparse.Namespace,
  ) -> None:
    """Set the draft DDL of an entity in a DMS conversion workspace.

    Args:
      args: The arguments that this command was invoked with.
    """
    if args.ddl_kind == 'ai' and args.based_on_ddl_kind is not None:
      raise exceptions.InvalidArgumentException(
          '--based-on-ddl-kind',
          'Cannot be specified when --ddl-kind is set to `ai`.',
      )

    conversion_workspace_ref = args.CONCEPTS.conversion_workspace.Parse()
    client = self.GetClient(location=conversion_workspace_ref.locationsId)
    ddl = args.ddl if args.ddl is not None else args.ddl_file
    client.entities.SetDraftEntityDdl(
        name=conversion_workspace_ref.RelativeName(),
        entity_name=args.entity_name,
        entity_type=args.entity_type,
        ddl=ddl,
        ddl_kind=args.ddl_kind,
        based_on_ddl_kind=args.based_on_ddl_kind,
    )
    log.status.Print(
        f'Updated draft DDL for entity [{args.entity_name}] in conversion'
        f' workspace [{conversion_workspace_ref.conversionWorkspacesId}].'
    )
