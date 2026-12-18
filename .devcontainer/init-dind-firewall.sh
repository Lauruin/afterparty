#!/bin/bash
# Egress allowlist for the Docker sidecar: covers dockerd itself (pulls/pushes)
# and every nested container (via DOCKER-USER). Run AFTER dockerd is up.
set -euo pipefail

source /usr/local/bin/firewall-common.sh

ALLOW_SET=allowed4
DNS_IP=172.17.0.1      # docker0 gateway; must match dockerd --dns in docker-compose.yml
DNS_UPSTREAM=127.0.0.11
DNSMASQ_CONF=/etc/dnsmasq-allowlist.conf

fetch_github_cidrs
build_host_list registry-1.docker.io auth.docker.io production.cloudflare.docker.com ghcr.io

# Periodic re-resolution (called from dind-entrypoint.sh); rules are untouched.
if [ "${1:-}" = refresh ]; then
  ipset_add_hosts "$ALLOW_SET"
  exit 0
fi

WAN_IF="$(ip route show default | awk '{print $5; exit}')"
[ -n "$WAN_IF" ] || { echo "firewall: no default interface" >&2; exit 1; }


ipset_create "$ALLOW_SET"
ipset_add_hosts "$ALLOW_SET"

# --- DNS forwarder for nested containers: allowlisted names only ---
ip -4 addr show dev docker0 | grep -q "inet $DNS_IP/" \
  || { echo "firewall: docker0 is not $DNS_IP; adjust --dns and DNS_IP" >&2; exit 1; }
write_dnsmasq_conf "$DNSMASQ_CONF" "$DNS_IP" "$ALLOW_SET" "$DNS_UPSTREAM"
pkill -x dnsmasq 2>/dev/null || true
dnsmasq --conf-file="$DNSMASQ_CONF"

# --- dockerd's own traffic (OUTPUT) ---
iptables -P OUTPUT DROP
iptables -F OUTPUT
iptables -A OUTPUT -o lo -j ACCEPT
iptables -A OUTPUT -o docker0 -j ACCEPT          # docker-proxy -> nested containers
iptables -A OUTPUT -o 'br-+' -j ACCEPT
iptables -A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A OUTPUT -p udp --dport 53 -j ACCEPT
iptables -A OUTPUT -p tcp --dport 53 -j ACCEPT
iptables -A OUTPUT -m set --match-set "$ALLOW_SET" dst -p tcp -j ACCEPT

# Pull-through registry mirror (compose service on this network), opt-in via
# REGISTRY_MIRROR_PORT. Docker Hub's IP pool rotates, so per-IP rules built from a single
# `dig` go stale; the mirror does the Hub fetching instead. Allowed here (dockerd's own
# OUTPUT) but NOT in DOCKER-USER, so nested containers cannot reach it. Allowed by subnet,
# not IP, so recreating the mirror (new container IP) doesn't break pulls.
MIRROR_PORT="${REGISTRY_MIRROR_PORT:-}"
if [ -n "$MIRROR_PORT" ]; then
  [[ "$MIRROR_PORT" =~ ^[0-9]+$ ]] || { echo "firewall: bad REGISTRY_MIRROR_PORT: $MIRROR_PORT" >&2; exit 1; }
  LOCAL_NET="$(ip -4 -o route show dev "$WAN_IF" scope link | awk '{print $1; exit}')"
  [ -n "$LOCAL_NET" ] || { echo "firewall: no local subnet on $WAN_IF for registry mirror" >&2; exit 1; }
  iptables -A OUTPUT -p tcp -d "$LOCAL_NET" --dport "$MIRROR_PORT" -j ACCEPT
fi

# --- nested containers -> sidecar itself (INPUT): only DNS to the forwarder ---
iptables -F INPUT
iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
for proto in udp tcp; do
  iptables -A INPUT -i docker0 -d "$DNS_IP" -p "$proto" --dport 53 -j ACCEPT
  iptables -A INPUT -i 'br-+' -d "$DNS_IP" -p "$proto" --dport 53 -j ACCEPT
done
iptables -A INPUT -i docker0 -j DROP
iptables -A INPUT -i 'br-+' -j DROP

# --- nested containers (FORWARD, via DOCKER-USER; RETURN = let Docker's rules decide) ---
iptables -N DOCKER-USER 2>/dev/null || true
iptables -F DOCKER-USER
iptables -A DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
iptables -A DOCKER-USER -i "$WAN_IF" -j RETURN                          # inbound to published ports
iptables -A DOCKER-USER -i docker0 -o docker0 -j RETURN                 # container <-> container
iptables -A DOCKER-USER -i 'br-+' -o 'br-+' -j RETURN
iptables -A DOCKER-USER -m set --match-set "$ALLOW_SET" dst -p tcp -j RETURN
iptables -A DOCKER-USER -j DROP

# IPv6: best effort lockdown
if ip6tables -L -n >/dev/null 2>&1; then
  ip6tables -P OUTPUT DROP; ip6tables -P FORWARD DROP
  ip6tables -F OUTPUT
  ip6tables -A OUTPUT -o lo -j ACCEPT
  ip6tables -A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
fi

echo "dind firewall up (${#HOSTS[@]} hosts, $CIDR_COUNT GitHub ranges${MIRROR_PORT:+, registry mirror :$MIRROR_PORT})"
