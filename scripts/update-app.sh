#!/usr/bin/env bash
set -euo pipefail

# Helper script for safely updating an existing local Mac Sweep.app installation.
# Compatible with macOS Bash 3.2.

usage() {
  cat <<'EOF' >&2
Usage:
  scripts/update-app.sh resolve [options]
  scripts/update-app.sh apply [options]
EOF
}

normalize_dir() {
  local dir="$1"
  if [ "$dir" = "/" ]; then
    printf '%s\n' "/"
    return 0
  fi
  while [ "${dir%/}" != "$dir" ]; do
    dir="${dir%/}"
  done
  printf '%s\n' "$dir"
}

read_bundle_version() {
  local app_path="$1"
  local plist="${app_path}/Contents/Info.plist"
  local version=""
  if [ -f "$plist" ] && [ -x /usr/libexec/PlistBuddy ]; then
    version="$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$plist" 2>/dev/null || true)"
  fi
  if [ -z "$version" ]; then
    version="unknown"
  fi
  printf '%s\n' "$version"
}

find_running_pids() {
  local target_exec="$1"
  ps -axo pid=,args= 2>/dev/null | TARGET_EXEC="$target_exec" awk -v self="$$" '
    BEGIN {
      target = ENVIRON["TARGET_EXEC"]
    }
    {
      pid = $1
      sub(/^[[:space:]]*[0-9]+[[:space:]]+/, "", $0)
      if (pid != self && index($0, target) > 0 && index($0, "update-app.sh") == 0) {
        print pid
      }
    }
  '
}

wait_for_exit() {
  local target_exec="$1"
  local timeout_secs="$2"
  local max_checks=$((timeout_secs * 4))
  local i=0
  local pids=""

  if [ "$max_checks" -lt 1 ]; then
    max_checks=1
  fi

  while [ "$i" -lt "$max_checks" ]; do
    pids="$(find_running_pids "$target_exec" || true)"
    if [ -z "$pids" ]; then
      return 0
    fi
    sleep 0.25
    i=$((i + 1))
  done

  pids="$(find_running_pids "$target_exec" || true)"
  if [ -z "$pids" ]; then
    return 0
  fi
  return 1
}

stop_running_app() {
  local target_exec="$1"
  local bundle_id="$2"
  local skip_osascript="$3"
  local quit_timeout="$4"
  local pids=""
  local pid=""

  pids="$(find_running_pids "$target_exec" || true)"
  if [ -z "$pids" ]; then
    return 0
  fi

  echo "Stopping running Mac Sweep process(es)..."

  if [ "$skip_osascript" != "1" ] && [ -n "$bundle_id" ] && command -v osascript >/dev/null 2>&1; then
    osascript -e "if application id \"${bundle_id}\" is running then tell application id \"${bundle_id}\" to quit" >/dev/null 2>&1 || true
    if wait_for_exit "$target_exec" "$quit_timeout"; then
      return 0
    fi
  fi

  pids="$(find_running_pids "$target_exec" || true)"
  if [ -n "$pids" ]; then
    for pid in $pids; do
      kill -TERM "$pid" 2>/dev/null || true
    done
    if wait_for_exit "$target_exec" "$quit_timeout"; then
      return 0
    fi
  fi

  pids="$(find_running_pids "$target_exec" || true)"
  if [ -n "$pids" ]; then
    echo "WARNING: Process did not exit after SIGTERM; sending SIGKILL..." >&2
    for pid in $pids; do
      kill -KILL "$pid" 2>/dev/null || true
    done
    if wait_for_exit "$target_exec" 2; then
      return 0
    fi
  fi

  pids="$(find_running_pids "$target_exec" || true)"
  if [ -n "$pids" ]; then
    echo "ERROR: Unable to stop running process(es) for '${target_exec}' (PIDs: ${pids})." >&2
    return 1
  fi

  return 0
}

