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

"""Best-effort warnings for over-privileged cluster service accounts."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
import re
from typing import Any

from apitools.base.py import exceptions as apitools_exceptions
from googlecloudsdk.api_lib.util import apis
from googlecloudsdk.core import log

# Roles that grant far more access than cluster VMs need.
_OVER_SCOPED_ROLES = frozenset([
    "roles/editor",
    "roles/owner",
    "roles/admin",
    "roles/writer",
    "roles/viewer",
    "roles/reader",
    "roles/iam.securityAdmin",
    "roles/iam.serviceAccountKeyAdmin",
    "roles/iam.serviceAccountUser",
    "roles/iam.serviceAccountTokenCreator",
])
# roles/*.admin, roles/*.editor, roles/*.owner and their camelCase forms, such
# as roles/compute.instanceAdmin or roles/bigquery.dataEditor.
# (\.v\d+)? also matches versioned names such as roles/compute.instanceAdmin.v1.
_OVER_SCOPED_ROLE_PATTERN = re.compile(
    r"^roles/[^/]+\.(admin|editor|owner|[A-Za-z0-9]*(Admin|Editor|Owner))"
    r"(\.v\d+)?$"
)
# Roles cluster VMs need. None of them match the over-scoped roles above.
_RECOMMENDED_ROLES = (
    "roles/logging.logWriter",
    "roles/monitoring.metricWriter",
    "roles/storage.objectUser",
)
_DEFAULT_COMPUTE_SA_PATTERN = re.compile(
    r"^\d+-compute@developer\.gserviceaccount\.com$"
)
_LOGIN_NODES = "login nodes"
_NEW = object()  # Marks a component that the existing cluster lacks.
_IAM_POLICY_VERSION = 3
_CRM_TIMEOUT_SEC = 10  # Best effort: never delay the command for long.


def IsOverScopedRole(role: str) -> bool:
  """Returns whether a predefined role grants excessive access."""
  return role in _OVER_SCOPED_ROLES or bool(
      _OVER_SCOPED_ROLE_PATTERN.match(role)
  )


def _ServiceAccountEmail(holder: Any) -> str | None:
  """Returns the lowercased service account email set on a message, if any."""
  service_account = getattr(holder, "serviceAccount", None)
  email = getattr(service_account, "email", None)
  return email.lower() if email else None


def _Slurm(cluster: Any) -> Any:
  return getattr(getattr(cluster, "orchestrator", None), "slurm", None)


def _ManagedInstanceGroups(cluster: Any) -> dict[str, Any]:
  compute_engine = getattr(
      getattr(cluster, "orchestrator", None), "computeEngine", None
  )
  migs = getattr(compute_engine, "managedInstanceGroups", None)
  return {
      prop.key: prop.value
      for prop in getattr(migs, "additionalProperties", None) or ()
  }


def CollectServiceAccountUsages(cluster: Any) -> dict[str, str | None]:
  """Maps each cluster component to its SA email, or None if unset."""
  usages = {}
  slurm = _Slurm(cluster)
  if slurm:
    if slurm.loginNodes:
      usages[_LOGIN_NODES] = _ServiceAccountEmail(slurm.loginNodes)
    for node_set in slurm.nodeSets or ():
      usages[f'node set "{node_set.id}"'] = _ServiceAccountEmail(node_set)
  for mig_id, mig in _ManagedInstanceGroups(cluster).items():
    usages[f'managed instance group "{mig_id}"'] = _ServiceAccountEmail(mig)
  return usages


def CollectChangedServiceAccountUsages(
    existing_usages: Mapping[str, str | None], cluster_patch: Any
) -> dict[str, str | None]:
  """Returns the patch's SA usages that are new or differ from existing ones."""
  # Compares with the usages collected before the update instead of reading the
  # update mask, so no mask format (*, parent paths, ...) skips the check.
  return {
      component: email
      for component, email in CollectServiceAccountUsages(cluster_patch).items()
      if existing_usages.get(component, _NEW) != email
  }


def _CrmClient() -> Any:
  """Returns a fast-failing Resource Manager client that never prompts."""
  client = apis.GetClientInstance(
      "cloudresourcemanager",
      "v1",
      http_timeout_sec=_CRM_TIMEOUT_SEC,
      skip_activation_prompt=True,
      should_retry_if_disabled=False,
  )
  client.num_retries = 0
  return client


