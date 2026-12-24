#!/usr/bin/env python
"""Utilities to run gcloud for the BQ CLI."""

from collections.abc import Sequence
import errno
import logging
import ntpath
import os
import pathlib
import posixpath
import subprocess
import sys
from typing import Dict, List, Optional, Tuple

from typing_extensions import TypeAlias

from pyglib import resources

if sys.version_info >= (3, 9):
  GcloudPopen: TypeAlias = subprocess.Popen[str]
else:
  # Before python 3.9 the type `subprocess.Popen[str]` is unsupported.
  GcloudPopen: TypeAlias = subprocess.Popen  # pylint: disable=g-bare-generic

_WINDOWS_CMD_METACHARACTERS = frozenset({
    '&',
    '|',
    '^',
    '%',
    '!',
    '<',
    '>',
    '"',
    '\r',
    '\n',
    '\x00',
})

_gcloud_path: Optional[str] = None


def _is_windows() -> bool:
  """Returns whether the current OS is Windows."""
  return os.name == 'nt'


def _pure_path(path_str: str) -> pathlib.PurePath:
  """Constructs an OS-appropriate PurePath without touching the filesystem."""
  if _is_windows():
    return pathlib.PureWindowsPath(path_str)
  return pathlib.PurePosixPath(path_str)


def _normalize_abs_path(path: pathlib.PurePath) -> str:
  """Normalizes '..' segments in an already-verified absolute PurePath."""
  if _is_windows():
    return ntpath.normpath(str(path))
  return posixpath.normpath(str(path))


def _is_abs_path(path_str: str) -> bool:
  """Returns whether path_str is a fully qualified absolute path."""
  if not path_str:
    return False
  path = _pure_path(path_str)
  if not path.is_absolute() or not path.root:
    return False
  if _is_windows() and path.drive.endswith(':'):
    return len(path.drive) == 2 and path.drive[0].isalpha()
  return True


def _is_executable_file(file_path: str) -> bool:
  """Returns whether file_path is an existing executable regular file."""
  if not os.path.isfile(file_path):
    return False
  if _is_windows():
    return True
  return os.access(file_path, os.X_OK)


def _resolve_candidate_in_dir(
    directory: str, binary_name: str
) -> Optional[str]:
  """Resolves binary_name in directory if directory is an absolute path."""
  if _is_windows():
    directory = directory.strip('"')
  if not _is_abs_path(directory):
    return None
  candidate = _normalize_abs_path(_pure_path(directory) / binary_name)
  if _is_abs_path(candidate) and _is_executable_file(candidate):
    return candidate
  return None


def _get_sdk_bin_from_module_path(
    module_file: Optional[str],
) -> Optional[str]:
  """Derives <sdk_root>/bin when running under <sdk_root>/platform/bq/."""
  if not module_file or not _is_abs_path(module_file):
    return None
  module_path = _pure_path(_normalize_abs_path(_pure_path(module_file)))
  parent_parts = tuple(
      part.lower() if _is_windows() else part
      for part in module_path.parent.parts[-3:]
  )
  if parent_parts == ('platform', 'bq', 'gcloud_wrapper'):
    sdk_root = module_path.parents[3]
    if _is_abs_path(str(sdk_root)):
      return str(sdk_root / 'bin')
  return None


def _get_gcloud_path() -> str:
  """Returns the verified absolute path to use to call gcloud."""
  global _gcloud_path
  if _gcloud_path:
    logging.info('Found cached gcloud path: %s', _gcloud_path)
    return _gcloud_path

  # If a gcloud binary has been bundled with this code then use that version
  # instead of the system installed version.
  try:
    bundled_binary = resources.GetResourceFilename(
        'google3/cloud/sdk/gcloud/gcloud.par'
    )
    if _is_abs_path(bundled_binary):
      logging.info('Found gcloud path: %s', bundled_binary)
      _gcloud_path = bundled_binary
      return bundled_binary
  except FileNotFoundError:
    pass

  binary_name = 'gcloud.cmd' if _is_windows() else 'gcloud'

  candidate_dirs: List[str] = []
  sdk_root = os.environ.get('CLOUDSDK_ROOT_DIR', '')
  if _is_windows():
    sdk_root = sdk_root.strip('"')
  if _is_abs_path(sdk_root):
    candidate_dirs.append(_normalize_abs_path(_pure_path(sdk_root) / 'bin'))

  module_sdk_bin_dir = _get_sdk_bin_from_module_path(globals().get('__file__'))
  if module_sdk_bin_dir:
    candidate_dirs.append(module_sdk_bin_dir)

  # Manually search absolute PATH entries rather than calling shutil.which(),
  # which prepends os.curdir on Windows.
  path_env = os.environ.get('PATH', '')
  path_sep = ';' if _is_windows() else os.pathsep
  candidate_dirs.extend(path_env.split(path_sep))

  for candidate_dir in candidate_dirs:
    resolved = _resolve_candidate_in_dir(candidate_dir, binary_name)
    if resolved:
      logging.info('Found gcloud path: %s', resolved)
      _gcloud_path = resolved
      return resolved

  raise FileNotFoundError(errno.ENOENT, 'No such file or directory', 'gcloud')


