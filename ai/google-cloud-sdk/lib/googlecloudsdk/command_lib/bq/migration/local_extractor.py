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
"""Local execution mode for BigQuery migration extract commands."""

import os
import zipfile

from googlecloudsdk.command_lib.bq.migration import bqms_utils
from googlecloudsdk.command_lib.bq.migration import extractor_flags
from googlecloudsdk.command_lib.bq.migration import extractor_utils
from googlecloudsdk.command_lib.util import java
from googlecloudsdk.core import exceptions
from googlecloudsdk.core import execution_utils
from googlecloudsdk.core import log
from googlecloudsdk.core.util import encoding
from googlecloudsdk.core.util import platforms

DUMPER_JAR_NAME = 'dumper.jar'
DUMPER_JAR_ENV_VAR = 'BQMS_DUMPER_JAR_PATH'
DUMPER_MAIN_CLASS = 'com.google.edwmigration.dumper.application.dumper.Main'
DUMPER_SUBCOMMAND = 'extract'
EXTRACTOR_TITLE = 'BigQuery Migration Extractor'
SKIP_BUCKET_VERIFICATION_FLAG = '--skip-bucket-verification'
BUCKET_OWNER_PROJECT_FLAG = '--bucket-owner-project'
_OUTPUT_BUCKET_VERIFIER_CLASS = (
    'com/google/edwmigration/dumper/application/dumper/'
    'OutputBucketVerifier.class'
)
_BUCKET_VERIFICATION_FLAGS = (
    SKIP_BUCKET_VERIFICATION_FLAG,
    BUCKET_OWNER_PROJECT_FLAG,
)


class DumperExecutionError(exceptions.Error):
  """Raised when the local dumper process exits with a non-zero status."""


def _HasBucketVerificationFlag(dumper_args):
  """Returns True if `dumper_args` specifies a bucket verification flag."""
  for arg in dumper_args:
    if arg == '--':
      break
    for flag in _BUCKET_VERIFICATION_FLAGS:
      if arg == flag or arg.startswith(flag + '='):
        return True
  return False


def _ResolveDumperJarForLauncher(launcher_path):
  """Returns the `dumper.jar` path adjacent to `launcher_path`, or None.

  Matches the `bqms` launcher's home resolution: `<bqms_home>/lib/dumper.jar`
  when invoked from `<bqms_home>/bin/bqms`, or
  `<sdk_root>/platform/bqms/lib/dumper.jar` when invoked via a wrapper or copy
  under `<sdk_root>/bin/bqms`. Symlinks are followed first.

  Args:
    launcher_path: str, Path to the `bqms` (or `bqms.cmd`) launcher script.

  Returns:
    str or None, Path to `dumper.jar` if it exists on disk, else None.
  """
  if not launcher_path:
    return None
  resolved_launcher = os.path.realpath(launcher_path)
  candidate_root = os.path.dirname(os.path.dirname(resolved_launcher))
  candidates = (
      os.path.join(candidate_root, 'lib', DUMPER_JAR_NAME),
      os.path.join(
          candidate_root,
          'platform',
          bqms_utils.BQMS_COMPONENT_ID,
          'lib',
          DUMPER_JAR_NAME,
      ),
  )
  for candidate in candidates:
    if os.path.isfile(candidate):
      return candidate
  return None


def _DumperJarSupportsSkipBucketVerification(jar_path):
  """Returns True if `jar_path` includes `OutputBucketVerifier`.

  The dumper rejects unrecognized CLI flags, so `--skip-bucket-verification` is
  only passed when the target `dumper.jar` includes the bucket verification
  feature that introduced the flag.

  Args:
    jar_path: str or None, Path to `dumper.jar`.

  Returns:
    bool, True if the JAR can be read and contains `OutputBucketVerifier`.
  """
  if not jar_path:
    return False
  try:
    with zipfile.ZipFile(jar_path, 'r') as jar_file:
      jar_file.getinfo(_OUTPUT_BUCKET_VERIFIER_CLASS)
      return True
  except (KeyError, OSError, zipfile.BadZipFile) as err:
    log.debug(
        'Not passing %s for [%s]: %s',
        SKIP_BUCKET_VERIFICATION_FLAG,
        jar_path,
        err,
    )
    return False


