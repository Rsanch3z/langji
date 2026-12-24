#!/usr/bin/env python
"""Redaction of credentials from text that the BQ CLI prints or logs.

The rules for what is a credential are defined here once, so that every place
that prints or logs HTTP requests and responses redacts the same values. Use
`redact_text()` for text from any source, `RedactingFilter` for log records, and
`redact_http_debug_output()` for the debug output of httplib2 and http.client.

A flag that takes a credential is defined with `define_secret_flag()`. Use
`redact_flag()` for a flag that is printed with its value, and
`redact_present_flags()` for all flags that are set.
"""

import ast
import http.client
import json
import logging
import re
import sys
import threading
import types
from typing import List, Mapping, Optional, Set, TextIO, overload
import urllib.parse

from absl import flags
import httplib2

REDACTED = '<redacted>'
# Names the flag of the BQ CLI that turns the redaction off, because a body
# that is replaced as a whole can also have content that is not a credential.
_BODY_REDACTED = (
    '<body redacted; set --noredact_credentials_in_logs to print it>'
)

# Header lines, as "name: value". A header whose name contains one of these
# names carries a credential, for example `proxy-authorization`,
# `x-goog-iam-authorization-token` or `set-cookie`.
_CREDENTIAL_HEADER_RE = re.compile(
    r'^([ \t]*[\w-]*(?:authorization|cookie|x-goog-api-key)[\w-]*[ \t]*:[ \t]*)'
    r'[^\r\n]+',
    re.IGNORECASE | re.MULTILINE,
)
# Parameters in a URL query or a form-encoded body.
_CREDENTIAL_PARAMETER_RE = re.compile(
    r'((?:^|[?&])(?:access_token|refresh_token|id_token|client_secret'
    r'|assertion|subject_token|actor_token|token|password|key'
    r'|authorization_?code|version_?info)=)[^&\s]+',
    re.IGNORECASE | re.MULTILINE,
)
# String fields in JSON. A field whose name contains one of the first group of
# names carries a credential, for example `secret_access_key` or
# `clientSecret`. The token names are matched exactly, so that fields such as
# `pageToken` are kept.
_CREDENTIAL_JSON_FIELD_RE = re.compile(
    r'("(?:[\w-]*(?:secret|password|private_?key|access_?key|api_?key'
    r'|sas_?token|plaintext)[\w-]*'
    r'|access_?token|refresh_?token|id_?token|assertion|subject_?token'
    r'|actor_?token)"\s*:\s*")(?:[^"\\]|\\.)*',
    re.IGNORECASE,
)
# JSON objects that hold credentials in fields whose names are not known here.
# The parameters of a transfer config depend on the data source, and the
# credential of a connection depends on the connection type. Every value of
# such an object is replaced. The pattern matches the names as field names only,
# so that text that has them as values, such as a column name, is not parsed.
_CREDENTIAL_JSON_OBJECT_NAMES = frozenset({'params', 'credential'})
_CREDENTIAL_JSON_OBJECT_RE = re.compile(
    r'"(?:%s)"\s*:' % '|'.join(sorted(_CREDENTIAL_JSON_OBJECT_NAMES))
)

_REQUEST_LINE_RE = re.compile(r'[A-Z]+ (\S+) HTTP/1\.[01]\r\n')
# A request target that is an absolute URI starts with a scheme. A URL in the
# query of a path does not make the target absolute.
_ABSOLUTE_URI_RE = re.compile(r'[a-z][a-z0-9+.-]*://', re.IGNORECASE)
_HOST_HEADER_RE = re.compile(r'^host:[ \t]*(\S+)', re.IGNORECASE | re.MULTILINE)
# The header of a request to the Enterprise Certificate Proxy that names the
# host that the request is for. The `Host` header of such a request names the
# proxy.
_ECP_TARGET_HOST_HEADER_RE = re.compile(
    r'^x-goog-ecpproxy-target-host:[ \t]*(\S+)', re.IGNORECASE | re.MULTILINE
)
# Hosts that only serve credential requests, in any universe domain. The service
# name can follow a prefix, as in `us-east1-iamcredentials.googleapis.com`.
_CREDENTIAL_HOST_RE = re.compile(
    r'(?:^|[.-])(?:accounts|iamcredentials|oauth2|reauth|sts)\.', re.IGNORECASE
)
# Paths of OAuth 2.0 token endpoints on other hosts.
_CREDENTIAL_PATH_RE = re.compile(r'/oauth2/|/(?:token|revoke)$')
# The grant type of a token request, as a form-encoded parameter or a JSON
# field. Other text that has the words, such as a query, does not match.
_GRANT_TYPE_RE = re.compile(r'(?:^|&)grant_type=|"grant_type"\s*:')
# httplib2 prints the proxy settings as
# "proxy: (host, port, rdns, user, password, headers)".
_PROXY_ADDRESS_RE = re.compile(r'(proxy: \([^,]*, [^,]*),')
_RESPONSE_HEADER_PREFIX = 'header: '

