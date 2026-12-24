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
"""API client interactions for IAM, Resource Manager, and Secret Manager."""

from apitools.base.py import exceptions as apitools_exceptions
from apitools.base.py import list_pager
from google.auth import exceptions as google_auth_exceptions
from googlecloudsdk.api_lib.cloudresourcemanager import projects_api
from googlecloudsdk.api_lib.iam import util as iam_api_util
from googlecloudsdk.api_lib.secrets import api as secrets_api
from googlecloudsdk.api_lib.util import apis
from googlecloudsdk.command_lib.iam import iam_util
from googlecloudsdk.core import exceptions
from googlecloudsdk.core import log
import six

EPHEMERAL_SECRET_TTL = '3600s'
_SECRET_PAYLOAD_REDACT_REASON = 'The request body contains a database password.'


class SecretVerificationError(exceptions.Error):
  """Raised when a Secret Manager secret version cannot be verified."""


def FindServiceAccountEmail(
    project, sa_name, iam_client=None, iam_messages=None
):
  """Finds a service account email matching `sa_name@*` in `project`."""
  if iam_client is None or iam_messages is None:
    iam_client, iam_messages = iam_api_util.GetClientAndMessages()
  prefix = '{}@'.format(sa_name)
  request = iam_messages.IamProjectsServiceAccountsListRequest(
      name=iam_util.ProjectToProjectResourceName(project)
  )
  for account in list_pager.YieldFromList(
      iam_client.projects_serviceAccounts,
      request,
      field='accounts',
      batch_size_attribute='pageSize',
  ):
    if account.email and account.email.startswith(prefix):
      return account.email
  return None


def CreateServiceAccount(
    project, sa_name, display_name, iam_client=None, iam_messages=None
):
  """Creates a service account in `project` and returns its resolved email."""
  if iam_client is None or iam_messages is None:
    iam_client, iam_messages = iam_api_util.GetClientAndMessages()
  created = iam_client.projects_serviceAccounts.Create(
      iam_messages.IamProjectsServiceAccountsCreateRequest(
          name=iam_util.ProjectToProjectResourceName(project),
          createServiceAccountRequest=(
              iam_messages.CreateServiceAccountRequest(
                  accountId=sa_name,
                  serviceAccount=iam_messages.ServiceAccount(
                      displayName=display_name
                  ),
              )
          ),
      )
  )
  return created.email or FindServiceAccountEmail(
      project, sa_name, iam_client=iam_client, iam_messages=iam_messages
  )


def GrantProjectRoles(project_ref, sa_email, roles):
  """Grants project-level IAM `roles` to `sa_email`."""
  member = 'serviceAccount:{}'.format(sa_email)
  for role in roles:
    log.status.Print('Granting {} to {}...'.format(role, sa_email))
    try:
      projects_api.AddIamPolicyBinding(project_ref, member, role)
    except apitools_exceptions.HttpError as err:
      log.warning(
          'Failed to grant %s to %s (%s). This may be expected if you do not'
          ' have IAM permissions on the project.',
          role,
          sa_email,
          err,
      )


def GrantServiceAccountUserRole(
    sa_email, member, iam_client=None, iam_messages=None
):
  """Grants `roles/iam.serviceAccountUser` on `sa_email` to `member`."""
  if iam_client is None or iam_messages is None:
    iam_client, iam_messages = iam_api_util.GetClientAndMessages()
  try:
    sa_resource = iam_util.EmailToAccountResourceName(sa_email)
    sa_policy = iam_client.projects_serviceAccounts.GetIamPolicy(
        iam_messages.IamProjectsServiceAccountsGetIamPolicyRequest(
            resource=sa_resource,
            options_requestedPolicyVersion=(
                iam_util.MAX_LIBRARY_IAM_SUPPORTED_VERSION
            ),
        )
    )
    sa_policy.version = iam_util.MAX_LIBRARY_IAM_SUPPORTED_VERSION
    iam_util.AddBindingToIamPolicy(
        iam_messages.Binding,
        sa_policy,
        member,
        'roles/iam.serviceAccountUser',
    )
    iam_client.projects_serviceAccounts.SetIamPolicy(
        iam_messages.IamProjectsServiceAccountsSetIamPolicyRequest(
            resource=sa_resource,
            setIamPolicyRequest=iam_messages.SetIamPolicyRequest(
                policy=sa_policy
            ),
        )
    )
  except apitools_exceptions.HttpError as err:
    log.warning(
        'Failed to grant serviceAccountUser on %s (%s). You may need to'
        ' manually grant this to use the service account.',
        sa_email,
        err,
    )


