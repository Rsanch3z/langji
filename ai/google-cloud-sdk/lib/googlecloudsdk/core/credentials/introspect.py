# -*- coding: utf-8 -*- #
# Copyright 2021 Google LLC. All Rights Reserved.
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
"""Provides utilities for token introspection."""


import json
import logging

from google.auth import credentials as google_auth_credentials
from google.auth import exceptions as google_auth_exceptions
from google.auth import external_account
from google.oauth2 import utils as oauth2_utils
from googlecloudsdk.core import config
from googlecloudsdk.core import exceptions
from googlecloudsdk.core import properties
from six.moves import http_client
from six.moves import urllib


_ACCESS_TOKEN_TYPE = 'urn:ietf:params:oauth:token-type:access_token'
_URLENCODED_HEADERS = {'Content-Type': 'application/x-www-form-urlencoded'}
_EXTERNAL_ACCT_TOKEN_INTROSPECT_ENDPOINT = (
    'https://sts.googleapis.com/v1/introspect'
)


class Error(exceptions.Error):
  """A base exception for this module."""


class InactiveCredentialsError(Error):
  """Raised when the provided credentials are invalid or expired."""


class TokenIntrospectionError(Error):
  """Raised when an error is encountered while calling token introspection."""


class IntrospectionClient(oauth2_utils.OAuthClientAuthHandler):
  """Implements the OAuth 2.0 token introspection spec.

  This is based on https://tools.ietf.org/html/rfc7662.
  The implementation supports 3 types of client authentication when calling
  the endpoints: no authentication, basic header authentication and POST body
  authentication.
  """

  def __init__(self, token_introspect_endpoint, client_authentication=None):
    """Initializes an OAuth introspection client instance.

    Args:
      token_introspect_endpoint (str): The token introspection endpoint.
      client_authentication (Optional[oauth2_utils.ClientAuthentication]): The
        optional OAuth client authentication credentials if available.
    """
    super(IntrospectionClient, self).__init__(client_authentication)
    self._token_introspect_endpoint = token_introspect_endpoint

  def introspect(self, request, token, token_type_hint=_ACCESS_TOKEN_TYPE):
    """Returns the meta-information associated with an OAuth token.

    Args:
      request (google.auth.transport.Request): A callable that makes HTTP
        requests.
      token (str): The OAuth token whose meta-information are to be returned.
      token_type_hint (Optional[str]): The optional token type. The default is
        access_token.

    Returns:
      Mapping: The active token meta-information returned by the introspection
        endpoint.

    Raises:
      InactiveCredentialsError: If the credentials are invalid or expired.
      TokenIntrospectionError: If an error is encountered while calling the
        token introspection endpoint.
    """
    headers = _URLENCODED_HEADERS.copy()
    request_body = {
        'token': token,
        'token_type_hint': token_type_hint,
    }
    # Apply OAuth client authentication.
    self.apply_client_authentication_options(headers, request_body)

    _ValidateTokenIntrospectionEndpoint(self._token_introspect_endpoint)

    # Execute request.
    response = request(
        url=self._token_introspect_endpoint,
        method='POST',
        headers=headers,
        body=urllib.parse.urlencode(request_body).encode('utf-8'),
    )

    response_body = (
        response.data.decode('utf-8')
        if hasattr(response.data, 'decode')
        else response.data
    )

    # If non-200 response received, translate to TokenIntrospectionError.
    if response.status != http_client.OK:
      raise TokenIntrospectionError(response_body)

    response_data = json.loads(response_body)

    if response_data.get('active'):
      return response_data
    else:
      raise InactiveCredentialsError(response_body)


def _CanonicalizeDomain(domain):
  """Returns a lowercased domain string without surrounding whitespace/dots."""
  if not isinstance(domain, str):
    return ''
  return domain.strip().rstrip('.').lower()


def _MatchesDomain(host, domain):
  """Returns True if host equals domain or is a subdomain of it."""
  return bool(host and domain) and (
      host == domain or host.endswith('.' + domain)
  )