cmd_resolve() {
  local app_name="Mac Sweep"
  local bin_name="mac-sweep"
  local install_dir="${HOME}/Applications"
  local install_dir_explicit="0"
  local user_apps_dir="${HOME}/Applications"
  local system_apps_dir="/Applications"

  while [ "$#" -gt 0 ]; do
    case "$1" in
      --app-name)
        app_name="${2:-}"
        shift 2
        ;;
      --bin-name)
        bin_name="${2:-}"
        shift 2
        ;;
      --install-dir)
        install_dir="${2:-}"
        shift 2
        ;;
      --install-dir-explicit)
        install_dir_explicit="${2:-}"
        shift 2
        ;;
      --user-apps-dir)
        user_apps_dir="${2:-}"
        shift 2
        ;;
      --system-apps-dir)
        system_apps_dir="${2:-}"
        shift 2
        ;;
      *)
        echo "ERROR: Unknown option for resolve: $1" >&2
        return 1
        ;;
    esac
  done

  install_dir="$(normalize_dir "$install_dir")"
  user_apps_dir="$(normalize_dir "$user_apps_dir")"
  system_apps_dir="$(normalize_dir "$system_apps_dir")"

  local target_dir=""
  local user_app="${user_apps_dir}/${app_name}.app"
  local system_app="${system_apps_dir}/${app_name}.app"

  if [ "$install_dir_explicit" = "1" ]; then
    if [ ! -d "${install_dir}/${app_name}.app" ]; then
      echo "ERROR: No existing installation found at '${install_dir}/${app_name}.app'." >&2
      if [ "$user_apps_dir" != "$install_dir" ] && [ -d "$user_app" ]; then
        echo "Hint: Found an existing installation at '${user_app}'. Run 'make update INSTALL_DIR=\"${user_apps_dir}\"' to update it." >&2
      elif [ "$system_apps_dir" != "$install_dir" ] && [ -d "$system_app" ]; then
        echo "Hint: Found an existing installation at '${system_app}'. Run 'make update INSTALL_DIR=\"${system_apps_dir}\"' to update it." >&2
      fi
      echo "To perform a first-time install instead, run: make install INSTALL_DIR='${install_dir}'" >&2
      return 1
    fi
    target_dir="$install_dir"
  else
    local user_exists=0
    local system_exists=0
    [ -d "$user_app" ] && user_exists=1
    if [ "$system_apps_dir" != "$user_apps_dir" ] && [ -d "$system_app" ]; then
      system_exists=1
    fi

    if [ "$user_exists" = "1" ] && [ "$system_exists" = "1" ]; then
      echo "ERROR: Multiple existing installations of '${app_name}.app' found:" >&2
      echo "  - ${user_app}" >&2
      echo "  - ${system_app}" >&2
      echo "Please disambiguate by passing INSTALL_DIR explicitly:" >&2
      echo "  make update INSTALL_DIR=\"${user_apps_dir}\"" >&2
      echo "  make update INSTALL_DIR=\"${system_apps_dir}\"" >&2
      return 1
    fi

    if [ "$user_exists" = "0" ] && [ "$system_exists" = "0" ]; then
      echo "ERROR: No existing installation of '${app_name}.app' found in '${user_apps_dir}' or '${system_apps_dir}'." >&2
      echo "Run 'make install' (or 'make install INSTALL_DIR=/Applications') for a first-time install, or pass INSTALL_DIR=<dir>." >&2
      return 1
    fi

    if [ "$user_exists" = "1" ]; then
      target_dir="$user_apps_dir"
    else
      target_dir="$system_apps_dir"
    fi
  fi

  local target_app="${target_dir}/${app_name}.app"
  if [ ! -w "$target_dir" ] || [ ! -w "$target_app" ]; then
    echo "ERROR: Target installation is not writable: '${target_app}' (parent: '${target_dir}')." >&2
    echo "Do not run 'sudo make update', as that would build project artifacts as root." >&2
    echo "Check directory/bundle ownership or install into '${user_apps_dir}'." >&2
    return 1
  fi

  printf '%s\n' "$target_dir"
}

STAGING_APP=""
BACKUP_APP=""
TARGET_APP_FOR_TRAP=""
SWAPPED_TO_BACKUP=0

cleanup_swap() {
  if [ "$SWAPPED_TO_BACKUP" = "1" ] && [ -n "$TARGET_APP_FOR_TRAP" ] && [ ! -d "$TARGET_APP_FOR_TRAP" ] && [ -n "$BACKUP_APP" ] && [ -d "$BACKUP_APP" ]; then
    echo "Restoring previous bundle from backup..." >&2
    mv "$BACKUP_APP" "$TARGET_APP_FOR_TRAP" 2>/dev/null || true
  fi
  if [ -n "$STAGING_APP" ] && [ -d "$STAGING_APP" ]; then
    rm -rf "$STAGING_APP" 2>/dev/null || true
  fi
}

