#!/usr/bin/env bash
set -euo pipefail

# Hermetic test suite for scripts/update-app.sh (Bash 3.2 compatible).
# Operates solely within temporary directories created via mktemp -d.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
UPDATE_SCRIPT="${SCRIPT_DIR}/update-app.sh"

TMP_ROOT="$(mktemp -d)"
MOCK_PIDS=""

cleanup() {
  local pid=""
  for pid in $MOCK_PIDS; do
    kill -KILL "$pid" 2>/dev/null || true
  done
  rm -rf "$TMP_ROOT"
}
trap cleanup EXIT

PASS_COUNT=0
FAIL_COUNT=0

fail() {
  echo "FAIL: $1" >&2
  FAIL_COUNT=$((FAIL_COUNT + 1))
}

pass() {
  echo "PASS: $1"
  PASS_COUNT=$((PASS_COUNT + 1))
}

assert_eq() {
  local expected="$1"
  local actual="$2"
  local msg="$3"
  if [ "$expected" != "$actual" ]; then
    fail "${msg} (expected '${expected}', got '${actual}')"
    return 1
  fi
  return 0
}

assert_contains() {
  local haystack="$1"
  local needle="$2"
  local msg="$3"
  case "$haystack" in
    *"$needle"*)
      return 0
      ;;
    *)
      fail "${msg} (expected output to contain '${needle}', got: ${haystack})"
      return 1
      ;;
  esac
}

make_mock_bundle() {
  local parent_dir="$1"
  local version="$2"
  local mode="${3:-normal}"
  local app_dir="${parent_dir}/Mac Sweep.app"

  mkdir -p "${app_dir}/Contents/MacOS" "${app_dir}/Contents/Resources"

  cat > "${app_dir}/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleIdentifier</key>
	<string>dev.macsweep.desktop</string>
	<key>CFBundleName</key>
	<string>Mac Sweep</string>
	<key>CFBundleExecutable</key>
	<string>mac-sweep</string>
	<key>CFBundleShortVersionString</key>
	<string>${version}</string>
	<key>CFBundleVersion</key>
	<string>${version}</string>
</dict>
</plist>
EOF

  if [ "$mode" != "no-exec" ]; then
    cat > "${app_dir}/Contents/MacOS/mac-sweep" <<'EOF'
#!/usr/bin/env bash
trap 'exit 0' TERM INT
if [ "${1:-}" = "--sleep" ]; then
  i=0
  while [ "$i" -lt 30 ]; do
    sleep 1 &
    wait $! || true
    i=$((i + 1))
  done
fi
exit 0
EOF
    chmod +x "${app_dir}/Contents/MacOS/mac-sweep"
  fi
}

make_mock_tool() {
  local tool_path="$1"
  local log_file="$2"
  cat > "$tool_path" <<EOF
#!/usr/bin/env bash
printf '%s\n' "\$*" >> "${log_file}"
EOF
  chmod +x "$tool_path"
}

read_version() {
  /usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$1/Contents/Info.plist"
}

# --- Test 1: resolve with explicit INSTALL_DIR present ---
test_resolve_explicit_present() {
  local case_dir="${TMP_ROOT}/case1"
  local user_dir="${case_dir}/user_apps"
  local sys_dir="${case_dir}/sys_apps"
  mkdir -p "$user_dir" "$sys_dir"
  make_mock_bundle "$sys_dir" "0.1.0"

  local out=""
  out="$("$UPDATE_SCRIPT" resolve \
    --install-dir "$sys_dir" \
    --install-dir-explicit 1 \
    --user-apps-dir "$user_dir" \
    --system-apps-dir "$sys_dir")"

  assert_eq "$sys_dir" "$out" "resolve explicit present returns exact directory"
  pass "resolve succeeds with explicit --install-dir when bundle exists"
}

# --- Test 2: resolve with explicit INSTALL_DIR missing + cross-location hint ---
test_resolve_explicit_missing_with_hint() {
  local case_dir="${TMP_ROOT}/case2"
  local user_dir="${case_dir}/user_apps"
  local sys_dir="${case_dir}/sys_apps"
  mkdir -p "$user_dir" "$sys_dir"
  make_mock_bundle "$user_dir" "0.1.0"

  local stderr_file="${case_dir}/stderr.log"
  local rc=0
  "$UPDATE_SCRIPT" resolve \
    --install-dir "$sys_dir" \
    --install-dir-explicit 1 \
    --user-apps-dir "$user_dir" \
    --system-apps-dir "$sys_dir" >"${case_dir}/stdout.log" 2>"$stderr_file" || rc=$?

  assert_eq "1" "$rc" "resolve explicit missing exits 1"
  local err_text=""
  err_text="$(cat "$stderr_file")"
  assert_contains "$err_text" "No existing installation found" "explicit missing error message"
  assert_contains "$err_text" "Hint: Found an existing installation at '${user_dir}/Mac Sweep.app'" "explicit missing cross-location hint"
  pass "resolve fails clearly with cross-location hint when explicit --install-dir is missing"
}