# This module defines no flags of its own. A flag that `define_secret_flag()`
# defines then belongs to the module that calls it, as with
# `flags.DEFINE_string()`, and help lists the flag under that module.
flags.disclaim_key_flags()


class SecretFlag(flags.Flag[str]):
  """A string flag whose value is a credential.

  The flag is parsed and read like a flag that `flags.DEFINE_string()` defines.
  `redact_flag()` replaces its value. Use `define_secret_flag()` to define one.
  """

  def __init__(
      self,
      name: str,
      default: Optional[str],
      help_string: str,
      short_name: Optional[str] = None,
  ):
    """Initializes the instance.

    Args:
      name: The name of the flag.
      default: The value of the flag when it is not set. This can be None.
      help_string: The help text of the flag.
      short_name: The single-letter alias of the flag, or None for no alias.
    """
    super().__init__(
        flags.ArgumentParser(),
        flags.ArgumentSerializer(),
        name,
        default,
        help_string,
        short_name=short_name,
    )


class _HttpDebugState(threading.local):
  """The state of the HTTP debug output of the current thread.

  Attributes:
    redact_body: Whether the request that is being sent goes to an endpoint that
      receives credentials in the request body.
  """

  redact_body = False


_http_debug_state = _HttpDebugState()


def redact_text(text: str) -> str:
  """Returns text with credential values replaced.

  The following values are replaced, and the rest of the text is kept:

  *   The values of credential headers, where a header is on a line of its own.
  *   The values of credential parameters in URL queries and form-encoded data.
  *   The values of credential string fields in JSON.

  Args:
    text: Text that can include HTTP headers, URLs, form-encoded data or JSON.
  """
  for pattern in (
      _CREDENTIAL_HEADER_RE,
      _CREDENTIAL_PARAMETER_RE,
      _CREDENTIAL_JSON_FIELD_RE,
  ):
    text = pattern.sub(rf'\1{REDACTED}', text)
  return text


def redact_headers(headers: Mapping[str, str]) -> Mapping[str, str]:
  """Returns HTTP headers with credential values replaced.

  Credential headers have their entire value replaced, and other header values
  have any credential parameters redacted with `redact_text()`.

  Args:
    headers: The names and values of the headers of a request or a response.
  """
  return {
      name: (
          REDACTED
          if _CREDENTIAL_HEADER_RE.match(f'{name}:-')
          else (redact_text(value) if isinstance(value, str) else value)
      )
      for name, value in headers.items()
  }


@overload
def define_secret_flag(
    name: str,
    default: str,
    help_string: str,
    flag_values: flags.FlagValues = ...,
    short_name: Optional[str] = ...,
) -> flags.FlagHolder[str]:
  ...


@overload
def define_secret_flag(
    name: str,
    default: None,
    help_string: str,
    flag_values: flags.FlagValues = ...,
    short_name: Optional[str] = ...,
) -> flags.FlagHolder[Optional[str]]:
  ...


def define_secret_flag(
    name, default, help_string, flag_values=flags.FLAGS, short_name=None
):
  """Defines a string flag whose value is a credential.

  Use this instead of `flags.DEFINE_string()` for a flag that takes a
  credential, such as a token or a password, or data that can include one. The
  flag works in the same way, and `redact_flag()` replaces its value.

  Args:
    name: The name of the flag.
    default: The value of the flag when it is not set. This can be None.
    help_string: The help text of the flag.
    flag_values: The flags to add the flag to.
    short_name: The single-letter alias of the flag, or None for no alias.

  Returns:
    The holder of the flag.
  """
  return flags.DEFINE_flag(
      SecretFlag(name, default, help_string, short_name=short_name), flag_values
  )


