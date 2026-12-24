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
"""Command to query formability for accelerator interconnects."""

import itertools

from googlecloudsdk.api_lib.compute import base_classes
from googlecloudsdk.api_lib.compute import constants
from googlecloudsdk.api_lib.compute import request_helper
from googlecloudsdk.calliope import arg_parsers
from googlecloudsdk.calliope import base
from googlecloudsdk.calliope import parser_arguments
from googlecloudsdk.calliope import parser_extensions
from googlecloudsdk.command_lib.compute import flags as compute_flags
from googlecloudsdk.command_lib.compute.accelerator_interconnects import util
from googlecloudsdk.core import exceptions as core_exceptions
from googlecloudsdk.core import log
from googlecloudsdk.core import properties


@base.UniverseCompatible
@base.RegionalEndpointsSupported
@base.ReleaseTracks(base.ReleaseTrack.PREVIEW)
class QueryFormability(base.ListCommand):
  """Query formability for accelerator interconnects."""

  @staticmethod
  def Args(parser: parser_arguments.ArgumentInterceptor) -> None:
    base.URI_FLAG.RemoveFromParser(parser)
    compute_flags.AddZoneFlag(
        parser,
        resource_type='accelerator interconnect',
        operation_type='query formability',
    )
    parser.add_argument(
        '--subblocks',
        type=arg_parsers.ArgList(min_length=1),
        metavar='SUBBLOCK',
        required=True,
        help='List of reservation subblock names or resource URLs to evaluate.',
    )
    parser.display_info.AddFormat("""
        table(
          partitionId:label=PARTITION_ID,
          acceleratorTopology:label=TOPOLOGY,
          status.state:label=STATE,
          status.infrastructureHealth:label=INFRA_HEALTH,
          status.instanceState:label=INSTANCE_STATE,
          status.usageState:label=USAGE_STATE,
          subblock.basename():label=SUBBLOCK,
          parent:label=PARENT,
          status.acceleratorInterconnect.basename():label=ACCELERATOR_INTERCONNECT:optional,
          status.instance.basename():label=INSTANCE:optional,
          status.error.errors.map().firstof(message, code).list(separator="; "):label=ERROR:wrap:optional
        )
    """)
    parser.display_info.AddCacheUpdater(None)

  def Run(
      self, args: parser_extensions.Namespace
  ) -> list[util.PartitionFormabilityRecord]:
    holder = base_classes.ComputeApiHolder(self.ReleaseTrack())
    client = holder.client
    messages = client.messages

    if not getattr(args, 'zone', None):
      args.zone = properties.VALUES.compute.zone.Get(required=True)

    project = properties.VALUES.core.project.GetOrFail()
    zone = args.zone

    if holder.resources:
      zone_ref = holder.resources.Parse(
          zone,
          params={'project': project},
          collection='compute.zones',
      )
      project = zone_ref.project
      zone = zone_ref.zone

    subblocks = util.ParseSubblocks(args.subblocks)

    has_client_side_transforms = bool(
        args.filter or args.sort_by or args.flatten
    )

    max_results = None
    if not has_client_side_transforms:
      if args.page_size is not None:
        max_results = args.page_size
      if args.limit is not None:
        if max_results is None or args.limit < max_results:
          max_results = args.limit
      if max_results is not None:
        max_results = min(max_results, constants.MAX_RESULTS_PER_PAGE)

    request = util.MakeQueryFormabilityRequest(
        messages=messages,
        project=project,
        zone=zone,
        subblocks=subblocks,
        max_results=max_results,
    )

    service = client.apitools_client.acceleratorInterconnects
    method_name = 'QueryFormability'

    limit = None if has_client_side_transforms else args.limit
    errors = []
    responses = list(
        itertools.islice(
            request_helper.MakeRequests(
                requests=[(service, method_name, request)],
                http=client.apitools_client.http,
                batch_url=client.batch_url,
                errors=errors,
            ),
            limit,
        )
    )
    if errors:
      raise core_exceptions.MultiError(errors)

    results = util.TransformFormabilityResponse(responses)
    for record in results:
      status = record.get('status')
      if isinstance(status, dict) and 'error' in status:
        message = util.ExtractFormabilityErrorMessage(status['error'])
        subblock_name = record.get('subblock', '').split('/')[-1]
        log.warning(
            'Subblock [{0}] formability item error: {1}'.format(
                subblock_name, message or 'Evaluation failed'
            )
        )

    self._had_results = bool(results)
    if not results:
      log.status.Print('No partitions found for the specified subblocks.')
      return []

    return results

  def Epilog(self, resources_were_displayed: bool) -> None:
    if getattr(self, '_had_results', True):
      super().Epilog(resources_were_displayed)


QueryFormability.detailed_help = {
    'brief': 'Query formability for accelerator interconnects.',
    'DESCRIPTION': (
        """
        *{command}* queries hierarchical partition trees across dense
        reservation subblocks to determine physical topology health, instance
        lifecycle states, and placement formability for accelerator
        interconnects in a specified zone.
    """
    ),
    'EXAMPLES': (
        """
        To query formability for subblock `sb-1` in zone `us-central1-a`:

          $ {command} --zone=us-central1-a --subblocks=sb-1

        To query formability across multiple subblocks:

          $ {command} --zone=us-central1-a --subblocks=sb-1,sb-2

        To filter results by a specific accelerator topology shape
        (e.g., 4x4x4):

          $ {command} --zone=us-central1-a --subblocks=sb-1 \
              --filter="acceleratorTopology=4x4x4"
    """
    ),
}
