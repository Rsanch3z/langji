# -*- coding: utf-8 -*- #
# Copyright 2023 Google LLC. All Rights Reserved.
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
"""Command to list Composer workloads."""

import collections

from googlecloudsdk.api_lib.composer import dags_util
from googlecloudsdk.api_lib.composer import environments_util as environments_api_util
from googlecloudsdk.api_lib.composer import environments_workloads_util as workloads_util
from googlecloudsdk.api_lib.composer import util as api_util
from googlecloudsdk.calliope import base
from googlecloudsdk.command_lib.composer import flags
from googlecloudsdk.command_lib.composer import image_versions_util as image_versions_command_util
from googlecloudsdk.command_lib.composer import resource_args
from googlecloudsdk.command_lib.composer import util as command_util
from googlecloudsdk.core import resources
from googlecloudsdk.core.resource import resource_projector

DETAILED_HELP = {'EXAMPLES': """\
      To display Composer workloads for the environment named ``environment-1'', run:
      $ {command} environment-1
    """}

COMPOSER3_IS_REQUIRED_MSG = """\
The operation is not supported for given environment. Composer version {composer_version} or greater is required.
"""


_RUNNING_FILTER = 'state=RUNNING'


@base.UniverseCompatible
@base.ReleaseTracks(base.ReleaseTrack.GA)
class ListWorkloads(base.Command):
  """List Composer workloads, supported in Composer 3 environments or greater."""

  detailed_help = DETAILED_HELP

  @staticmethod
  def Args(parser):
    resource_args.AddEnvironmentResourceArg(
        parser, 'for which to display workloads'
    )

  def Run(self, args):
    env_ref = args.CONCEPTS.environment.Parse()
    release_track = self.ReleaseTrack()
    env_obj = environments_api_util.Get(env_ref, release_track=release_track)
    if not image_versions_command_util.IsVersionComposer3Compatible(
        image_version=env_obj.config.softwareConfig.imageVersion
    ):
      raise command_util.InvalidUserInputError(
          COMPOSER3_IS_REQUIRED_MSG.format(
              composer_version=flags.MIN_COMPOSER3_VERSION,
          )
      )

    workloads_service = workloads_util.EnvironmentsWorkloadsService(
        release_track
    )

    return workloads_service.List(
        env_ref,
    )


@base.UniverseCompatible
@base.ReleaseTracks(base.ReleaseTrack.BETA)
class ListWorkloadsBeta(ListWorkloads):
  """List Composer workloads, supported in Composer 3 environments or greater."""

  @staticmethod
  def Args(parser):
    ListWorkloads.Args(parser)
    flags.SHOW_RUNNING_TASKS_FLAG.AddToParser(parser)

  def Run(self, args):
    workloads = super().Run(args)
    if not args.show_running_tasks:
      return workloads

    release_track = self.ReleaseTrack()
    if not _HasCeleryWorkers(workloads, release_track):
      return workloads

    env_ref = args.CONCEPTS.environment.Parse()
    return _AttachRunningTaskInstancesToCeleryWorkers(
        env_ref, workloads, release_track
    )


@base.UniverseCompatible
@base.ReleaseTracks(base.ReleaseTrack.ALPHA)
class ListWorkloadsAlpha(ListWorkloadsBeta):
  """List Composer workloads, supported in Composer 3 environments or greater."""


def _HasCeleryWorkers(workloads, release_track):
  """Returns whether any workload in workloads is a Celery worker."""
  celery_worker_type = _GetCeleryWorkerType(release_track)
  return any(workload.type == celery_worker_type for workload in workloads)


def _AttachRunningTaskInstancesToCeleryWorkers(
    env_ref, workloads, release_track
):
  """Attaches running task instances to Celery worker workloads.

  Args:
    env_ref: Resource, the reference to the Composer environment.
    workloads: list of ComposerWorkload messages.
    release_track: base.ReleaseTrack, the release track of the command.

  Returns:
    A list of serialized workload dicts, where each Celery worker workload
    includes a `runningTasks` list summarizing its running task
    instances.
  """
  celery_worker_type = _GetCeleryWorkerType(release_track)
  task_instances = _ListRunningTaskInstances(env_ref, release_track)
  tasks_by_hostname = _GroupTasksByHostname(task_instances)
  return [
      _SerializeWorkload(workload, celery_worker_type, tasks_by_hostname)
      for workload in workloads
  ]


