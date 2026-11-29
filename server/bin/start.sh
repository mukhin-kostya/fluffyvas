#!/bin/sh
set -eu
umask 077
# No shell tracing or configuration values enter operational output.
fail() { echo SERVICE_START_FAILED >&2; exit 1; }
[ "$(uname -s)" = Linux ] || fail
[ "$(id -u)" != 0 ] || fail
[ -z "${NODE_OPTIONS:-}${NODE_DEBUG:-}${NODE_DEBUG_NATIVE:-}${NODE_V8_COVERAGE:-}${SSLKEYLOGFILE:-}" ] || fail
command -v flock >/dev/null 2>&1 || fail
[ -n "${STATE_DIRECTORY:-}" ] && [ -d "$STATE_DIRECTORY" ] && [ ! -L "$STATE_DIRECTORY" ] || fail
[ "$(stat -c '%u:%a' "$STATE_DIRECTORY")" = "$(id -u):700" ] || fail
[ ! -L "$STATE_DIRECTORY/.writer.lock" ] || fail
exec 9>"$STATE_DIRECTORY/.writer.lock"
chmod 600 "$STATE_DIRECTORY/.writer.lock"
flock -n 9 || fail
export FV_LOCK_FD=9
cd "$(dirname "$0")/.."
exec node --no-warnings --disable-sigusr1 --disable-proto=throw dist/main.js