def _ExtractHost(endpoint):
  """Extracts the canonicalized hostname from a URL or host string."""
  if not isinstance(endpoint, str) or not endpoint.strip():
    return ''
  raw = endpoint.strip()
  if raw.startswith('//'):
    url = 'https:' + raw
  elif '://' in raw:
    url = raw
  else:
    url = 'https://' + raw
  try:
    parsed = urllib.parse.urlsplit(url)
  except ValueError:
    return ''
  return (parsed.hostname or '').strip('[]').rstrip('.').lower()


def EndpointMatchesDomain(endpoint, domain):
  """Returns True if endpoint's host equals domain or is a subdomain of it."""
  return _MatchesDomain(_ExtractHost(endpoint), _CanonicalizeDomain(domain))


def IsNonDefaultUniverseEndpoint(endpoint):
  """Returns True if endpoint has a valid host outside the default universe."""
  if not isinstance(endpoint, str) or '{' in endpoint or '}' in endpoint:
    return False
  host = _ExtractHost(endpoint)
  default_universe = _CanonicalizeDomain(
      properties.VALUES.core.universe_domain.default
  )
  return bool(host) and not _MatchesDomain(host, default_universe)


def _GetExplicitCredentialUniverseDomain(creds):
  """Returns the explicitly configured universe domain from creds, or None."""
  default_universe = _CanonicalizeDomain(
      properties.VALUES.core.universe_domain.default
  )
  cred_universe = getattr(creds, 'universe_domain', None)
  if not isinstance(cred_universe, str) or not cred_universe.strip():
    return None
  if _CanonicalizeDomain(cred_universe) != default_universe:
    return cred_universe.strip()
  # google-auth's Credentials.universe_domain property defaults to the default
  # universe when universe_domain was omitted from the credential config
  # (_universe_domain is None). Distinguish omitted vs explicit default universe
  # so omitted configs fall back to core/universe_domain.
  if isinstance(creds, google_auth_credentials.Credentials):
    explicit = getattr(creds, '_universe_domain', None)  # pylint: disable=protected-access
    if isinstance(explicit, str) and explicit.strip():
      return explicit.strip()
    return None
  return cred_universe.strip()


def _GetDefaultTokenIntrospectionEndpoint(creds=None):
  """Returns the default token introspection endpoint for the credential."""
  universe_domain_property = properties.VALUES.core.universe_domain
  cred_universe = _GetExplicitCredentialUniverseDomain(creds)
  if cred_universe:
    universe_domain = cred_universe
  else:
    universe_domain = universe_domain_property.Get()
  canonical_universe = _CanonicalizeDomain(universe_domain)
  default_universe = _CanonicalizeDomain(universe_domain_property.default)
  if canonical_universe and canonical_universe != default_universe:
    return _EXTERNAL_ACCT_TOKEN_INTROSPECT_ENDPOINT.replace(
        universe_domain_property.default, canonical_universe, 1
    )
  return _EXTERNAL_ACCT_TOKEN_INTROSPECT_ENDPOINT


def _ValidateTokenIntrospectionEndpoint(endpoint, creds=None):
  """Blocks default-universe introspection endpoints outside the default universe.

  Args:
    endpoint (str): The resolved token introspection endpoint URL.
    creds (Optional[google.auth.credentials.Credentials]): Optional credentials
      whose explicit universe domain is also checked.

  Raises:
    TokenIntrospectionError: If either core/universe_domain or the credential's
      explicit universe domain is non-default and the endpoint targets the
      default universe domain.
  """
  universe_domain_property = properties.VALUES.core.universe_domain
  active_universe = _CanonicalizeDomain(universe_domain_property.Get())
  default_universe = _CanonicalizeDomain(universe_domain_property.default)
  cred_universe = _CanonicalizeDomain(
      _GetExplicitCredentialUniverseDomain(creds)
  )
  host = _ExtractHost(endpoint)
  if not _MatchesDomain(host, default_universe):
    return
  if (
      active_universe
      and active_universe != default_universe
      and not _MatchesDomain(host, active_universe)
  ):
    raise TokenIntrospectionError(
        'Cannot use default-universe token introspection endpoint [{}] while '
        'core/universe_domain is set to [{}].'.format(endpoint, active_universe)
    )
  if (
      cred_universe
      and cred_universe != default_universe
      and not _MatchesDomain(host, cred_universe)
  ):
    raise TokenIntrospectionError(
        'Cannot use default-universe token introspection endpoint [{}] for '
        'credential targeting universe domain [{}].'.format(
            endpoint, cred_universe
        )
    )
  token_url = (
      getattr(creds, 'token_url', None)
      or getattr(creds, '_token_url', None)  # pylint: disable=protected-access
  )
  if IsNonDefaultUniverseEndpoint(token_url):
    raise TokenIntrospectionError(
        'Cannot use default-universe token introspection endpoint [{}] for '
        'credential with non-default token endpoint [{}].'.format(
            endpoint, token_url
        )
    )


