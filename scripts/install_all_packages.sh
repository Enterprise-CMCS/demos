#!/usr/bin/env bash

set -uo pipefail

readonly MAX_ATTEMPTS=3
readonly RETRY_DELAY_SECONDS=2

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
readonly SCRIPT_DIR
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"
readonly REPO_ROOT

usage() {
  cat <<'EOF'
Usage: scripts/install_all_packages.sh [--include-client-server]

Installs every package directly under lambdas/ with npm ci. Each failed install
is attempted up to three times. Use --include-client-server to also install the
client and server packages.
EOF
}

install_package() {
  local package_dir="$1"
  local package_name="${package_dir#"${REPO_ROOT}/"}"
  local attempt

  for ((attempt = 1; attempt <= MAX_ATTEMPTS; attempt++)); do
    printf 'Installing %s (attempt %d/%d)...\n' \
      "${package_name}" "${attempt}" "${MAX_ATTEMPTS}"

    if (cd -- "${package_dir}" && npm ci); then
      printf 'Installed %s.\n' "${package_name}"
      return 0
    fi

    if ((attempt < MAX_ATTEMPTS)); then
      printf 'Install failed for %s; retrying in %d seconds.\n' \
        "${package_name}" "${RETRY_DELAY_SECONDS}" >&2
      sleep "${RETRY_DELAY_SECONDS}"
    fi
  done

  printf 'ERROR: Failed to install %s after %d attempts.\n' \
    "${package_name}" "${MAX_ATTEMPTS}" >&2
  return 1
}

main() {
  local include_client_server=false
  local package_json
  local package_dir
  local package_name
  local installed_count=0
  local -a package_jsons
  local -a failed_packages=()

  case "${1:-}" in
    "") ;;
    --include-client-server) include_client_server=true ;;
    -h|--help)
      usage
      return 0
      ;;
    *)
      printf 'ERROR: Unknown option: %s\n\n' "$1" >&2
      usage >&2
      return 2
      ;;
  esac

  if (($# > 1)); then
    printf 'ERROR: Expected at most one option.\n\n' >&2
    usage >&2
    return 2
  fi

  if ! command -v npm >/dev/null 2>&1; then
    printf 'ERROR: npm is required but was not found in PATH.\n' >&2
    return 1
  fi

  package_jsons=("${REPO_ROOT}"/lambdas/*/package.json)
  if [[ ! -e "${package_jsons[0]}" ]]; then
    printf 'ERROR: No Lambda packages found under %s/lambdas.\n' "${REPO_ROOT}" >&2
    return 1
  fi

  if [[ "${include_client_server}" == true ]]; then
    package_jsons+=(
      "${REPO_ROOT}/client/package.json"
      "${REPO_ROOT}/server/package.json"
    )
  fi

  for package_json in "${package_jsons[@]}"; do
    package_dir="$(dirname -- "${package_json}")"
    package_name="${package_dir#"${REPO_ROOT}/"}"

    if install_package "${package_dir}"; then
      installed_count=$((installed_count + 1))
    else
      failed_packages+=("${package_name}")
    fi
  done

  if ((${#failed_packages[@]} > 0)); then
    printf 'ERROR: %d package install(s) failed: %s\n' \
      "${#failed_packages[@]}" "${failed_packages[*]}" >&2
    return 1
  fi

  printf 'Successfully installed %d package(s).\n' "${installed_count}"
}

main "$@"