def VerifyExistingSecretVersion(version_ref, versions_client=None):
  """Verifies that a Secret Manager secret version exists and is ENABLED.

  If the caller lacks permission to inspect secret version metadata (HTTP 403),
  logs a warning and returns `version_ref.Name()` so least-privilege callers can
  still launch Compute Engine instances whose service account has access.

  Args:
    version_ref: resources.Resource, Parsed
      `secretmanager.projects.secrets.versions` reference.
    versions_client: secrets_api.Versions or None, Optional client override for
      testing.

  Returns:
    str, The resolved version ID (for example, `'7'`), or `version_ref.Name()`
    when metadata verification returns HTTP 403.

  Raises:
    SecretVerificationError: If the secret version is missing (HTTP 404), is not
      in `ENABLED` state, or fails with another HTTP error.
  """
  client = versions_client or secrets_api.Versions()
  log.status.Print(
      'Verifying secret version {}...'.format(version_ref.RelativeName())
  )
  try:
    version = client.Get(version_ref)
  except apitools_exceptions.HttpNotFoundError as err:
    raise SecretVerificationError(
        'Secret version [{}] was not found. Create the secret and add an'
        ' enabled version before running in cloud mode.'.format(
            version_ref.RelativeName()
        )
    ) from err
  except apitools_exceptions.HttpForbiddenError as err:
    log.warning(
        'Unable to verify secret version [%s] (%s). Proceeding; ensure the'
        ' Compute Engine service account has'
        ' roles/secretmanager.secretAccessor on the secret.',
        version_ref.RelativeName(),
        err,
    )
    return version_ref.Name()
  except apitools_exceptions.HttpError as err:
    raise SecretVerificationError(
        'Failed to verify secret version [{}]: {}'.format(
            version_ref.RelativeName(), err
        )
    ) from err

  enabled_state = client.messages.SecretVersion.StateValueValuesEnum.ENABLED
  if version.state != enabled_state:
    raise SecretVerificationError(
        'Secret version [{}] is in state {} (expected ENABLED).'.format(
            version_ref.RelativeName(), version.state
        )
    )

  if version.name:
    return version.name.rsplit('/', 1)[-1]
  return version_ref.Name()


def CreateRedactedSecretsClient():
  """Returns a Secret Manager client that redacts logged request bodies."""
  raw_client = apis.GetClientInstance(
      'secretmanager',
      apis.ResolveVersion('secretmanager'),
      redact_request_body_reason=_SECRET_PAYLOAD_REDACT_REASON,
  )
  return secrets_api.Secrets(client=raw_client)