def redact_flag(flag: flags.Flag) -> str:
  """Returns a flag as it is set on the command line, without a credential.

  The result is that of `flag.serialize()`, such as `--project_id=my-project`.
  The value of a `SecretFlag` is replaced, as in
  `--oauth_access_token=<redacted>`. A flag with an empty value is returned as
  it is.

  Args:
    flag: A flag that has been parsed.
  """
  if not isinstance(flag, SecretFlag) or not flag.value:
    return flag.serialize()
  return f'--{flag.name}={REDACTED}'


def redact_present_flags(flag_values: flags.FlagValues) -> str:
  """Returns the flags that are set, on one line, without credentials.

  Each flag is formatted with `redact_flag()`. The flags are sorted and
  separated by spaces, and a flag that also has a short name is listed once.

  Args:
    flag_values: The flags, after they have been parsed.
  """
  present_flags = set()
  for name in flag_values:
    flag = flag_values[name]
    if flag.present:
      present_flags.add(redact_flag(flag).strip())
  present_flags.discard('')
  return ' '.join(sorted(present_flags))


def _is_credential_endpoint(host: str, target: str) -> bool:
  """Returns whether a request sends credentials in its body.

  Args:
    host: The value of the `Host` header of the request.
    target: The target in the request line: a path with an optional query, or an
      absolute URI when the request goes to an HTTP proxy.
  """
  if _ABSOLUTE_URI_RE.match(target):
    uri = target
  else:
    # A target does not always start with a slash, so one is put after the host.
    uri = f'//{host}/{target.lstrip("/")}'
  try:
    parts = urllib.parse.urlsplit(uri)
    hostname = parts.hostname or ''
  except ValueError:
    return True
  return bool(
      _CREDENTIAL_HOST_RE.search(hostname)
      or _CREDENTIAL_PATH_RE.search(parts.path)
  )


def _redact_json_objects(value: object) -> object:
  """Returns a JSON value with the values of its credential objects replaced.

  Args:
    value: A decoded JSON value.
  """
  if isinstance(value, list):
    return [_redact_json_objects(item) for item in value]
  if not isinstance(value, dict):
    return value
  redacted = {}
  for name, item in value.items():
    if name not in _CREDENTIAL_JSON_OBJECT_NAMES:
      redacted[name] = _redact_json_objects(item)
    elif isinstance(item, dict):
      redacted[name] = dict.fromkeys(item, REDACTED)
    else:
      redacted[name] = REDACTED
  return redacted


def _redact_credential_objects(text: str) -> Optional[str]:
  """Replaces every value of the credential objects in JSON text.

  The credential objects are the JSON objects named `params` or `credential`.
  The names in them are kept. Text that has such an object is encoded as JSON
  again, so its formatting can change.

  Args:
    text: Text that can be JSON, such as the body of a request.

  Returns:
    The text with the values replaced. This is the text itself if it does not
    name such an object, and None if it names one but is not valid JSON, so that
    the object cannot be found.
  """
  if not _CREDENTIAL_JSON_OBJECT_RE.search(text):
    return text
  try:
    return json.dumps(_redact_json_objects(json.loads(text)))
  except (ValueError, RecursionError):
    return None


def redact_credential_objects(text: str) -> str:
  """Returns JSON text with every value of its credential objects replaced.

  The credential objects are the JSON objects named `params` or `credential`,
  such as the parameters of a transfer config. They hold credentials in fields
  whose names are not known here, so `redact_text()` does not find them. The
  names in the objects are kept.

  Text that does not name such an object is returned as it is. Text that has
  one is encoded as JSON again, so its formatting can change. Text that names
  one but is not valid JSON is replaced as a whole.

  Args:
    text: Text that can be JSON, such as the body of a request or a response.
  """
  redacted = _redact_credential_objects(text)
  return _BODY_REDACTED if redacted is None else redacted


