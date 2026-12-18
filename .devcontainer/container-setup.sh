#!/usr/bin/env bash
set -euo pipefail
/usr/local/bin/init-firewall.sh
# Named volumes are created root-owned; hand the agent state dirs to node.
for d in /commandhistory /home/node/.claude /home/node/.config/opencode \
         /home/node/.local/share/opencode /home/node/.pi /home/node/.t3 /home/node/.hermes; do
  [ -d "$d" ] && chown -R node:node "$d"
done
exit 0