def _resolve_windows_python_executable(sdk_root: str) -> Optional[str]:
  """Resolves a verified absolute .exe Python interpreter on Windows."""
  candidates = [
      os.environ.get('CLOUDSDK_PYTHON', ''),
      _normalize_abs_path(
          _pure_path(sdk_root) / 'platform' / 'bundledpython' / 'python.exe'
      ),
      sys.executable or '',
  ]
  for candidate in candidates:
    cleaned = candidate.strip('"')
    if not _is_abs_path(cleaned):
      continue
    normalized = _normalize_abs_path(_pure_path(cleaned))
    if (
        _is_abs_path(normalized)
        and normalized.lower().endswith('.exe')
        and _is_executable_file(normalized)
    ):
      return normalized
  return None


def _get_env_case_insensitive(
    env: Dict[str, str], target_name: str
) -> Tuple[Optional[str], str]:
  """Returns (existing_key, value) matching target_name case-insensitively."""
  target_upper = target_name.upper()
  for key, value in env.items():
    if key.upper() == target_upper:
      return key, value
  return None, ''


def _build_windows_gcloud_env(sdk_root: str) -> Dict[str, str]:
  """Builds the Windows subprocess environment matching cloudsdk-cmd.preamble."""
  env = dict(os.environ)
  normalized_sdk_root = _normalize_abs_path(_pure_path(sdk_root))

  for key in [k for k in env if k.upper() == 'PYTHONHOME']:
    del env[key]

  root_key, existing_root = _get_env_case_insensitive(env, 'CLOUDSDK_ROOT_DIR')
  if not _is_abs_path(existing_root.strip('"')):
    env[root_key or 'CLOUDSDK_ROOT_DIR'] = normalized_sdk_root

  sdk_bin_dir = _normalize_abs_path(
      _pure_path(normalized_sdk_root) / 'bin' / 'sdk'
  )
  path_key, existing_path = _get_env_case_insensitive(env, 'PATH')
  env[path_key or 'PATH'] = (
      f'{sdk_bin_dir};{existing_path}' if existing_path else sdk_bin_dir
  )

  _, cloudsdk_encoding = _get_env_case_insensitive(env, 'CLOUDSDK_ENCODING')
  if cloudsdk_encoding:
    io_key, _ = _get_env_case_insensitive(env, 'PYTHONIOENCODING')
    env[io_key or 'PYTHONIOENCODING'] = cloudsdk_encoding

  return env


def _build_windows_gcloud_popen_args(
    gcloud_path: str, cmd: Sequence[str]
) -> Tuple[List[str], Optional[Dict[str, str]]]:
  """Builds Windows subprocess args and env, bypassing cmd.exe via gcloud.py."""
  if not gcloud_path.lower().endswith(('.cmd', '.bat')):
    return [gcloud_path] + list(cmd), None

  cmd_dir = _pure_path(gcloud_path).parent
  candidate_roots = [str(cmd_dir)]
  if cmd_dir.name.lower() == 'bin':
    candidate_roots.insert(0, str(cmd_dir.parent))
  for sdk_root in candidate_roots:
    if not _is_abs_path(sdk_root):
      continue
    gcloud_py = _resolve_candidate_in_dir(
        _normalize_abs_path(_pure_path(sdk_root) / 'lib'), 'gcloud.py'
    )
    if not gcloud_py:
      continue
    python_exe = _resolve_windows_python_executable(sdk_root)
    if python_exe:
      python_args = os.environ.get('CLOUDSDK_PYTHON_ARGS', '').split()
      return (
          [python_exe] + python_args + [gcloud_py] + list(cmd),
          _build_windows_gcloud_env(sdk_root),
      )

  for arg in (gcloud_path, *cmd):
    if any(ch in _WINDOWS_CMD_METACHARACTERS for ch in arg):
      raise ValueError(
          f'Unsafe Windows cmd.exe metacharacter in gcloud command: {arg!r}'
      )
  return [gcloud_path] + list(cmd), None


def run_gcloud_command(
    cmd: List[str], stderr: Optional[int] = None
) -> GcloudPopen:
  """Runs the given gcloud command and returns the Popen object."""
  gcloud_path = _get_gcloud_path()
  popen_env: Optional[Dict[str, str]] = None
  if _is_windows():
    popen_args, popen_env = _build_windows_gcloud_popen_args(gcloud_path, cmd)
  else:
    popen_args = [gcloud_path] + cmd
  logging.info('Running gcloud command: %s', ' '.join(popen_args))
  if popen_env is not None:
    return subprocess.Popen(
        popen_args,
        stdout=subprocess.PIPE,
        stderr=stderr,
        universal_newlines=True,
        env=popen_env,
    )
  return subprocess.Popen(
      popen_args,
      stdout=subprocess.PIPE,
      stderr=stderr,
      universal_newlines=True,
  )