# --- Test 3: resolve auto-detects user-only and system-only installations ---
test_resolve_autodetect_single() {
  local case_dir="${TMP_ROOT}/case3"
  local user_dir="${case_dir}/user_apps"
  local sys_dir="${case_dir}/sys_apps"
  mkdir -p "$user_dir" "$sys_dir"
  make_mock_bundle "$user_dir" "0.1.0"

  local out_user=""
  out_user="$("$UPDATE_SCRIPT" resolve \
    --install-dir "$user_dir" \
    --install-dir-explicit 0 \
    --user-apps-dir "$user_dir" \
    --system-apps-dir "$sys_dir")"
  assert_eq "$user_dir" "$out_user" "auto-detect user-only install"

  rm -rf "${user_dir}/Mac Sweep.app"
  make_mock_bundle "$sys_dir" "0.1.0"

  local out_sys=""
  out_sys="$("$UPDATE_SCRIPT" resolve \
    --install-dir "$user_dir" \
    --install-dir-explicit 0 \
    --user-apps-dir "$user_dir" \
    --system-apps-dir "$sys_dir")"
  assert_eq "$sys_dir" "$out_sys" "auto-detect system-only install"

  pass "resolve auto-detects single installation in user or system Applications"
}

# --- Test 4: resolve fails with disambiguation when installed in both locations ---
test_resolve_dual_ambiguous() {
  local case_dir="${TMP_ROOT}/case4"
  local user_dir="${case_dir}/user_apps"
  local sys_dir="${case_dir}/sys_apps"
  mkdir -p "$user_dir" "$sys_dir"
  make_mock_bundle "$user_dir" "0.1.0"
  make_mock_bundle "$sys_dir" "0.1.0"

  local stderr_file="${case_dir}/stderr.log"
  local rc=0
  "$UPDATE_SCRIPT" resolve \
    --install-dir "$user_dir" \
    --install-dir-explicit 0 \
    --user-apps-dir "$user_dir" \
    --system-apps-dir "$sys_dir" >"${case_dir}/stdout.log" 2>"$stderr_file" || rc=$?

  assert_eq "1" "$rc" "resolve dual install exits 1"
  local err_text=""
  err_text="$(cat "$stderr_file")"
  assert_contains "$err_text" "Multiple existing installations" "dual install error"
  assert_contains "$err_text" "INSTALL_DIR=" "dual install disambiguation guidance"
  pass "resolve fails with disambiguation message when installed in both locations"
}

# --- Test 5: resolve fails clearly when installed in neither location ---
test_resolve_neither() {
  local case_dir="${TMP_ROOT}/case5"
  local user_dir="${case_dir}/user_apps"
  local sys_dir="${case_dir}/sys_apps"
  mkdir -p "$user_dir" "$sys_dir"

  local stderr_file="${case_dir}/stderr.log"
  local rc=0
  "$UPDATE_SCRIPT" resolve \
    --install-dir "$user_dir" \
    --install-dir-explicit 0 \
    --user-apps-dir "$user_dir" \
    --system-apps-dir "$sys_dir" >"${case_dir}/stdout.log" 2>"$stderr_file" || rc=$?

  assert_eq "1" "$rc" "resolve neither exits 1"
  local err_text=""
  err_text="$(cat "$stderr_file")"
  assert_contains "$err_text" "make install" "neither install guidance"
  pass "resolve fails with first-time install guidance when missing everywhere"
}

# --- Test 6: apply replaces 0.1.0 -> 0.2.0 cleanly, calls lsregister, no leftovers ---
test_apply_clean_swap() {
  local case_dir="${TMP_ROOT}/case6"
  local src_dir="${case_dir}/src"
  local target_dir="${case_dir}/apps"
  local ls_log="${case_dir}/lsregister.log"
  local open_log="${case_dir}/open.log"
  local mock_ls="${case_dir}/mock-lsregister"
  local mock_open="${case_dir}/mock-open"

  mkdir -p "$src_dir" "$target_dir"
  make_mock_bundle "$target_dir" "0.1.0"
  make_mock_bundle "$src_dir" "0.2.0"
  make_mock_tool "$mock_ls" "$ls_log"
  make_mock_tool "$mock_open" "$open_log"

  local out=""
  out="$("$UPDATE_SCRIPT" apply \
    --bundle-id "dev.macsweep.test" \
    --source-app "${src_dir}/Mac Sweep.app" \
    --install-dir "$target_dir" \
    --relaunch 0 \
    --open-cmd "$mock_open" \
    --lsregister-cmd "$mock_ls" \
    --skip-osascript 1)"

  assert_contains "$out" "0.1.0 -> 0.2.0" "apply version report"
  local installed_ver=""
  installed_ver="$(read_version "${target_dir}/Mac Sweep.app")"
  assert_eq "0.2.0" "$installed_ver" "updated Info.plist version"

  local ls_calls=""
  ls_calls="$(cat "$ls_log")"
  assert_contains "$ls_calls" "-f ${target_dir}/Mac Sweep.app" "lsregister -f invocation"

  if [ -e "$open_log" ]; then
    fail "mock open should not be called when --relaunch 0"
  fi

  local leftovers=""
  leftovers="$(find "$target_dir" -maxdepth 1 -name '.Mac Sweep.app.*')"
  assert_eq "" "$leftovers" "no leftover staging or backup directories"

  pass "apply cleanly swaps 0.1.0 -> 0.2.0 and refreshes LaunchServices"
}

