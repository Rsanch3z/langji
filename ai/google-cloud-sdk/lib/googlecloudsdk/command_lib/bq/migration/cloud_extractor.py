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
"""Cloud execution mode orchestration for BigQuery migration extract commands."""

import time
import uuid

from apitools.base.py import exceptions as apitools_exceptions
from googlecloudsdk.api_lib.bq.migration import cloud_extractor as cloud_extractor_api
from googlecloudsdk.api_lib.bq.migration import cloud_utils as cloud_utils_api
from googlecloudsdk.api_lib.compute import utils as compute_utils
from googlecloudsdk.calliope import exceptions as calliope_exceptions
from googlecloudsdk.command_lib.bq.migration import cloud_utils
from googlecloudsdk.command_lib.bq.migration import extractor_flags
from googlecloudsdk.command_lib.bq.migration import extractor_utils
from googlecloudsdk.core import log
from googlecloudsdk.core import properties
from googlecloudsdk.core.console import console_io

DEFAULT_ZONE = 'us-central1-a'
DEFAULT_SERVICE_ACCOUNT_NAME = 'bqms-cloud-extractor'
DEFAULT_SERVICE_ACCOUNT_DISPLAY_NAME = 'BQMS Cloud Extractor Service Account'
POLL_INTERVAL_SECONDS = 30
FINAL_ARTIFACT_RETRY_COUNT = 30
FINAL_ARTIFACT_RETRY_SLEEP_SECONDS = 10
SECRET_CLEANUP_POLL_ATTEMPTS = 6
SECRET_CLEANUP_POLL_INTERVAL_SECONDS = 5

_SERVICE_ACCOUNT_ROLES = (
    'roles/logging.logWriter',
    'roles/logging.viewer',
    'roles/errorreporting.writer',
    'roles/monitoring.metricWriter',
    'roles/storage.objectAdmin',
    'roles/cloudkms.cryptoKeyDecrypter',
    'roles/compute.admin',
    'roles/editor',
    'roles/secretmanager.secretAccessor',
)

_TERMINAL_INSTANCE_STATES = frozenset({'TERMINATED', 'STOPPED', 'SUSPENDED'})
# Extractor VMs use automaticRestart=False, so once STOPPING they cannot restart
# or re-read an ephemeral password secret.
_SECRET_CLEANUP_INSTANCE_STATES = _TERMINAL_INSTANCE_STATES | frozenset(
    {'STOPPING'}
)


def ResolveZoneAndRegion(zone_arg):
  """Resolves the target Compute Engine zone and its corresponding region.

  Args:
    zone_arg: str or None, The `--zone` flag value.

  Returns:
    tuple[str, str], A `(zone, region)` pair.

  Raises:
    calliope_exceptions.InvalidArgumentException: If the resolved zone is not a
      valid `<region>-<zone>` identifier.
  """
  zone = zone_arg or properties.VALUES.compute.zone.Get() or DEFAULT_ZONE
  zone_short = zone.split('/')[-1]
  if zone_short.count('-') < 2 or not all(zone_short.split('-')):
    raise calliope_exceptions.InvalidArgumentException(
        '--zone',
        "Invalid Compute Engine zone '{}'.".format(zone),
    )
  return zone_short, compute_utils.ZoneNameToRegionName(zone_short)


def CheckForErrors(project, instance_id):
  """Inspects Cloud Logging for ERROR/SEVERE entries from the GCE instance.

  Args:
    project: str, The GCP project ID.
    instance_id: str, The numeric GCE instance ID.
  """
  messages = cloud_extractor_api.FetchInstanceErrorMessages(
      project, instance_id
  )
  if messages:
    log.warning(
        'Potential errors detected during extraction:\n  %s\n'
        'To see the full logs, run:\n'
        '  gcloud logging read \'resource.type="gce_instance" AND'
        ' resource.labels.instance_id="%s"\' --project=%s --limit=200',
        '\n  '.join(messages),
        instance_id,
        project,
    )