def GetExternalAccountId(creds):
  """Returns the external account credentials' identifier.

  This requires basic client authentication and only works with external
  account credentials that have not been impersonated. The returned username
  field is used for the account ID.

  Args:
    creds (google.auth.external_account.Credentials): The external account
      credentials whose account ID is to be determined.

  Returns:
    Optional(str): The account ID string if determinable.

  Raises:
    InactiveCredentialsError: If the credentials are invalid or expired.
    TokenIntrospectionError: If an error is encountered while calling the
      token introspection endpoint.
  """
  # pylint: disable=g-import-not-at-top
  from googlecloudsdk.core import requests as core_requests
  # pylint: enable=g-import-not-at-top
  # Use basic client authentication.
  client_authentication = oauth2_utils.ClientAuthentication(
      oauth2_utils.ClientAuthType.basic,
      config.CLOUDSDK_CLIENT_ID,
      config.CLOUDSDK_CLIENT_NOTSOSECRET,
  )

  # Check if the introspection endpoint has been overridden,
  # otherwise use default endpoint for the credential's universe domain.
  # Prioritize property override first then credential config.
  token_introspection_endpoint = _GetDefaultTokenIntrospectionEndpoint(creds)

  endpoint_override = properties.VALUES.auth.token_introspection_endpoint.Get()
  property_override = creds.token_info_url

  if endpoint_override or property_override:
    token_introspection_endpoint = endpoint_override or property_override

  _ValidateTokenIntrospectionEndpoint(token_introspection_endpoint, creds=creds)

  oauth_introspection = IntrospectionClient(
      token_introspect_endpoint=token_introspection_endpoint,
      client_authentication=client_authentication,
  )
  # Create request with mTLS certificate injection for X.509 credentials.
  # If mTLS is required but the certificate and key paths cannot be obtained,
  # fall back to basic auth only.
  # Check for mTLS attributes. This is necessary because not all
  # external_account.Credentials subclasses support mTLS, and there's no public
  # interface to check for this capability.
  cert_path = None
  key_path = None
  if (
      isinstance(creds, external_account.Credentials)
      and hasattr(creds, '_mtls_required')
      and callable(getattr(creds, '_mtls_required'))
      and creds._mtls_required()  # pylint: disable=protected-access
  ):
    try:
      cert_path, key_path = creds._get_mtls_cert_and_key_paths()  # pylint: disable=protected-access
    except (
        AttributeError,
        ValueError,
        google_auth_exceptions.GoogleAuthError,
        IOError,
        OSError,
    ) as e:
      # If mTLS is required but certificate and key paths are unavailable,
      # log the error and fall back to basic auth only.
      logging.debug('Could not get mTLS certificate and key paths: %r', e)
      pass

  # Pass certificates directly during session construction to bypass the
  # context-aware ECP proxy and avoid authentication clashes.
  if cert_path and key_path:
    request = core_requests.GoogleAuthRequest(
        client_certificate=cert_path,
        client_key=key_path
    )
  else:
    request = core_requests.GoogleAuthRequest()

  if not creds.valid:
    creds.refresh(request)
  token_info = oauth_introspection.introspect(request, creds.token)
  # User friendly identifier is stored in username.
  return token_info.get('username')