def _SetEphemeralSecretAccessorPolicy(client, secret_ref, sa_email):
  """Sets an IAM policy granting `secretAccessor` on a newly created secret.

  Called exclusively by `CreateEphemeralSecret` right after `client.Create`,
  where the secret's resource-level IAM policy is empty, avoiding a redundant
  `GetIamPolicy` round-trip and `secretmanager.secrets.getIamPolicy` permission.

  Args:
    client: secrets_api.Secrets, Secret Manager client wrapper.
    secret_ref: resources.Resource, Newly created Secret Manager secret ref.
    sa_email: str, Service account email to grant secret access to.
  """
  policy = client.messages.Policy(
      version=iam_util.MAX_LIBRARY_IAM_SUPPORTED_VERSION,
      bindings=[
          client.messages.Binding(
              role='roles/secretmanager.secretAccessor',
              members=['serviceAccount:{}'.format(sa_email)],
          )
      ],
  )
  try:
    client.SetIamPolicy(secret_ref, policy)
  except apitools_exceptions.HttpError as err:
    log.warning(
        'Failed to grant roles/secretmanager.secretAccessor on temporary'
        ' secret [%s] to %s (%s). Ensure the Compute Engine service account'
        ' can access the secret.',
        secret_ref.RelativeName(),
        sa_email,
        err,
    )


def CreateEphemeralSecret(
    secret_ref,
    region,
    payload_bytes,
    data_crc32c,
    ttl=EPHEMERAL_SECRET_TTL,
    labels=None,
    accessor_sa_email=None,
    secrets_client=None,
):
  """Creates a temporary Secret Manager secret with a TTL and adds version 1.

  Args:
    secret_ref: resources.Resource, Target Secret Manager secret reference.
    region: str, Replica region for user-managed secret replication.
    payload_bytes: bytes, Raw secret payload bytes.
    data_crc32c: int, CRC32C checksum of `payload_bytes`.
    ttl: str, Secret Manager duration string for automatic expiration (for
      example, `'3600s'`).
    labels: dict[str, str] or None, Optional labels to attach to the secret.
    accessor_sa_email: str or None, Optional Compute Engine service account
      email to grant `roles/secretmanager.secretAccessor` on the newly created
      secret.
    secrets_client: secrets_api.Secrets or None, Optional client override for
      reuse or testing.

  Returns:
    str, The created secret version ID (for example, `'1'`).
  """
  client = secrets_client or CreateRedactedSecretsClient()
  log.status.Print(
      'Creating temporary secret {} in {} (TTL {})...'.format(
          secret_ref.Name(), region, ttl
      )
  )
  labels_msg = None
  if labels:
    labels_msg = client.messages.Secret.LabelsValue(
        additionalProperties=[
            client.messages.Secret.LabelsValue.AdditionalProperty(
                key=key, value=value
            )
            for key, value in sorted(six.iteritems(labels))
        ]
    )
  client.Create(
      secret_ref=secret_ref,
      policy='user-managed',
      locations=[region],
      labels=labels_msg,
      tags=None,
      ttl=ttl,
  )
  try:
    version = client.AddVersion(secret_ref, payload_bytes, data_crc32c)
    if accessor_sa_email:
      _SetEphemeralSecretAccessorPolicy(client, secret_ref, accessor_sa_email)
  except BaseException:
    # Clean up the temporary secret if version creation or IAM grant fails or
    # is interrupted.
    DeleteSecret(secret_ref, secrets_client=client)
    raise
  if version and version.name:
    return version.name.rsplit('/', 1)[-1]
  return '1'


def DeleteSecret(secret_ref, secrets_client=None):
  """Deletes a temporary Secret Manager secret, logging on failure.

  Args:
    secret_ref: resources.Resource, Target Secret Manager secret reference.
    secrets_client: secrets_api.Secrets or None, Optional client override for
      testing.
  """
  try:
    client = secrets_client or secrets_api.Secrets()
    client.Delete(secret_ref)
  except apitools_exceptions.HttpNotFoundError:
    return
  except (
      apitools_exceptions.Error,
      exceptions.Error,
      google_auth_exceptions.GoogleAuthError,
      OSError,
  ) as err:
    log.warning(
        'Failed to delete temporary secret [%s] (%s). It will expire'
        ' automatically after its TTL, or you can delete it manually with:'
        ' gcloud secrets delete %s --project=%s',
        secret_ref.RelativeName(),
        err,
        secret_ref.Name(),
        secret_ref.projectsId,
    )