def WaitForCompletion(
    project,
    zone,
    instance_name,
    instance_id,
    output_ref,
    sleep_fn=time.sleep,
    ignored_artifacts=None,
    wait_for_vm_stop=False,
):
  """Polls GCS and the Compute Engine instance until extraction completes.

  Args:
    project: str, The GCP project ID.
    zone: str, Compute Engine zone.
    instance_name: str, Compute Engine instance name.
    instance_id: str, Numeric Compute Engine instance ID.
    output_ref: storage_util.ObjectReference, Parsed `--output` reference.
    sleep_fn: callable, Sleep function (`time.sleep`).
    ignored_artifacts: Collection[tuple[str, Any]] or None, Pre-existing
      `(name, generation)` object keys to ignore when detecting new artifacts.
    wait_for_vm_stop: bool, If True, wait for the VM to terminate or be deleted
      before scanning `output_ref` for `.zip` artifacts (used when pre-VM
      artifact snapshotting failed so stale `.zip` files cannot exit early).

  Returns:
    str, The GCS URI of the produced `.zip` artifact.

  Raises:
    cloud_extractor_api.CloudExtractionError: If the instance terminates without
      producing a non-empty `.zip` artifact in GCS.
  """
  log.status.Print(
      'Instance Link:'
      ' https://console.cloud.google.com/compute/instancesDetail/zones/{zone}/instances/{instance}?project={project}'
      .format(zone=zone, instance=instance_name, project=project)
  )
  log.status.Print('Polling for completion (this may take 10-20 minutes)...')

  while True:
    if not wait_for_vm_stop:
      artifact = cloud_extractor_api.FindOutputZipArtifact(
          output_ref, ignored_artifacts=ignored_artifacts
      )
      if artifact:
        artifact_uri, size_bytes = artifact
        log.status.Print('Extraction complete.')
        log.status.Print(
            'Artifact Path: {} ({} bytes)'.format(artifact_uri, size_bytes)
        )
        CheckForErrors(project, instance_id)
        return artifact_uri

    status = cloud_extractor_api.GetInstanceStatus(project, zone, instance_name)
    if status is None:
      log.status.Print('Instance has been deleted.')
      break

    if status in _TERMINAL_INSTANCE_STATES:
      log.status.Print('Instance is in state {}.'.format(status))
      break

    sleep_fn(POLL_INTERVAL_SECONDS)

  log.status.Print('Waiting for artifact to appear in GCS (up to 5 minutes)...')
  for _ in range(FINAL_ARTIFACT_RETRY_COUNT):
    artifact = cloud_extractor_api.FindOutputZipArtifact(
        output_ref, ignored_artifacts=ignored_artifacts
    )
    if artifact:
      artifact_uri, size_bytes = artifact
      log.status.Print('Extraction complete.')
      log.status.Print(
          'Artifact Path: {} ({} bytes)'.format(artifact_uri, size_bytes)
      )
      CheckForErrors(project, instance_id)
      return artifact_uri
    sleep_fn(FINAL_ARTIFACT_RETRY_SLEEP_SECONDS)

  CheckForErrors(project, instance_id)
  raise cloud_extractor_api.CloudExtractionError(
      'Extraction finished, but no non-empty artifact was found in {}.'
      ' The artifact may still appear in Cloud Storage after a few minutes'
      ' due to eventual consistency.'.format(output_ref.ToUrl())
  )


def _WaitForSecretCleanupState(project, zone, instance_name):
  """Polls briefly until the VM is stopping, terminated, or deleted."""
  for attempt in range(SECRET_CLEANUP_POLL_ATTEMPTS):
    status = cloud_extractor_api.GetInstanceStatus(project, zone, instance_name)
    if status is None or status in _SECRET_CLEANUP_INSTANCE_STATES:
      return True
    if attempt + 1 < SECRET_CLEANUP_POLL_ATTEMPTS:
      time.sleep(SECRET_CLEANUP_POLL_INTERVAL_SECONDS)
  return False