def _GroupTasksByHostname(task_instances):
  """Groups running task instance summaries by worker hostname."""
  tasks_by_hostname = collections.defaultdict(list)
  for task_instance in task_instances:
    tasks_by_hostname[task_instance.hostname].append(
        _ToRunningTaskInstance(task_instance)
    )
  return tasks_by_hostname


def _SerializeWorkload(workload, celery_worker_type, tasks_by_hostname):
  """Serializes a workload, attaching runningTasks to Celery workers."""
  serialized = resource_projector.MakeSerializable(workload)
  if workload.type == celery_worker_type:
    serialized['runningTasks'] = tasks_by_hostname.get(workload.name, [])
  return serialized


def _ToRunningTaskInstance(task_instance):
  """Returns the fields of a running task instance shown to the user."""
  return {
      'dagId': task_instance.dagId,
      'dagRunId': task_instance.dagRunId,
      'taskId': task_instance.taskId,
      'mapIndex': _GetMapIndex(task_instance),
      'tryNumber': (
          0 if task_instance.tryNumber is None else task_instance.tryNumber
      ),
      'startDate': task_instance.startDate,
  }


def _GetMapIndex(task_instance):
  """Returns the map index of a task instance, or -1 if it is not mapped."""
  if task_instance.isDynamicallyMapped:
    return 0 if task_instance.mapIndex is None else task_instance.mapIndex
  return -1


def _ListRunningTaskInstances(env_ref, release_track):
  """Lists the running task instances of all DAGs in the environment.

  Args:
    env_ref: Resource, the reference to the Composer environment.
    release_track: base.ReleaseTrack, the release track of the command.

  Returns:
    list of TaskInstance messages.
  """
  api_version = api_util.GetApiVersion(release_track=release_track)

  running_dag_runs = dags_util.ListDagRuns(
      _GetAllDagsRef(env_ref, api_version),
      list_filter=_RUNNING_FILTER,
      runs_count_per_dag=1,
      release_track=release_track,
  )
  dag_names = dict.fromkeys(
      _GetDagName(dag_run, api_version)
      for dag_run in sorted(running_dag_runs, key=lambda r: r.dagId or '')
  )

  task_instances = []
  for dag_name in dag_names:
    task_instances.extend(
        dags_util.ListTaskInstances(
            _GetAllDagRunsRef(dag_name, api_version),
            list_filter=_RUNNING_FILTER,
            release_track=release_track,
        )
    )
  return task_instances


def _GetCeleryWorkerType(release_track):
  """Returns the CELERY_WORKER workload type enum for the given track."""
  return api_util.GetMessagesModule(
      release_track=release_track
  ).ComposerWorkload.TypeValueValuesEnum.CELERY_WORKER


def _GetAllDagsRef(env_ref, api_version):
  """Returns a wildcard DAG resource reference matching all DAGs in env_ref."""
  return resources.REGISTRY.ParseRelativeName(
      env_ref.RelativeName() + '/dags/-',
      collection='composer.projects.locations.environments.dags',
      api_version=api_version,
  )


def _GetAllDagRunsRef(dag_name, api_version):
  """Returns a wildcard DAG run resource reference matching all runs of a DAG."""
  return resources.REGISTRY.ParseRelativeName(
      dag_name + '/dagRuns/-',
      collection='composer.projects.locations.environments.dags.dagRuns',
      api_version=api_version,
  )


def _GetDagName(dag_run, api_version):
  """Returns the resource name of the DAG that the given DAG run belongs to."""
  dag_name, _, _ = dag_run.name.partition('/dagRuns/')
  return resources.REGISTRY.ParseRelativeName(
      dag_name,
      collection='composer.projects.locations.environments.dags',
      api_version=api_version,
  ).RelativeName()