def redact_request_body(url: str, body: str) -> str:
  """Returns a request body with credentials redacted.

  Replaces the whole body with a placeholder if the request targets a
  credential endpoint or contains a token grant type; otherwise replaces
  credential JSON objects and named credential fields and parameters.

  Args:
    url: The full request URL or path.
    body: The text of the request body.
  """
  if _is_credential_endpoint('', url) or _GRANT_TYPE_RE.search(body):
    return _BODY_REDACTED
  redacted = _redact_credential_objects(body)
  return _BODY_REDACTED if redacted is None else redact_text(redacted)


def _redact_request_body(body: str) -> Optional[str]:
  """Redacts a request body, or a part of one.

  Args:
    body: The data that is sent after the request line and headers.

  Returns:
    The body with credential values replaced, or None if nothing of the body
    may be printed.
  """
  # A token request to an endpoint that is not known still has a grant type.
  if _http_debug_state.redact_body or _GRANT_TYPE_RE.search(body):
    return None
  redacted = _redact_credential_objects(body)
  return None if redacted is None else redact_text(redacted)


def _redact_sent_data(data_repr: str) -> str:
  """Redacts the data of a "send:" line of http.client.

  http.client sends, and prints, the request line and headers first and the
  body after them. This records from the request line and headers whether the
  body that follows must be redacted.

  Args:
    data_repr: The repr() of the bytes that http.client sends.

  Returns:
    The repr() of the redacted bytes, or a placeholder if the data may not be
    printed.
  """
  try:
    data = ast.literal_eval(data_repr)
  except (ValueError, SyntaxError):
    data = None
  if not isinstance(data, bytes):
    # The data cannot be parsed, so none of it is known to be safe to print.
    return REDACTED
  # Latin-1 maps each byte to one character, so the text encodes back to the
  # same bytes.
  text = data.decode('latin-1')
  request_line = _REQUEST_LINE_RE.match(text)
  if not request_line:
    body = _redact_request_body(text)
    return _BODY_REDACTED if body is None else repr(body.encode('latin-1'))
  head, separator, body = text.partition('\r\n\r\n')
  # A request can name a host in more than one header. Its body is redacted if
  # any of them is a credential endpoint.
  hosts = [
      match.group(1)
      for match in (
          _HOST_HEADER_RE.search(head),
          _ECP_TARGET_HOST_HEADER_RE.search(head),
      )
      if match
  ]
  _http_debug_state.redact_body = any(
      _is_credential_endpoint(host, request_line.group(1))
      for host in hosts or ['']
  )
  head = (redact_text(head) + separator).encode('latin-1')
  if not body:
    return repr(head)
  body = _redact_request_body(body)
  if body is None:
    return f'{head!r} {_BODY_REDACTED}'
  return repr(head + body.encode('latin-1'))


def _redacting_print(
    *args: object,
    sep: Optional[str] = ' ',
    end: Optional[str] = '\n',
    file: Optional[TextIO] = None,
    flush: bool = False,
) -> None:
  """A print() for http.client and httplib2 that redacts credentials."""
  # This replaces print() for every call in these modules. Everything that they
  # print to stdout or stderr is redacted. Output to another file is not
  # changed: httplib2 uses print() to write the headers of a response that it
  # caches to a file in memory, and redacting them would change the cached
  # response.
  if file is not None and file not in (sys.stdout, sys.stderr):
    print(*args, sep=sep, end=end, file=file, flush=flush)
    return
  text = (' ' if sep is None else sep).join(str(arg) for arg in args)
  if text.startswith('proxy:'):
    # Keep only the proxy host and port.
    match = _PROXY_ADDRESS_RE.match(text)
    text = f'{match.group(1)}, {REDACTED})' if match else f'proxy: {REDACTED}'
  elif len(args) == 2 and args[0] == 'send:' and isinstance(args[1], str):
    text = f'send: {_redact_sent_data(args[1])}'
  elif text.startswith(_RESPONSE_HEADER_PREFIX):
    header = text[len(_RESPONSE_HEADER_PREFIX) :]
    text = _RESPONSE_HEADER_PREFIX + redact_text(header)
  elif text.startswith('headers:'):
    # A list of the header lines of an informational response.
    text = f'headers: {REDACTED}'
  else:
    text = redact_text(text)
  print(text, end=end, file=file, flush=flush)


def _http_debug_modules() -> List[types.ModuleType]:
  """Returns the modules that print HTTP debug output."""
  modules: List[types.ModuleType] = [http.client, httplib2]
  if hasattr(httplib2, 'python3'):
    modules.append(httplib2.python3)
  return modules