def _BuildExtractorArgs(
    connector, output_uri, dumper_args=None, skip_bucket_verification=False
):
  """Returns the `--connector`, `--output`, and forwarded dumper arguments."""
  cleaned_args = extractor_utils.CleanDumperArgs(dumper_args)
  args = ['--connector', connector, '--output', output_uri]
  if skip_bucket_verification and not _HasBucketVerificationFlag(cleaned_args):
    args.append(SKIP_BUCKET_VERIFICATION_FLAG)
  args.extend(cleaned_args)
  return args


def BuildLauncherCommand(
    launcher_path,
    connector,
    output_uri,
    dumper_args=None,
    skip_bucket_verification=False,
):
  """Constructs the command line to invoke the `bqms` component launcher.

  Invokes `<launcher> extract --connector <connector> --output <output> ...`,
  which resolves required JDBC drivers via `validation-client.jar` before
  launching `dumper.jar`.

  Args:
    launcher_path: str, Path to the `bqms` (or `bqms.cmd`) launcher script.
    connector: str, Target connector name.
    output_uri: str, Target Cloud Storage URI (`gs://bucket/path`) or local
      file/directory path.
    dumper_args: list[str] or None, Additional forwarded dumper arguments.
    skip_bucket_verification: bool, If True, pass `--skip-bucket-verification`
      unless `dumper_args` already specifies a bucket verification flag.

  Returns:
    list[str], The command-line arguments list.
  """
  tool_args = [DUMPER_SUBCOMMAND]
  tool_args.extend(
      _BuildExtractorArgs(
          connector,
          output_uri,
          dumper_args,
          skip_bucket_verification=skip_bucket_verification,
      )
  )
  if platforms.OperatingSystem.IsWindows():
    return execution_utils.ArgsForCMDTool(launcher_path, *tool_args)
  return execution_utils.ArgsForExecutableTool(launcher_path, *tool_args)


def BuildDumperCommand(
    java_bin,
    jar_path,
    connector,
    output_uri,
    dumper_args=None,
    jvm_opts=None,
    skip_bucket_verification=False,
):
  """Constructs the command line to invoke the Java dumper.

  JVM options come first (the defaults, then the user's, so the user's can
  override them), followed by `-cp <jar> <main class> <args>`. Keeping `-cp`
  next to the main class means a stray `-cp` in `JAVA_OPTS` cannot replace the
  dumper classpath.

  Args:
    java_bin: str, Path to the Java executable.
    jar_path: str, Path to `dumper.jar`.
    connector: str, Target connector name.
    output_uri: str, Target Cloud Storage URI (`gs://bucket/path`) or local
      file/directory path.
    dumper_args: list[str] or None, Additional forwarded dumper arguments.
    jvm_opts: list[str] or None, Extra JVM options (see
      `bqms_utils.GetUserJvmOpts`).
    skip_bucket_verification: bool, If True, pass `--skip-bucket-verification`
      unless `dumper_args` already specifies a bucket verification flag.

  Returns:
    list[str], The command-line arguments list.
  """
  cmd = [java_bin]
  cmd.extend(bqms_utils.DEFAULT_JVM_FLAGS)
  cmd.extend(jvm_opts or [])
  cmd.extend(['-cp', jar_path, DUMPER_MAIN_CLASS])
  cmd.extend(
      _BuildExtractorArgs(
          connector,
          output_uri,
          dumper_args,
          skip_bucket_verification=skip_bucket_verification,
      )
  )
  return cmd