def _GetProjectNumber(project: str) -> str:
  """Returns the number of the project."""
  client = _CrmClient()
  request = client.MESSAGES_MODULE.CloudresourcemanagerProjectsGetRequest(
      projectId=project
  )
  return str(client.projects.Get(request).projectNumber)


def _GetIamPolicy(project: str) -> Any:
  """Returns the IAM policy of the project."""
  client = _CrmClient()
  messages = client.MESSAGES_MODULE
  request = messages.CloudresourcemanagerProjectsGetIamPolicyRequest(
      resource=project,
      getIamPolicyRequest=messages.GetIamPolicyRequest(
          options=messages.GetPolicyOptions(
              requestedPolicyVersion=_IAM_POLICY_VERSION
          )
      ),
  )
  return client.projects.GetIamPolicy(request)


def _DefaultComputeServiceAccountEmail(project: str) -> str | None:
  """Returns the project's Compute Engine default SA, or None on failure."""
  project_number = project
  try:
    if not project.isdigit():
      project_number = _GetProjectNumber(project)
  # Best effort: no error in this check may fail the command.
  except Exception as e:  # pylint: disable=broad-except
    log.debug("Could not look up the number of project [%s]: %s", project, e)
    return None
  return f"{project_number}-compute@developer.gserviceaccount.com"


def _Join(items) -> str:
  return ", ".join(sorted(items))


def _WarnDefaultServiceAccount(
    project: str, email: str | None, components: Sequence[str], reason: str
) -> None:
  """Warns that the Compute Engine default SA may be over-privileged."""
  account = f" [{email}]" if email else ""
  log.warning(
      f"{reason} The {_Join(components)} of this cluster will use the Compute"
      f" Engine default service account{account}, which may have the"
      " roles/editor role on project"
      f" [{project}]. Anyone with access to the cluster's VMs can act with"
      " that service account's permissions. Consider using a dedicated"
      " service account with only the roles"
      f" {', '.join(_RECOMMENDED_ROLES)} (set serviceAccount.email)."
  )


def _OverScopedRoles(policy: Any, email: str) -> set[str]:
  """Returns the over-scoped roles that the policy grants to email."""
  member = f"serviceAccount:{email}".lower()
  return {
      binding.role
      for binding in policy.bindings
      # Conditional bindings are usually resource-scoped or time-bound, and the
      # backend skips them too.
      if binding.role
      and not binding.condition
      and member in {m.lower() for m in binding.members}
      and IsOverScopedRole(binding.role)
  }


def WarnOnOverPrivilegedServiceAccounts(
    project: str, usages: Mapping[str, str | None]
) -> None:
  """Best-effort warning for service accounts with over-scoped project roles."""
  # If the IAM policy can't be read, only warns about the default Compute SA.
  if not usages:
    return
  unresolved = []
  components_by_email = {}
  default_email = None
  if any(not email for email in usages.values()):
    default_email = _DefaultComputeServiceAccountEmail(project)
  for component, email in usages.items():
    email = (email or default_email or "").lower()
    if email:
      components_by_email.setdefault(email, []).append(component)
    else:
      unresolved.append(component)
  if unresolved:
    _WarnDefaultServiceAccount(
        project,
        None,
        unresolved,
        "Could not look up the project number to check service accounts.",
    )
  if not components_by_email:
    return

  try:
    policy = _GetIamPolicy(project)
    roles_by_email = {
        email: _OverScopedRoles(policy, email) for email in components_by_email
    }
  except apitools_exceptions.HttpForbiddenError:
    for email, components in sorted(components_by_email.items()):
      if _DEFAULT_COMPUTE_SA_PATTERN.match(email):
        _WarnDefaultServiceAccount(
            project,
            email,
            components,
            f"Could not check the IAM policy of project [{project}].",
        )
    return
  # Best effort: no error in this check may fail the command.
  except Exception as e:  # pylint: disable=broad-except
    log.debug("Could not check the IAM policy of project [%s]: %s", project, e)
    return

  for email, components in sorted(components_by_email.items()):
    roles = roles_by_email[email]
    if roles:
      log.warning(
          f"Service account [{email}] (used by the {_Join(components)} of"
          " this cluster) has over-privileged roles on project"
          f" [{project}]: {_Join(roles)}. Anyone with access to the"
          " cluster's VMs can act with these permissions. Consider using a"
          " dedicated service account with only the roles"
          f" {', '.join(_RECOMMENDED_ROLES)}."
      )