def _PromptForPassword(prompt_arg_name):
  """Prompts interactively for a non-empty single-line database password."""
  try:
    prompted_password = console_io.PromptPassword('Enter database password: ')
  except EOFError:
    prompted_password = None
  if prompted_password is None:
    raise calliope_exceptions.InvalidArgumentException(
        prompt_arg_name,
        'Cannot prompt for password when interactive prompting is disabled.'
        ' Use --password-secret-version instead.',
    )
  if not prompted_password:
    raise calliope_exceptions.InvalidArgumentException(
        prompt_arg_name,
        'Database password cannot be empty. Omit --prompt-for-password and'
        ' --password if the database does not require a password.',
    )
  if '\n' in prompted_password or '\r' in prompted_password:
    raise calliope_exceptions.InvalidArgumentException(
        prompt_arg_name,
        'Database password cannot contain newline characters.',
    )
  return prompted_password


def Run(args, extract_type=extractor_flags.ExtractType.METADATA):
  """Executes the migration extractor in Cloud mode on Compute Engine.

  Args:
    args: argparse.Namespace, Parsed CLI arguments.
    extract_type: extractor_flags.ExtractType, The extraction subcommand type.

  Returns:
    str, The GCS URI of the produced `.zip` artifact.

  Raises:
    calliope_exceptions.InvalidArgumentException: If `--connector`, `--zone`,
      `--output`, `--password-secret-version`, `--prompt-for-password`, or
      `EXTRACTOR_ARGS` is invalid.
    resources.Error: If `--gce-instance`, `--network`, `--subnet`, or the
      Compute Engine disk type cannot be parsed.
    extractor_utils.BucketVerificationError: If the output GCS bucket fails
      ownership or public-access checks.
    cloud_utils_api.SecretVerificationError: If `--password-secret-version`
      does not exist or is not in `ENABLED` state.
    cloud_utils.ServiceAccountSetupError: If the dedicated service account
      cannot be found or created.
    cloud_extractor_api.CloudExtractionError: If VM creation or extraction
      fails.
  """
  extractor_utils.ValidateConnector(args.connector, extract_type=extract_type)
  project = properties.VALUES.core.project.Get(required=True)
  zone, region = ResolveZoneAndRegion(args.zone)

  password_version_ref = (
      cloud_utils.ParsePasswordSecretVersion(args.password_secret_version)
      if args.password_secret_version is not None
      else None
  )

  non_secret_args, prompt_from_dumper_args = (
      extractor_utils.ParseCloudDumperArgs(args.dumper_args)
  )
  if password_version_ref is not None and prompt_from_dumper_args:
    raise calliope_exceptions.InvalidArgumentException(
        'EXTRACTOR_ARGS',
        'Cannot combine --password after -- with --password-secret-version.',
    )

  needs_prompt = bool(args.prompt_for_password) or prompt_from_dumper_args
  prompt_arg_name = (
      '--prompt-for-password' if args.prompt_for_password else 'EXTRACTOR_ARGS'
  )
  # Check disable_prompts explicitly in case CanPrompt is stubbed in tests.
  if needs_prompt and (
      properties.VALUES.core.disable_prompts.GetBool()
      or not console_io.CanPrompt()
  ):
    raise calliope_exceptions.InvalidArgumentException(
        prompt_arg_name,
        'Cannot prompt for password in a non-interactive environment (or when'
        ' --quiet is set). Use --password-secret-version instead.',
    )

  # Validate Compute Engine resource names upfront before bucket checks,
  # prompting, or ephemeral secret creation.
  cloud_extractor_api.ParseInstanceResources(
      project=project,
      zone=zone,
      region=region,
      instance_name=args.gce_instance,
      network=args.network,
      subnet=args.subnet,
  )

  output_ref = extractor_utils.VerifyOutputBucket(
      args.output, expected_owner=args.expected_owner
  )

  password_secret_id = None
  password_secret_version = None
  password_secret_project = None
  if password_version_ref is not None:
    password_secret_version = cloud_utils_api.VerifyExistingSecretVersion(
        password_version_ref
    )
    password_secret_id = password_version_ref.secretsId
    if password_version_ref.projectsId != project:
      password_secret_project = password_version_ref.projectsId

  prompted_password = (
      _PromptForPassword(prompt_arg_name) if needs_prompt else None
  )

  sa_email = cloud_utils.SetupServiceAccount(
      project=project,
      default_sa_name=DEFAULT_SERVICE_ACCOUNT_NAME,
      default_sa_display_name=DEFAULT_SERVICE_ACCOUNT_DISPLAY_NAME,
      roles=_SERVICE_ACCOUNT_ROLES,
      service_account=args.gce_service_account,
      service_account_user=args.service_account_user,
  )

  now_ts = int(time.time())
  run_id = 'run-{}'.format(now_ts)

  ephemeral_secret_ref = None
  ephemeral_secrets_client = None
  if prompted_password is not None:
    ephemeral_secrets_client = cloud_utils_api.CreateRedactedSecretsClient()
    ephemeral_secret_id = 'bqms-extractor-pw-{}-{}'.format(
        run_id, uuid.uuid4().hex[:8]
    )
    ephemeral_secret_ref, password_secret_version = (
        cloud_utils.CreateEphemeralPasswordSecret(
            project=project,
            region=region,
            password=prompted_password,
            secret_id=ephemeral_secret_id,
            labels={cloud_extractor_api.LABEL_KEY: run_id},
            accessor_sa_email=sa_email or None,
            secrets_client=ephemeral_secrets_client,
        )
    )
    password_secret_id = ephemeral_secret_ref.Name()

  should_delete_secret = True
  try:
    # Snapshot pre-existing .zip artifacts for ephemeral-secret runs so a reused
    # --output prefix cannot cause WaitForCompletion to exit on a stale object
    # before the VM runs. Non-ephemeral runs keep the pre-existing
    # WaitForCompletion behavior relied on by E2E scenario tests that pre-upload
    # artifact.zip with a no-op startup script.
    existing_artifacts = None
    wait_for_vm_stop = False
    if ephemeral_secret_ref is not None:
      existing_artifacts = cloud_extractor_api.ListOutputZipArtifacts(
          output_ref
      )
      if existing_artifacts is None:
        log.warning(
            'Could not list existing .zip artifacts under %s before launching'
            ' the instance; waiting for the instance to finish before checking'
            ' for output artifacts.',
            args.output,
        )
        wait_for_vm_stop = True
    instance_name = args.gce_instance or 'cloud-extractor-{}'.format(now_ts)
    # Once VM creation starts, only delete the ephemeral secret if VM creation
    # fails before launch or extraction reaches a terminal VM state. Preserve it
    # up to its TTL on KeyboardInterrupt, transient client errors, or while the
    # VM is still running (for example, if a concurrent run writes a .zip to the
    # same prefix while this VM is booting).
    should_delete_secret = False
    try:
      instance_id = cloud_extractor_api.CreateExtractorInstance(
          project=project,
          zone=zone,
          region=region,
          instance_name=instance_name,
          connector=args.connector,
          output_uri=args.output,
          sa_email=sa_email,
          run_id=run_id,
          dwh_user_arguments=non_secret_args,
          password_secret_id=password_secret_id,
          password_secret_version=password_secret_version,
          password_secret_project=password_secret_project,
          startup_script_url=args.gce_startup_script_url,
          network=args.network,
          subnet=args.subnet,
          no_address=bool(args.no_address),
      )
    except (
        apitools_exceptions.HttpError,
        cloud_extractor_api.CloudExtractionError,
        ValueError,
    ):
      should_delete_secret = True
      raise

    try:
      result = WaitForCompletion(
          project=project,
          zone=zone,
          instance_name=instance_name,
          instance_id=instance_id,
          output_ref=output_ref,
          ignored_artifacts=existing_artifacts,
          wait_for_vm_stop=wait_for_vm_stop,
      )
      if ephemeral_secret_ref is not None:
        should_delete_secret = _WaitForSecretCleanupState(
            project, zone, instance_name
        )
        if not should_delete_secret:
          log.warning(
              'Compute Engine instance [%s] did not reach a stopped state;'
              ' leaving temporary secret [%s] active until its TTL expires so'
              ' the instance can finish reading it.',
              instance_name,
              ephemeral_secret_ref.RelativeName(),
          )
      return result
    except cloud_extractor_api.CloudExtractionError:
      should_delete_secret = True
      raise
  finally:
    if ephemeral_secret_ref is not None and should_delete_secret:
      cloud_utils_api.DeleteSecret(
          ephemeral_secret_ref,
          secrets_client=ephemeral_secrets_client,
      )
