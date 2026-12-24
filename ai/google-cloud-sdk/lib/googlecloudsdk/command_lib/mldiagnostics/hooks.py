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
"""Hooks for mldiagnostics commands."""

import re

from apitools.base.py import encoding
from googlecloudsdk.calliope import exceptions

# The rules of the event name field in the Cloud Console, for example
# `perf-check-1`. The service accepts more characters, but some IDs, such as
# `.` and `..`, create events that can't be read or deleted afterwards.
_MONITORED_EVENT_ID_PATTERN = re.compile(r'[a-z]([-a-z0-9]{0,61}[a-z0-9])?')
_MONITORED_EVENT_ID_ERROR = (
    'Must be 1 to 63 characters long, contain only lowercase letters, digits,'
    ' and hyphens, start with a letter, and end with a letter or digit, for'
    ' example `perf-check-1`.'
)


def RemoveAnalyzerReports(response, args):
  """Removes analyzerReports from the response to match list command behavior."""
  del args
  for event in response:
    if hasattr(event, 'analyzerReports'):
      event.analyzerReports = []
    yield event


def RemoveTypeUrl(response, args):
  """Removes the top-level `@type` field from a create command's result.

  `monitored-events create` prints the `response` of the finished operation,
  which carries a top-level `@type` field with the type URL of the packed
  `MonitoredEvent` message. Removing it makes the output look like the output
  of `monitored-events describe`.

  Args:
    response: The result to print, either an apitools message, a dict, or
      None.
    args: The parsed arguments (unused).

  Returns:
    A dict copy of response without the top-level `@type` field, or None if
    response is None.
  """
  del args
  if response is None:
    return None
  if isinstance(response, dict):
    result = dict(response)
  else:
    result = encoding.MessageToDict(response)
  result.pop('@type', None)
  return result


def ValidateMonitoredEventId(unused_ref, unused_args, request):
  """Validates the ID of the event to create in `monitored-events create`.

  The ID comes from the `MONITORED_EVENT` positional argument and is sent as
  the `monitoredEventId` request parameter. It's checked with the same rules
  as the event name field in the Cloud Console.

  Args:
    unused_ref: The resource reference of the event to create (unused).
    unused_args: The parsed arguments (unused).
    request: The `CreateMonitoredEvent` request.

  Returns:
    The unchanged request.

  Raises:
    exceptions.InvalidArgumentException: If the ID doesn't follow the rules.
  """
  if not _MONITORED_EVENT_ID_PATTERN.fullmatch(request.monitoredEventId or ''):
    raise exceptions.InvalidArgumentException(
        'MONITORED_EVENT', _MONITORED_EVENT_ID_ERROR
    )
  return request


def SetDefaultMonitoredEventDisplayName(unused_ref, unused_args, request):
  """Uses the event ID as the display name when `--display-name` is omitted.

  For example, `monitored-events create perf-check-1` creates an event with
  the display name `perf-check-1`, and
  `monitored-events create perf-check-1 --display-name="Perf check 1"` keeps
  the display name `Perf check 1`. The Cloud Console does the same: it sends
  the name typed by the user as both the ID and the display name. The Console
  lists on-demand analysis events by their display name, and shows
  `Custom - <start time>` instead when the display name is empty or contains
  only spaces, so a blank `--display-name` also falls back to the ID.

  Args:
    unused_ref: The resource reference of the event to create (unused).
    unused_args: The parsed arguments (unused).
    request: The `CreateMonitoredEvent` request.

  Returns:
    The request, with `monitoredEvent.displayName` set to the event ID if it
    was missing, empty, or only spaces.
  """
  # `monitoredEvent` is always set, because the command sets
  # `monitoredEvent.type` and the required `--analyzer-type` flag.
  event = request.monitoredEvent
  if not (event.displayName or '').strip():
    event.displayName = request.monitoredEventId
  return request


def ValidateProfilerSessionCaptureRequest(unused_ref, args, request):
  """Validates arguments for profiler-session capture command."""
  if args.kind == 'on-demand' and not args.IsSpecified('duration'):
    raise exceptions.RequiredArgumentException(
        '--duration',
        'Duration is required when --kind is on-demand.',
    )
  return request
