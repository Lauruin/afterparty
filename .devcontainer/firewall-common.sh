#!/bin/bash
# Sourced by init-firewall.sh (dev container) and init-dind-firewall.sh (sidecar).

EXTRA_HOSTS_FILE="${EXTRA_HOSTS_FILE:-/workspace/.devcontainer/extra-hosts.txt}"

DEFAULT_HOSTS=(
  schulungen-resource.services.ai.azure.com
  api.anthropic.com
  console.anthropic.com
  statsig.anthropic.com
  sentry.io
  registry.npmjs.org
  github.com
  api.github.com
  codeload.github.com
  objects.githubusercontent.com
  raw.githubusercontent.com
  marketplace.visualstudio.com
  update.code.visualstudio.com
)

GITHUB_CIDRS=""
HOSTS=()
CIDR_COUNT=0

# Call BEFORE changing any rules.
fetch_github_cidrs() {
  GITHUB_CIDRS="$(curl -fsS --max-time 10 https://api.github.com/meta 2>/dev/null \
    | jq -r '(.web + .api + .git)[]' 2>/dev/null \
    | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+/[0-9]+$' | sort -u || true)"
}

# build_host_list [extra-default-hosts...]; also reads $EXTRA_HOSTS_FILE
build_host_list() {
  HOSTS=("${DEFAULT_HOSTS[@]}" "$@")
  [ -r "$EXTRA_HOSTS_FILE" ] || return 0
  local line
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%%#*}"
    line="$(echo "$line" | tr -d '[:space:]')"
    [ -z "$line" ] && continue
    if [[ "$line" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]]; then
      HOSTS+=("$line")
    else
      echo "firewall: ignoring invalid host in $EXTRA_HOSTS_FILE: $line" >&2
    fi
  done < "$EXTRA_HOSTS_FILE"
}

# allow_hosts <chain> <verdict>: add tcp rules for every allowlisted IP/CIDR.
allow_hosts() {
  local chain="$1" verdict="$2" host ips ip cidr
  CIDR_COUNT=0
  for host in "${HOSTS[@]}"; do
    ips="$(dig +short A "$host" | grep -E '^[0-9.]+$' || true)"
    if [ -z "$ips" ]; then
      echo "firewall: WARNING could not resolve $host" >&2
      continue
    fi
    for ip in $ips; do
      iptables -A "$chain" -p tcp -d "$ip" -j "$verdict"
    done
  done
  for cidr in $GITHUB_CIDRS; do
    iptables -A "$chain" -p tcp -d "$cidr" -j "$verdict"
    CIDR_COUNT=$((CIDR_COUNT + 1))
  done
  if [ "$CIDR_COUNT" -eq 0 ]; then
    echo "firewall: WARNING could not fetch GitHub IP ranges; relying on hostname resolution" >&2
  fi
}

# --- ipset-based allowlist (sidecar) ---
# ipset_create <set>: hash:net set whose entries expire unless refreshed.
ipset_create() {
  ipset create "$1" hash:net timeout 3600 -exist
}

# ipset_add_hosts <set>: (re-)resolve every allowlisted host into the set, plus GitHub CIDRs.
ipset_add_hosts() {
  local set="$1" host ip cidr
  for host in "${HOSTS[@]}"; do
    for ip in $(dig +short +time=3 +tries=1 A "$host" | grep -E '^[0-9.]+$' || true); do
      ipset add "$set" "$ip" timeout 3600 -exist
    done
  done
  for cidr in $GITHUB_CIDRS; do
    ipset add "$set" "$cidr" timeout 0 -exist
    CIDR_COUNT=$((CIDR_COUNT + 1))
  done
}

# write_dnsmasq_conf <file> <listen-ip> <set> <upstream>: answer ONLY allowlisted names
# (and their subdomains) via <upstream>; everything else gets REFUSED. Resolved IPs are
# added to <set> by dnsmasq itself, so rotating CDN IPs are allowed as they are looked up.
write_dnsmasq_conf() {
  local file="$1" listen="$2" set="$3" upstream="$4" host
  {
    echo "listen-address=$listen"
    echo "bind-interfaces"
    echo "no-resolv"
    echo "no-hosts"
    echo "filter-AAAA"
    echo "cache-size=1000"
    for host in "${HOSTS[@]}"; do
      echo "server=/$host/$upstream"
      echo "ipset=/$host/$set"
    done
  } > "$file"
}
