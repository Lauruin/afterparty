# devcontainer-base

A hardened devcontainer for agentic web development. One image with four agent
frontends, Docker-in-Docker for testing, and an egress firewall, so you can let an
agent work with broad permissions without giving it your whole machine.

| Tool         | Command    | What it is                                                                     |
| ------------ | ---------- | ------------------------------------------------------------------------------ |
| Claude Code  | `claude`   | Anthropic's CLI agent (via Azure Foundry or the Anthropic API)                 |
| OpenCode     | `opencode` | Open-source, provider-agnostic CLI agent                                       |
| Pi           | `pi`       | Minimal coding agent CLI                                                       |
| Hermes Agent | `hermes`   | Nous Research's self-improving agent: learns skills and memory across sessions |
| T3 Code      | `t3`       | GUI/web front end that drives Claude Code, OpenCode, Pi and others             |

All five install as `latest`. Docker caches that layer, so to update run _Dev Containers: Rebuild Container Without Cache_. To pin a tool, set its `ARG ..._VERSION` in `.devcontainer/Dockerfile`.

## Quick start

1. **Create a project from the template** (clone, don't copy in a file explorer):

   ```bash
   git clone <your-private-repo-url> my-new-project
   cd my-new-project
   rm -rf .git && git init        # start the project with its own history
   ```
2. **Set the host environment variables** (see [Configuration](#configuration)) in your shell profile, then restart VS Code so it sees them.
3. **Open the folder in VS Code** and run **Dev Containers: Reopen in Container**. The first build takes a few minutes.
4. **Log in once** inside the container, for each agent you want to use (see [Using the agents](#using-the-agents)).

Requirements on the host: Docker (or compatible) with Compose v2, and VS Code with the Dev Containers extension.

## Using the agents

Open a terminal in the container and run the one you want in your project folder:

```bash
claude              # Claude Code
opencode            # OpenCode
pi                  # Pi
hermes              # Hermes Agent
t3                  # starts the T3 Code server; open the URL it prints
```

- **Claude Code** is preconfigured for Azure Foundry (`CLAUDE_CODE_USE_FOUNDRY=1`) and uses
  your `claudeFRESH_foundrykey`. No login is needed. Models: Opus 5.5, Sonnet 5.5, Haiku 4.5.
- **OpenCode / Pi:** run `/connect` (OpenCode) or `/login` (Pi), or provide a provider key.
  Credentials persist in the shared `agent-*` volumes, so you only do this once for all projects.
- **Hermes Agent:** run `hermes setup` once to pick a provider and model (`hermes setup --portal` for
  Nous Portal; OpenRouter also works). `hermes doctor` diagnoses problems, `hermes update` updates it.
  Its memory and learned skills persist in the `agent-hermes-data` volume. `hermes migrate` can import
  from other agents' configs. Note: Hermes is not in T3 Code's built-in provider list.
- **T3 Code** doesn't ship a model. It drives the agents above, so they must be installed and
  signed in first. Run `t3` and open the printed URL. If VS Code doesn't forward the port
  automatically, forward it from the Ports tab.

## Skills

Installed automatically on first create:

- **`skill-creator`** (Claude Code plugin): build and test your own skills. Check with `claude plugin list`.
- **[`icm-architect`](https://github.com/RinDig/icm-architect)**: designs a process or existing folder into an
  ICM workspace (folder structure as agent architecture). Ask any agent e.g. _"ICM this repo"_ or _"build me a
  workspace for X"_. It's copied into `~/.claude/skills`, `~/.agents/skills` (Codex, Gemini CLI, OpenCode) and
  `~/.hermes/skills`.

Third-party skills are listed in `.devcontainer/install-skills.sh`, **pinned to a reviewed commit** because a
skill's instructions and scripts run with your keys in reach. To update one, read the upstream diff, then change
its SHA and re-run `.devcontainer/install-skills.sh`. To add another, add a `name|repo|commit` line.

## Testing

- **Docker-in-Docker:** `docker` and `docker compose` work as usual (`DOCKER_HOST=tcp://dind:2375`).
  Images pulled from Docker Hub go through a local pull-through cache. Ports published by nested
  containers appear on the host at `127.0.0.1:<port>` within `DIND_PORT_RANGE` (default `31040-31059`).
- **Playwright:** the system libraries are preinstalled. Install Playwright and its browsers per
  project (`npm i -D @playwright/test`), and keep the browser cache inside the project, e.g.
  `PLAYWRIGHT_BROWSERS_PATH=.playwright-browsers`. Downloads from some CDNs are blocked by the
  firewall; allow the host in `extra-hosts.txt` or use a bundled Chromium.

## Configuration

### Host environment variables

| Variable                 | Purpose                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| `claudeFRESH_foundrykey` | Azure Foundry API key for Claude Code                                                     |
| `OPENCODE_GITLAB_TOKEN`  | Currently disabled (commented out in `devcontainer.json`); would be exposed as `GH_TOKEN` |
| `ANTHROPIC_API_KEY`      | Anthropic API key (optional if using Foundry)                                             |
| `CLOUD_ML_REGION`        | Region for Vertex-style providers                                                         |

Unset variables are simply empty inside the container.

### Choosing which agents to install

Claude Code is always installed. OpenCode, Pi, T3 Code and Hermes are optional. Copy the example file and
set any of them to `0`, then rebuild:

```bash
cp .devcontainer/.env.example .devcontainer/.env
# edit INSTALL_OPENCODE / INSTALL_PI / INSTALL_T3 / INSTALL_HERMES
```

Other things to comment out or edit:

- **Hermes install:** the block is marked `OPTIONAL` in `.devcontainer/Dockerfile`. If the build fails there, set
  `INSTALL_HERMES=0`. The `agent-hermes-data` volume and Nous hosts in `extra-hosts.txt` are harmless if unused.
- **Skills:** comment lines out of the `SKILLS` list in `.devcontainer/install-skills.sh`, or remove directories
  from `TARGETS`. The `skill-creator` install is in `postCreateCommand` in `devcontainer.json`.
- **Versions:** each tool has a `*_VERSION` build arg in the Dockerfile. Set one to pin it.

### Firewall allowlist

Outbound traffic is blocked except for allowlisted hosts (GitHub, npm, Anthropic, your Foundry
endpoint, VS Code marketplace). To allow more, add hostnames to `.devcontainer/extra-hosts.txt`
(one per line) and restart the containers. If an agent or install fails with a timeout, a missing
host here is the usual cause. Package installs for system packages (`apt`) are blocked at runtime;
add them to the `Dockerfile` instead.

### Running several projects at once

Each project gets its own dind and registry mirror, but the published port range is shared. Give
each running project a different range in `.devcontainer/.env` (copy `.env.example`):

```
DIND_PORT_RANGE=31060-31079
```

### Shared vs. per-project state

Agent logins, config and shell history live in named volumes (`agent-claude-config`,
`agent-opencode-*`, `agent-pi-data`, `agent-t3-data`, `agent-hermes-data`, `agent-bashhistory`) shared by every project
from this template. Image layers (`dind-storage`) and the mirror cache are per project. To isolate
agent state per project, remove the `name:` lines under `volumes:` in `docker-compose.yml`.

## Layout

```
.devcontainer/
  devcontainer.json        VS Code config, env, extensions, plugin install
  docker-compose.yml       dev container + dind sidecar + registry mirror
  Dockerfile               dev image: Node 22, Python, Docker CLI, agent CLIs
  Dockerfile.dind          Docker daemon sidecar with its own firewall
  install-skills.sh        installs pinned third-party skills into each agent's skills dir
  container-setup.sh       runs the firewall and fixes volume ownership on every start
  firewall-common.sh       default allowlist and helpers
  init-firewall.sh         dev container firewall
  init-dind-firewall.sh    sidecar firewall and allowlist DNS
  extra-hosts.txt          your additional allowed hosts
  .env.example             copy to .env: which agents to install, port range
```

## Troubleshooting

- **Container fails with `firewall: no default interface` or `address already in use`:** a host
  port is taken (often by another VS Code window) and the half-started container was reused. Close
  other windows, `docker rm -f` the stale `dev`/`dind` containers, and reopen.
- **Files owned by root on the host:** shouldn't happen, since the container runs as `node` with
  `updateRemoteUserUID`. If it does, run `sudo chown -R $USER:$USER .` on the host.
- **A tool can't reach its API:** add the host to `extra-hosts.txt` and restart.
- **Get newer agent versions:** _Dev Containers: Rebuild Container Without Cache_ (a normal rebuild reuses the cached install layer).