# --- Test 7: apply stops live running mock process before replacing bundle ---
test_apply_stops_running_process() {
  local case_dir="${TMP_ROOT}/case7"
  local src_dir="${case_dir}/src"
  local target_dir="${case_dir}/apps"
  local mock_ls="${case_dir}/mock-lsregister"
  local mock_open="${case_dir}/mock-open"

  mkdir -p "$src_dir" "$target_dir"
  make_mock_bundle "$target_dir" "0.1.0"
  make_mock_bundle "$src_dir" "0.2.0"
  make_mock_tool "$mock_ls" "${case_dir}/ls.log"
  make_mock_tool "$mock_open" "${case_dir}/open.log"

  "${target_dir}/Mac Sweep.app/Contents/MacOS/mac-sweep" --sleep &
  local running_pid=$!
  MOCK_PIDS="${MOCK_PIDS} ${running_pid}"
  sleep 0.3

  if ! kill -0 "$running_pid" 2>/dev/null; then
    fail "mock running process failed to start"
  fi

  local out=""
  out="$("$UPDATE_SCRIPT" apply \
    --bundle-id "dev.macsweep.test" \
    --source-app "${src_dir}/Mac Sweep.app" \
    --install-dir "$target_dir" \
    --relaunch 0 \
    --open-cmd "$mock_open" \
    --lsregister-cmd "$mock_ls" \
    --skip-osascript 1 \
    --quit-timeout 3)"

  assert_contains "$out" "Stopping running Mac Sweep process(es)" "stopped running process message"

  if kill -0 "$running_pid" 2>/dev/null; then
    fail "running mock process PID ${running_pid} is still alive after apply"
  fi

  local installed_ver=""
  installed_ver="$(read_version "${target_dir}/Mac Sweep.app")"
  assert_eq "0.2.0" "$installed_ver" "updated version after stopping running process"

  pass "apply stops live running process before replacing bundle"
}

# --- Test 8: apply preserves 0.1.0 on invalid source & honors --relaunch 1 ---
test_apply_failure_and_relaunch() {
  local case_dir="${TMP_ROOT}/case8"
  local bad_src="${case_dir}/bad_src"
  local good_src="${case_dir}/good_src"
  local target_dir="${case_dir}/apps"
  local open_log="${case_dir}/open.log"
  local mock_ls="${case_dir}/mock-lsregister"
  local mock_open="${case_dir}/mock-open"

  mkdir -p "$bad_src" "$good_src" "$target_dir"
  make_mock_bundle "$target_dir" "0.1.0"
  make_mock_bundle "$bad_src" "0.9.9" "no-exec"
  make_mock_bundle "$good_src" "0.2.0"
  make_mock_tool "$mock_ls" "${case_dir}/ls.log"
  make_mock_tool "$mock_open" "$open_log"

  local rc=0
  "$UPDATE_SCRIPT" apply \
    --bundle-id "dev.macsweep.test" \
    --source-app "${bad_src}/Mac Sweep.app" \
    --install-dir "$target_dir" \
    --relaunch 0 \
    --open-cmd "$mock_open" \
    --lsregister-cmd "$mock_ls" \
    --skip-osascript 1 >"${case_dir}/out1.log" 2>"${case_dir}/err1.log" || rc=$?

  assert_eq "1" "$rc" "invalid source bundle exits 1"
  local preserved_ver=""
  preserved_ver="$(read_version "${target_dir}/Mac Sweep.app")"
  assert_eq "0.1.0" "$preserved_ver" "original bundle preserved after invalid source"

  "$UPDATE_SCRIPT" apply \
    --bundle-id "dev.macsweep.test" \
    --source-app "${good_src}/Mac Sweep.app" \
    --install-dir "$target_dir" \
    --relaunch 1 \
    --open-cmd "$mock_open" \
    --lsregister-cmd "$mock_ls" \
    --skip-osascript 1 >"${case_dir}/out2.log"

  local open_calls=""
  open_calls="$(cat "$open_log")"
  assert_eq "${target_dir}/Mac Sweep.app" "$open_calls" "mock open invoked with updated bundle when --relaunch 1"

  pass "apply preserves existing bundle on invalid source and honors --relaunch 1"
}

main() {
  test_resolve_explicit_present
  test_resolve_explicit_missing_with_hint
  test_resolve_autodetect_single
  test_resolve_dual_ambiguous
  test_resolve_neither
  test_apply_clean_swap
  test_apply_stops_running_process
  test_apply_failure_and_relaunch

  echo ""
  echo "Summary: ${PASS_COUNT} passed, ${FAIL_COUNT} failed"
  if [ "$FAIL_COUNT" -ne 0 ]; then
    exit 1
  fi
}

main