def redact_http_debug_output() -> None:
  """Redacts credentials from the debug output of httplib2 and http.client.

  With a debug level set, httplib2 and http.client print each request and
  response with print(). The output includes the `authorization` header, the
  bodies of OAuth token requests and the proxy password. This replaces print()
  in these modules with a function that redacts:

  *   The whole body of a request to a credential endpoint, such as an OAuth
      token endpoint, and of any other request that has a grant type.
  *   Every value of a JSON object named `params` or `credential` in the body of
      another request, such as the parameters of a transfer config.
  *   The values that `redact_text()` replaces, in everything else.
  *   The proxy settings, except for the proxy host and port.

  The requests themselves, and the format of the rest of the output, are not
  changed. What these modules write to a file other than stdout or stderr is
  not changed either. Call this before a request is sent with a debug level
  set. `restore_http_debug_output()` undoes it.
  """
  for module in _http_debug_modules():
    setattr(module, 'print', _redacting_print)


def restore_http_debug_output() -> None:
  """Stops redacting the debug output of httplib2 and http.client.

  This undoes `redact_http_debug_output()`: it puts the built-in print() back
  in these modules, so that they print credentials again. It does nothing if
  the output is not redacted.
  """
  for module in _http_debug_modules():
    if vars(module).get('print') is _redacting_print:
      setattr(module, 'print', print)


def _redact_log_arg(arg: object, seen: Optional[Set[int]] = None) -> object:
  """Redacts credentials from a log message or argument."""
  if isinstance(arg, str):
    return redact_text(arg)
  if isinstance(arg, bytes):
    return redact_text(arg.decode('utf-8', 'replace')).encode('utf-8')
  if arg is None or isinstance(arg, (int, float, bool)):
    return arg
  if isinstance(arg, (tuple, list, dict)):
    if seen is None:
      seen = set()
    obj_id = id(arg)
    if obj_id in seen:
      return REDACTED
    seen.add(obj_id)
    try:
      if isinstance(arg, tuple):
        return tuple(_redact_log_arg(item, seen) for item in arg)
      if isinstance(arg, list):
        return [_redact_log_arg(item, seen) for item in arg]
      return {key: _redact_log_arg(val, seen) for key, val in arg.items()}
    except (Exception, RecursionError):  # pylint: disable=broad-exception-caught
      return REDACTED
    finally:
      seen.discard(obj_id)
  try:
    return redact_text(str(arg))
  except (Exception, RecursionError):  # pylint: disable=broad-exception-caught
    return REDACTED


class RedactingFilter(logging.Filter):
  """Replaces credential values in log records.

  Add it to a log handler to apply `redact_text()` to the message and to the
  exception text of every record that the handler writes.
  """

  def filter(self, record: logging.LogRecord) -> bool:
    """Redacts the record. Returns True, so that the record is logged."""
    if isinstance(record.msg, bytes) and not record.args:
      # The body of a response. It is logged as its repr(), which escapes the
      # backslash of an escaped quote, so it is redacted before that.
      text = record.msg.decode('utf-8', 'replace')
      redacted = redact_text(text)
      if redacted != text:
        record.msg = redacted.encode('utf-8')
    else:
      try:
        message = record.getMessage()
      except Exception:  # pylint: disable=broad-exception-caught
        # The record cannot be formatted; redact msg and args in place so
        # Handler.handleError() does not print unredacted credentials.
        record.msg = _redact_log_arg(record.msg)
        if isinstance(record.args, tuple):
          record.args = tuple(_redact_log_arg(item) for item in record.args)
        elif isinstance(record.args, dict):
          record.args = {
              key: _redact_log_arg(val) for key, val in record.args.items()
          }
      else:
        redacted = redact_text(message)
        if redacted != message:
          record.msg = redacted
          record.args = ()
    if record.exc_info and not record.exc_text:
      # A formatter uses this text instead of formatting the exception.
      try:
        record.exc_text = logging.Formatter().formatException(record.exc_info)
      except Exception:  # pylint: disable=broad-exception-caught
        record.exc_text = REDACTED
    if record.exc_text:
      record.exc_text = redact_text(record.exc_text)
    return True
