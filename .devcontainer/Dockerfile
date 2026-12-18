FROM node:22-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
      iptables ipset dnsutils sudo curl ca-certificates git jq less procps \
      ripgrep fzf gnupg build-essential python3 python3-pip python3-venv libatomic1 \
 && rm -rf /var/lib/apt/lists/*

# Docker CLI + compose plugin only; the daemon lives in the 'dind' sidecar (DOCKER_HOST).
RUN set -eux; \
    install -m 0755 -d /etc/apt/keyrings; \
    curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc; \
    chmod a+r /etc/apt/keyrings/docker.asc; \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian bookworm stable" \
      > /etc/apt/sources.list.d/docker.list; \
    apt-get update; \
    apt-get install -y --no-install-recommends docker-ce-cli docker-compose-plugin; \
    rm -rf /var/lib/apt/lists/*; \
    docker --version; docker compose version

# ---------------------------------------------------------------------------------------------
# Agent CLIs. Claude Code is always installed; the rest are switchable (1 = install, 0 = skip)
# via .devcontainer/.env (see .env.example) or by editing the defaults here.
# Unpinned on purpose (always current). Docker caches this layer, so rebuild WITHOUT cache to
# update. To pin one, set its *_VERSION to a version. Note: an unpinned install is a supply-chain
# path into a container holding API keys.
# ---------------------------------------------------------------------------------------------
ARG CLAUDE_VERSION=latest
ARG INSTALL_OPENCODE=1
ARG INSTALL_PI=1
ARG INSTALL_T3=1
ARG OPENCODE_VERSION=latest
ARG PI_VERSION=latest
ARG T3_VERSION=latest
RUN set -eux; \
    pkgs="@anthropic-ai/claude-code@${CLAUDE_VERSION}"; \
    if [ "$INSTALL_OPENCODE" = 1 ]; then pkgs="$pkgs opencode-ai@${OPENCODE_VERSION}"; fi; \
    if [ "$INSTALL_PI" = 1 ]; then pkgs="$pkgs @mariozechner/pi-coding-agent@${PI_VERSION}"; fi; \
    if [ "$INSTALL_T3" = 1 ]; then pkgs="$pkgs t3@${T3_VERSION}"; fi; \
    npm install -g $pkgs; \
    corepack enable

COPY firewall-common.sh init-firewall.sh container-setup.sh /usr/local/bin/
RUN chmod 0755 /usr/local/bin/firewall-common.sh /usr/local/bin/init-firewall.sh /usr/local/bin/container-setup.sh

# Scope sudo to one script instead of NOPASSWD:ALL.
RUN printf 'node ALL=(root) NOPASSWD: /usr/local/bin/container-setup.sh\n' \
      > /etc/sudoers.d/container-setup \
 && chmod 0440 /etc/sudoers.d/container-setup && visudo -c

RUN mkdir -p /commandhistory /home/node/.claude /home/node/.config/opencode \
             /home/node/.local/share/opencode /home/node/.pi /home/node/.t3 \
 && touch /commandhistory/.bash_history \
 && chown -R node:node /commandhistory /home/node

# System libraries for Playwright's Chromium (libs only: projects pin their own Playwright
# version and provide the browser cache themselves, e.g. <project>/.playwright-browsers).
# apt is blocked by the firewall at runtime, so this has to happen at build time.
RUN apt-get update && apt-get install -y --no-install-recommends \
      libnspr4 libnss3 libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0 libdbus-1-3 \
      libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxkbcommon0 \
      libasound2 fonts-liberation \
 && rm -rf /var/lib/apt/lists/*

USER node
WORKDIR /workspace

# ---------------------------------------------------------------------------------------------
# OPTIONAL: Hermes Agent (Nous Research). Set INSTALL_HERMES=0 to skip, or delete this block.
# Official installer, unpinned like the other agents: rebuild WITHOUT cache to refresh the image,
# or run `hermes update` inside the container. It installs into ~/.hermes, which is a named volume
# at runtime (Docker seeds it from this image once). If the build fails here, skip it with
# INSTALL_HERMES=0 and install by hand later. node has no sudo, so system deps (libatomic1) are
# installed in the apt step at the top.
# ---------------------------------------------------------------------------------------------
ARG INSTALL_HERMES=1
ARG HERMES_CHANNEL=stable
ENV PATH="/home/node/.local/bin:${PATH}"
RUN if [ "$INSTALL_HERMES" = 1 ]; then \
      curl -fsSL https://hermes-agent.nousresearch.com/install.sh \
        | bash -s -- --channel ${HERMES_CHANNEL} --non-interactive --skip-setup --skip-browser --skip-computer-use; \
    fi
