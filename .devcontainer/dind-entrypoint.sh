#!/bin/sh
set -eu

dockerd-entrypoint.sh "$@" &
DPID=$!

until docker info >/dev/null 2>&1; do
  kill -0 "$DPID" 2>/dev/null || exit 1
  sleep 1
done

/usr/local/bin/init-dind-firewall.sh
touch /run/firewall-ready

# CDN/Cloudflare IPs rotate: keep dockerd's own allowlist fresh (nested containers are
# also fed by dnsmasq on every lookup).
(while sleep 60; do /usr/local/bin/init-dind-firewall.sh refresh || true; done) &

wait "$DPID"