def Run(args, extract_type=extractor_flags.ExtractType.METADATA):
  """Executes the migration extractor locally.

  Delegates to the `bqms` component launcher
  (`<sdk_root>/platform/bqms/bin/bqms`
  or `bqms.cmd` on Windows) with the `extract` subcommand so required JDBC
  drivers are resolved automatically, unless `BQMS_DUMPER_JAR_PATH` is set to
  override `dumper.jar` directly.

  For Cloud Storage (`gs://`) outputs, this function verifies bucket ownership
  and non-public access before launching the extractor, and passes
  `--skip-bucket-verification` when the target `dumper.jar` supports the flag
  and the user did not already specify `--skip-bucket-verification` or
  `--bucket-owner-project`.

  Args:
    args: argparse.Namespace, Parsed CLI arguments.
    extract_type: extractor_flags.ExtractType, The extraction subcommand type.

  Raises:
    calliope_exceptions.InvalidArgumentException: If flags or connector are
      invalid.
    extractor_utils.BucketVerificationError: If the output GCS bucket fails
      ownership or public-access checks.
    java.JavaError: If Java 11+ is not installed.
    local_state.InvalidSDKRootError: If no Cloud SDK root directory is found.
    bqms_utils.BqmsLauncherNotFoundError: If the `bqms` launcher script cannot
      be located when `BQMS_DUMPER_JAR_PATH` is not set.
    bqms_utils.BqmsJarNotFoundError: If the custom `dumper.jar` specified by
      `BQMS_DUMPER_JAR_PATH` cannot be located.
    bqms_utils.InvalidJavaOptsError: If the `JAVA_OPTS` environment variable
      cannot be parsed.
    DumperExecutionError: If the dumper subprocess exits with a non-zero code.
  """
  extractor_utils.ValidateLocalModeFlags(args)
  extractor_utils.ValidateConnector(args.connector, extract_type=extract_type)
  jvm_opts = bqms_utils.GetUserJvmOpts()  # Cheap check first, before any RPCs.
  is_gcs_output = extractor_utils.IsGcsOutputUri(args.output)
  if is_gcs_output:
    extractor_utils.VerifyOutputBucket(
        args.output, expected_owner=args.expected_owner
    )
  else:
    extractor_utils.ValidateLocalOutputPath(
        args.output, expected_owner=args.expected_owner
    )

  java_bin = java.RequireJavaInstalled(
      EXTRACTOR_TITLE, min_version=bqms_utils.MIN_JAVA_VERSION
  )
  cleaned_dumper_args = extractor_utils.CleanDumperArgs(args.dumper_args)
  needs_skip_flag = is_gcs_output and not _HasBucketVerificationFlag(
      cleaned_dumper_args
  )
  if encoding.GetEncodedValue(os.environ, DUMPER_JAR_ENV_VAR):
    jar_path = bqms_utils.GetBqmsJarPath(
        jar_name=DUMPER_JAR_NAME,
        for_text=EXTRACTOR_TITLE,
        env_var=DUMPER_JAR_ENV_VAR,
    )
    skip_bucket_verification = (
        needs_skip_flag and _DumperJarSupportsSkipBucketVerification(jar_path)
    )
    exec_args = BuildDumperCommand(
        java_bin=java_bin,
        jar_path=jar_path,
        connector=args.connector,
        output_uri=args.output,
        dumper_args=args.dumper_args,
        jvm_opts=jvm_opts,
        skip_bucket_verification=skip_bucket_verification,
    )
  else:
    launcher_path = bqms_utils.GetBqmsLauncherPath(for_text=EXTRACTOR_TITLE)
    dumper_jar_path = (
        _ResolveDumperJarForLauncher(launcher_path) if needs_skip_flag else None
    )
    skip_bucket_verification = (
        needs_skip_flag
        and _DumperJarSupportsSkipBucketVerification(dumper_jar_path)
    )
    exec_args = BuildLauncherCommand(
        launcher_path=launcher_path,
        connector=args.connector,
        output_uri=args.output,
        dumper_args=args.dumper_args,
        skip_bucket_verification=skip_bucket_verification,
    )

  if extractor_utils.HasInlinePasswordArg(args.dumper_args):
    log.warning(
        'Passing a password or secret inline on the command line may expose it'
        ' in shell history and CLI logs. Prefer omitting the password value'
        ' (pass bare --password to be prompted interactively) or storing'
        ' credentials in a restricted-permissions @credentials.yaml file.'
    )

  log.status.Print(
      'Running {} locally with connector [{}]...'.format(
          EXTRACTOR_TITLE, args.connector
      )
  )
  return_code = execution_utils.Exec(exec_args, no_exit=True)
  if return_code != 0:
    raise DumperExecutionError(
        '{} failed with exit code {}.'.format(EXTRACTOR_TITLE, return_code)
    )
