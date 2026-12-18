#!/bin/bash
set -euo pipefail

source /usr/local/bin/firewall-common.sh

# Fetch before touching any rules (see firewall-common.sh).
fetch_github_cidrs

# flush (tolerate referenced user chains so set -e can't abort us)
iptables -F; iptables -X 2>/dev/null || true

iptables -P INPUT DROP; iptables -P FORWARD DROP; iptables -P OUTPUT DROP

# IPv6: close the bypass entirely
if ip6tables -L -n >/dev/null 2>&1; then
  ip6tables -F; ip6tables -X 2>/dev/null || true
  ip6tables -P INPUT DROP; ip6tables -P FORWARD DROP; ip6tables -P OUTPUT DROP
  ip6tables -A INPUT  -i lo -j ACCEPT
  ip6tables -A OUTPUT -o lo -j ACCEPT
  ip6tables -A INPUT  -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
  ip6tables -A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
  ip6tables -A OUTPUT -p udp --dport 53 -j ACCEPT
  ip6tables -A OUTPUT -p tcp --dport 53 -j ACCEPT
fi

# loopback + established
iptables -A INPUT  -i lo -j ACCEPT
iptables -A OUTPUT -o lo -j ACCEPT
iptables -A INPUT  -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT

# DNS (kept permissive, as in the original)
iptables -A OUTPUT -p udp --dport 53 -j ACCEPT
iptables -A OUTPUT -p tcp --dport 53 -j ACCEPT

# 'dind' = the Docker sidecar (all ports: daemon API + ports published by nested containers)
build_host_list dind
allow_hosts OUTPUT ACCEPT

echo "firewall up (${#HOSTS[@]} hosts, $CIDR_COUNT GitHub ranges)"
