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
"""Utilities for IAM endpoints."""

from __future__ import annotations

import ipaddress
import re
import urllib.parse

from googlecloudsdk.core import exceptions as core_exceptions
from googlecloudsdk.core import properties

IAM_ENDPOINT_GDU = 'https://iamcredentials.googleapis.com/'
IAM_ENDPOINT_MTLS_GDU = 'https://iamcredentials.mtls.googleapis.com/'
_IAM_ENDPOINT_PATH_MARKER = 'v1/projects/-/serviceAccounts/'
_UNIVERSE_DOMAIN_RE = re.compile(r'[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*')
_DNS_LABEL = r'[a-z0-9](?:[a-z0-9-]*[a-z0-9])?'
_IAM_HOST_RE = re.compile(
    rf'^(?:{_DNS_LABEL}[.-])?iamcredentials'
    rf'(?:-{_DNS_LABEL}\.p|\.p|\.{_DNS_LABEL}\.rep(?:\.mtls)?|\.mtls)?'
    rf'\.({_DNS_LABEL}(?:\.{_DNS_LABEL})+)$'
)
_DISALLOWED_ENDPOINT_CHARS = frozenset('?#{}')


def _ExtractUniverseFromIamHost(hostname: str) -> str | None:
  """Extracts the universe domain from a Google IAM Credentials hostname."""
  normalized = hostname.lower()
  default_universe = properties.VALUES.core.universe_domain.default.lower()
  match = _IAM_HOST_RE.fullmatch(normalized)
  if match:
    universe = match.group(1)
    if universe.endswith('.' + default_universe):
      return default_universe
    return universe
  if normalized == default_universe or normalized.endswith(
      '.' + default_universe
  ):
    return default_universe
  return None


def GetExplicitIamEndpointOverrideForUniverse(
    cred_universe: str,
) -> str | None:
  """Returns explicit api_endpoint_overrides/iamcredentials if compatible.

  Allows regional and custom proxy overrides, but fails closed when the override
  hostname encodes a Google universe domain that differs from cred_universe.

  Args:
    cred_universe: The credential's universe domain.

  Returns:
    The explicit IAM endpoint override URL, or None if unset.

  Raises:
    core_exceptions.Error: If the override targets a different universe domain.
  """
  override_prop = properties.VALUES.api_endpoint_overrides.iamcredentials
  if not override_prop.IsExplicitlySet():
    return None
  override_url = override_prop.Get() or None
  if not override_url:
    return None
  try:
    hostname = (urllib.parse.urlsplit(override_url).hostname or '').rstrip('.')
  except ValueError:
    return override_url
  if not hostname:
    return override_url

  url_universe = _ExtractUniverseFromIamHost(hostname)
  cred_universe_lower = cred_universe.lower()
  if (
      url_universe is not None
      and url_universe != cred_universe_lower
      and not url_universe.endswith('.' + cred_universe_lower)
  ):
    raise core_exceptions.Error(
        'The [api_endpoint_overrides/iamcredentials] override host [{0}]'
        ' targets universe domain [{1}], which does not match the credential'
        ' universe domain [{2}].'.format(hostname, url_universe, cred_universe)
    )
  return override_url


def GetIamEndpointOverride(
    existing_override: str | None = None,
) -> str | None:
  """Returns the IAM endpoint override for google-auth, or None.

  (1) If the [api_endpoint_overrides/iamcredentials] property is explicitly
  set, return the property value (taking precedence over existing_override).
  (2) Otherwise if existing_override is set, preserve existing_override.
  (3) Otherwise if [core/universe_domain] value is not default, return
  "https://iamcredentials.{universe_domain_value}/".
  (4) Otherwise return None so google-auth preserves automatic mTLS selection
  via iam._IAM_DOMAIN.

  Args:
    existing_override: Optional IAM endpoint override already configured on a
      credential object.

  Returns:
    str | None: The IAM endpoint override URL, or None for default GDU.
  """
  if properties.VALUES.api_endpoint_overrides.iamcredentials.IsExplicitlySet():
    return properties.VALUES.api_endpoint_overrides.iamcredentials.Get() or None

  if existing_override:
    return existing_override

  universe_domain_property = properties.VALUES.core.universe_domain
  universe_domain = universe_domain_property.Get()
  if universe_domain != universe_domain_property.default:
    if not isinstance(
        universe_domain, str
    ) or not _UNIVERSE_DOMAIN_RE.fullmatch(universe_domain):
      raise core_exceptions.Error(
          'Invalid [core/universe_domain] value: [{}].'.format(universe_domain)
      )
    return IAM_ENDPOINT_GDU.replace(
        universe_domain_property.default, universe_domain
    )
  return None


def GetEffectiveIamEndpoint() -> str:
  """Returns the effective IAM endpoint.

  (1) If the [api_endpoint_overrides/iamcredentials] property is explicitly set,
  return the property value.
  (2) Otherwise if [core/universe_domain] value is not default, return
  "https://iamcredentials.{universe_domain_value}/".
  (3) Otherwise return "https://iamcredentials.googleapis.com/"

  Returns:
    str: The effective IAM endpoint.
  """
  return GetIamEndpointOverride() or IAM_ENDPOINT_GDU


def _IsLoopbackHost(hostname: str) -> bool:
  """Returns True if hostname is localhost or a loopback IP address."""
  if hostname.lower() == 'localhost':
    return True
  try:
    return ipaddress.ip_address(hostname).is_loopback
  except ValueError:
    return False


