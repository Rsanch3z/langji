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
"""Command to create a Firebase SQL Connect service."""

from googlecloudsdk.api_lib.firebase import sql as sql_util
from googlecloudsdk.calliope import base
from googlecloudsdk.command_lib.express import hooks as express_hooks
from googlecloudsdk.command_lib.firebase.sql import flags
from googlecloudsdk.core import log
from googlecloudsdk.core import properties


def _InjectExpressLabel(args, app_slug):
  """Attaches `cloud-express-app` onto Firebase SQL service create args."""
  labels = dict(getattr(args, 'labels', None) or {})
  labels.setdefault(express_hooks.RESOURCE_LABEL_KEY, app_slug)
  args.labels = labels


@base.RegionalEndpointsSupported
@base.DefaultUniverseOnly
@base.ReleaseTracks(base.ReleaseTrack.ALPHA)
class Create(base.CreateCommand):
  """Create a new Firebase SQL Connect service."""

  detailed_help = {
      'DESCRIPTION': (
          """\
          Create a new Firebase SQL Connect service.

          By default, when no database flags are specified, a new underlying
          Cloud SQL instance and database with the same ID as `SERVICE` will be
          created.

          Passing `--cloud-sql-instance-id` and `--database-id` links the new
          service to an existing Cloud SQL instance and database (or creates
          them if they do not exist).

          Passing `--alloydb-cluster-id`, `--alloydb-instance-id`, and
          `--database-id` links the new service to an existing AlloyDB Express
          cluster, its primary instance, and database in the same project and
          location as the service (or creates them if they do not exist).

          To apply initial SQL migrations on creation, pass the SQL root
          directory (for example, `./sql`, not `./sql/migrations`) via
          `--sql-source-dir`; see `--sql-source-dir` below for file naming,
          transaction header, and size requirements.
      """
      ),
      'EXAMPLES': (
          """\
          To create a service with a new default Cloud SQL instance and database:

            $ {command} my-service --location=us-central1

          To create a service linked to an existing Cloud SQL instance and database:

            $ {command} my-service --location=us-central1 --cloud-sql-instance-id=my-sql-instance --database-id=my-db

          To create a service linked to an AlloyDB cluster, instance, and
          database:

            $ {command} my-service --location=us-central1 --alloydb-cluster-id=my-cluster --alloydb-instance-id=my-instance --database-id=my-db

          To create a service with initial SQL migrations under
          `./sql/migrations/TIMESTAMP_NAME.sql`:

            $ {command} my-service --location=us-central1 --sql-source-dir=./sql
      """
      ),
  }

  @classmethod
  def Args(cls, parser):
    flags.AddServicePositionalArg(parser)
    flags.AddLocationFlag(parser, required=True)
    database_group = parser.add_group(
        help=(
            'Database configuration. If omitted, a new Cloud SQL instance and'
            ' database with the same ID as the service will be created.'
        ),
    )
    database_group.add_argument(
        '--database-id',
        required=True,
        help=(
            'Database ID to link to the service, or to create if it does not'
            ' exist.'
        ),
    )
    instance_group = database_group.add_group(
        mutex=True,
        required=True,
        help='Cloud SQL or AlloyDB instance that hosts the database.',
    )
    instance_group.add_argument(
        '--cloud-sql-instance-id',
        help=(
            'Cloud SQL instance ID or resource name to link to the service, or'
            ' to create if it does not exist.'
        ),
    )
    alloydb_group = instance_group.add_group(
        help=(
            'Both --alloydb-cluster-id and --alloydb-instance-id are required.'
        ),
    )
    alloydb_group.add_argument(
        '--alloydb-cluster-id',
        required=True,
        help=(
            'ID (not a resource name) of at most 55 characters for an AlloyDB'
            ' Express cluster to link to the service, or to create if it does'
            ' not exist.'
        ),
    )
    alloydb_group.add_argument(
        '--alloydb-instance-id',
        required=True,
        help=(
            'ID (not a resource name) of the primary AlloyDB instance in the'
            ' cluster to link to the service, or to create if it does not'
            ' exist.'
        ),
    )
    flags.AddSqlSourceDirFlag(parser)

  @express_hooks.TrackCommand(
      'firebase.sql.services.create',
      inject_label=_InjectExpressLabel,
  )
  def Run(self, args):
    service_id = args.service

    project_id = properties.VALUES.core.project.Get(required=True)
    client = sql_util.SqlClient()
    response = client.CreateService(
        service_id=service_id,
        location=args.location,
        project_id=project_id,
        database_id=args.database_id,
        cloud_sql_instance=args.cloud_sql_instance_id,
        alloydb_cluster_id=args.alloydb_cluster_id,
        alloydb_instance_id=args.alloydb_instance_id,
        sql_source_dir=args.sql_source_dir,
        labels=getattr(args, 'labels', None),
    )
    log.CreatedResource(service_id, kind='service')
    return response