cmd_apply() {
  local app_name="Mac Sweep"
  local bin_name="mac-sweep"
  local bundle_id="dev.macsweep.desktop"
  local source_app=""
  local install_dir=""
  local relaunch="0"
  local open_cmd="open"
  local lsregister_cmd="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
  local skip_osascript="0"
  local quit_timeout="5"

  while [ "$#" -gt 0 ]; do
    case "$1" in
      --app-name)
        app_name="${2:-}"
        shift 2
        ;;
      --bin-name)
        bin_name="${2:-}"
        shift 2
        ;;
      --bundle-id)
        bundle_id="${2:-}"
        shift 2
        ;;
      --source-app)
        source_app="${2:-}"
        shift 2
        ;;
      --install-dir)
        install_dir="${2:-}"
        shift 2
        ;;
      --relaunch)
        relaunch="${2:-}"
        shift 2
        ;;
      --open-cmd)
        open_cmd="${2:-}"
        shift 2
        ;;
      --lsregister-cmd)
        lsregister_cmd="${2:-}"
        shift 2
        ;;
      --skip-osascript)
        skip_osascript="${2:-}"
        shift 2
        ;;
      --quit-timeout)
        quit_timeout="${2:-}"
        shift 2
        ;;
      *)
        echo "ERROR: Unknown option for apply: $1" >&2
        return 1
        ;;
    esac
  done

  if [ -z "$source_app" ] || [ -z "$install_dir" ]; then
    echo "ERROR: --source-app and --install-dir are required for apply." >&2
    return 1
  fi

  install_dir="$(normalize_dir "$install_dir")"
  local target_app="${install_dir}/${app_name}.app"
  local target_exec="${target_app}/Contents/MacOS/${bin_name}"
  local staging_app="${install_dir}/.${app_name}.app.new.$$"
  local backup_app="${install_dir}/.${app_name}.app.bak.$$"

  if [ ! -d "$target_app" ]; then
    echo "ERROR: Target bundle does not exist at '${target_app}'." >&2
    return 1
  fi

  if [ ! -d "$source_app" ] || [ ! -f "${source_app}/Contents/Info.plist" ] || [ ! -x "${source_app}/Contents/MacOS/${bin_name}" ]; then
    echo "ERROR: Invalid source bundle at '${source_app}' (missing Info.plist or executable Contents/MacOS/${bin_name})." >&2
    return 1
  fi

  local prev_version=""
  local new_version=""
  prev_version="$(read_bundle_version "$target_app")"
  new_version="$(read_bundle_version "$source_app")"

  stop_running_app "$target_exec" "$bundle_id" "$skip_osascript" "$quit_timeout"

  STAGING_APP="$staging_app"
  BACKUP_APP="$backup_app"
  TARGET_APP_FOR_TRAP="$target_app"
  SWAPPED_TO_BACKUP=0
  trap cleanup_swap EXIT

  rm -rf "$staging_app"
  rm -rf "$backup_app"

  ditto "$source_app" "$staging_app"
  xattr -dr com.apple.quarantine "$staging_app" 2>/dev/null || true

  if [ ! -x "${staging_app}/Contents/MacOS/${bin_name}" ]; then
    echo "ERROR: Staged bundle missing executable at '${staging_app}/Contents/MacOS/${bin_name}'." >&2
    return 1
  fi

  mv "$target_app" "$backup_app"
  SWAPPED_TO_BACKUP=1

  mv "$staging_app" "$target_app"
  SWAPPED_TO_BACKUP=0

  rm -rf "$backup_app"

  if [ -n "$lsregister_cmd" ] && [ -x "$lsregister_cmd" ]; then
    "$lsregister_cmd" -f "$target_app" >/dev/null 2>&1 || true
  fi

  if [ ! -x "$target_exec" ]; then
    echo "ERROR: Updated bundle is missing executable at '${target_exec}'." >&2
    return 1
  fi

  local installed_version=""
  installed_version="$(read_bundle_version "$target_app")"
  if [ "$installed_version" != "$new_version" ]; then
    echo "ERROR: Version mismatch after update (expected '${new_version}', found '${installed_version}')." >&2
    return 1
  fi

  echo ""
  echo "Updated ${app_name}.app successfully:"
  echo "  Location : ${target_app}"
  echo "  Version  : ${prev_version} -> ${installed_version}"
  echo "Note: Local builds are ad-hoc signed; if Full Disk Access was previously granted,"
  echo "      you may need to re-toggle ${app_name} in System Settings > Privacy & Security > Full Disk Access."

  if [ "$relaunch" = "1" ]; then
    echo "Relaunching: ${target_app}"
    "$open_cmd" "$target_app"
  else
    echo "Launch with: open \"${target_app}\" (or re-run with RELAUNCH=1 make update)"
  fi
}

main() {
  if [ "$#" -lt 1 ]; then
    usage
    return 1
  fi

  local subcommand="$1"
  shift

  case "$subcommand" in
    resolve)
      cmd_resolve "$@"
      ;;
    apply)
      cmd_apply "$@"
      ;;
    -h|--help)
      usage
      ;;
    *)
      echo "ERROR: Unknown subcommand '${subcommand}'." >&2
      usage
      return 1
      ;;
  esac
}

main "$@"