def _ValidateIamEndpoint(effective_iam_endpoint: str) -> str:
  """Validates an IAM endpoint base URL before substituting into templates.

  Args:
    effective_iam_endpoint: Candidate IAM endpoint base URL.

  Returns:
    The validated IAM endpoint base URL.

  Raises:
    core_exceptions.Error: If the URL is empty, malformed, contains disallowed
      characters or userinfo, or uses a non-HTTPS scheme for a non-loopback
      host.
  """
  if (
      not isinstance(effective_iam_endpoint, str)
      or not effective_iam_endpoint
      or any(
          ord(ch) < 0x20
          or ord(ch) == 0x7F
          or ch.isspace()
          or ch in _DISALLOWED_ENDPOINT_CHARS
          for ch in effective_iam_endpoint
      )
  ):
    raise core_exceptions.Error(
        'Invalid IAM endpoint override: must be a non-empty URL without'
        ' whitespace, control characters, query strings, fragments, or format'
        ' braces.'
    )

  try:
    parsed = urllib.parse.urlsplit(effective_iam_endpoint)
    hostname = parsed.hostname
    _ = parsed.port
  except ValueError as err:
    raise core_exceptions.Error(
        'Invalid IAM endpoint override: malformed URL or port.'
    ) from err

  scheme = parsed.scheme.lower()
  if (
      not hostname
      or not effective_iam_endpoint[len(parsed.scheme) :].startswith('://')
      or parsed.username is not None
      or parsed.password is not None
      or '@' in parsed.netloc
      or (
          scheme != 'https'
          and not (scheme == 'http' and _IsLoopbackHost(hostname))
      )
  ):
    raise core_exceptions.Error(
        'Invalid IAM endpoint override: must be an https URL (or http for'
        ' localhost/loopback) with a valid host and no userinfo.'
    )

  return effective_iam_endpoint


def _ReplaceIamEndpoint(
    endpoint: str,
    effective_iam_endpoint: str,
    preserve_mtls: bool,
    use_mtls: bool | None = None,
) -> str:
  """Replaces the base URL of a google.auth.iam endpoint template.

  Args:
    endpoint: Existing endpoint template string from google.auth.iam.
    effective_iam_endpoint: Target base URL (e.g.
      'https://iamcredentials.custom-universe.com/').
    preserve_mtls: Whether to preserve the '.mtls.' subdomain when mTLS is
      enabled and the target starts with 'https://iamcredentials.'.
    use_mtls: Optional authoritative mTLS state from google.auth.iam._IAM_DOMAIN
      so prior overrides do not corrupt mTLS detection. If None, inferred from
      endpoint.

  Returns:
    The updated endpoint template string.
  """
  validated_target = _ValidateIamEndpoint(effective_iam_endpoint)
  normalized_target = (
      validated_target
      if validated_target.endswith('/')
      else f'{validated_target}/'
  )
  base, marker, rest = endpoint.rpartition(_IAM_ENDPOINT_PATH_MARKER)
  if marker:
    has_mtls = (
        use_mtls
        if use_mtls is not None
        else '.mtls.' in (urllib.parse.urlsplit(base).hostname or '')
    )
  elif endpoint.startswith(IAM_ENDPOINT_MTLS_GDU):
    has_mtls = use_mtls if use_mtls is not None else True
    base_to_replace = IAM_ENDPOINT_MTLS_GDU
  elif endpoint.startswith(IAM_ENDPOINT_GDU):
    has_mtls = use_mtls if use_mtls is not None else False
    base_to_replace = IAM_ENDPOINT_GDU
  else:
    return endpoint

  if (
      preserve_mtls
      and has_mtls
      and normalized_target.startswith('https://iamcredentials.')
      and not normalized_target.startswith('https://iamcredentials.mtls.')
  ):
    normalized_target = normalized_target.replace(
        'https://iamcredentials.', 'https://iamcredentials.mtls.', 1
    )

  if marker:
    return f'{normalized_target}{marker}{rest}'
  return endpoint.replace(base_to_replace, normalized_target, 1)


def _GetProcessMtlsState(google_auth_iam) -> bool | None:
  """Returns process mTLS state from google.auth.iam._IAM_DOMAIN if present."""
  iam_domain = getattr(google_auth_iam, '_IAM_DOMAIN', '')
  if not iam_domain:
    return None
  return '.mtls.' in iam_domain


def _ResolveIamEndpointOverride(
    effective_iam_endpoint: str | None = None,
) -> tuple[str, bool]:
  """Returns (effective_iam_endpoint, preserve_mtls) for endpoint overrides."""
  explicit_override = (
      properties.VALUES.api_endpoint_overrides.iamcredentials.Get()
      if properties.VALUES.api_endpoint_overrides.iamcredentials.IsExplicitlySet()
      else None
  )
  if effective_iam_endpoint is None:
    effective_iam_endpoint = GetEffectiveIamEndpoint()
  return effective_iam_endpoint, not bool(explicit_override)


def OverrideIamIdTokenEndpoint(
    effective_iam_endpoint: str | None = None,
) -> None:
  """Overrides the IAM generateIdToken endpoint on google.auth.iam if needed.

  Args:
    effective_iam_endpoint: Optional precomputed effective IAM endpoint URL. If
      not provided, GetEffectiveIamEndpoint() is used.
  """
  # pylint: disable=g-import-not-at-top
  from google.auth import iam as google_auth_iam
  # pylint: enable=g-import-not-at-top

  effective_iam_endpoint, preserve_mtls = _ResolveIamEndpointOverride(
      effective_iam_endpoint
  )
  use_mtls = _GetProcessMtlsState(google_auth_iam)
  google_auth_iam._IAM_IDTOKEN_ENDPOINT = _ReplaceIamEndpoint(  # pylint: disable=protected-access
      google_auth_iam._IAM_IDTOKEN_ENDPOINT,  # pylint: disable=protected-access
      effective_iam_endpoint,
      preserve_mtls=preserve_mtls,
      use_mtls=use_mtls,
  )
