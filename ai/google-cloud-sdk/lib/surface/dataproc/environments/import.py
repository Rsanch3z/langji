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
"""Import environment command."""

from apitools.base.py import exceptions as apitools_exceptions
from googlecloudsdk.api_lib.dataproc import dataproc as dp
from googlecloudsdk.api_lib.dataproc import exceptions
from googlecloudsdk.calliope import base
from googlecloudsdk.command_lib.dataproc import flags
from googlecloudsdk.command_lib.dataproc.environments import util as env_util
from googlecloudsdk.command_lib.export import util as export_util
from googlecloudsdk.core.console import console_io


@base.DefaultUniverseOnly
@base.RegionalEndpointsSupported
@base.ReleaseTracks(base.ReleaseTrack.BETA, base.ReleaseTrack.GA)
class Import(base.Command):
  """Import a Managed Service for Apache Spark environment.

  If the environment doesn't exist, it is created from the imported
  configuration. Otherwise, its configuration is replaced by the imported
  configuration. If this command affects the environment other than making
  changes to the environment description or labels, a new revision of the
  environment is built. Fields that are missing from the imported configuration
  are cleared. If the imported configuration sets neither `baseVersion` nor
  `baseEnvironment`, the existing base is kept.

  To edit an existing environment, export it to a file, edit the file, and
  then import the file.

  Since the exported file doesn't contain the etag of the environment, by
  default the import also overwrites changes that were made to the environment
  after the export. To make the import fail in that case, specify the etag that
  the environment had before the export with `--etag`.
  """

  detailed_help = {
      'EXAMPLES': (
          """\
          To create or replace environment `my-env` in `us-central1` from a
          file named `my-env.yaml`, run:

            $ {command} my-env --location=us-central1 --source=my-env.yaml

          To edit environment `my-env` without overwriting changes that are
          made to it after the export, look up its etag, export the
          environment, edit the exported file, and then import the file with
          that etag:

            $ {parent_command} describe my-env --location=us-central1 \\
                --format="value(etag)"

            $ {parent_command} export my-env --location=us-central1 \\
                --destination=my-env.yaml

            $ {command} my-env --location=us-central1 \\
                --source=my-env.yaml --etag=ETAG
          """
      ),
  }

  @classmethod
  def Args(cls, parser):
    dataproc = dp.Dataproc(cls.ReleaseTrack(), api_version='v2')
    base.ASYNC_FLAG.AddToParser(parser)
    flags.AddTimeoutFlag(parser, default='35m')
    flags.AddEnvironmentResourceArg(parser, 'import', dataproc.api_version)
    export_util.AddImportFlags(parser)
    env_util.AddEtagFlag(
        parser,
        extra_help=(
            'Overrides an etag that is set in the imported configuration.'
            " If the environment doesn't exist, the etag in the imported"
            " configuration is ignored and this flag can't be specified."
        ),
    )

  def Run(self, args):
    environment_ref = args.CONCEPTS.environment.Parse()
    dataproc = dp.Dataproc(
        self.ReleaseTrack(),
        api_version='v2',
        location=environment_ref.locationsId,
    )
    environment = env_util.ReadEnvironment(
        dataproc, args.source, environment_ref
    )

    # Look up the environment instead of trying to create it first: the service
    # validates create requests before it checks whether the environment
    # exists, so creating an existing environment doesn't always fail with
    # ALREADY_EXISTS.
    try:
      dataproc.client.projects_locations_environments.Get(
          dataproc.messages.DataprocProjectsLocationsEnvironmentsGetRequest(
              name=environment_ref.RelativeName()
          )
      )
    except apitools_exceptions.HttpNotFoundError as not_found_error:
      if args.IsSpecified('etag'):
        # The caller expects an existing environment in a known state, so
        # creating one would not be what they asked for.
        raise exceptions.ArgumentError(
            "Cannot specify `--etag` because the environment '{0}' doesn't"
            ' exist. To create the environment, omit `--etag`.'.format(
                environment_ref.Name()
            )
        ) from not_found_error
      # An etag only applies to an existing environment. Drop one that came
      # from the file, for example from a file written by `describe`, so that
      # the file can still be used to create an environment.
      environment.etag = None
      return env_util.CreateEnvironment(
          dataproc, environment_ref, environment, args
      )

    if args.IsSpecified('etag'):
      # `etag` is a concurrency precondition (AIP-154), not a mutable field in
      # `updateMask`.
      environment.etag = args.etag
    elif environment.etag is not None and not environment.etag:
      # An empty etag is the same as no etag in the request, so the overwrite
      # would skip the check that the file asks for. A missing etag is `None`.
      raise exceptions.ArgumentError(
          'The `etag` in the imported configuration is empty, so the'
          " environment '{0}' would be overwritten without a check. Remove"
          ' `etag` from the configuration or specify a non-empty'
          ' `--etag`.'.format(environment_ref.Name())
      )

    console_io.PromptContinue(
        message=(
            "The environment '{0}' already exists and will be overwritten."
        ).format(environment_ref.Name()),
        cancel_on_no=True,
        cancel_string='Import canceled by user.',
    )
    return env_util.UpdateEnvironment(
        dataproc,
        environment_ref,
        environment,
        env_util.GetImportUpdateMask(environment),
        args,
    )
