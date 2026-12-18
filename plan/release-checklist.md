# Open-source readiness checklist

Complete before the first public push. Part of the plan ([CONTEXT.md](CONTEXT.md)); section numbers (§) are kept from the former single PLAN.md.

## 11. Open-source readiness checklist (complete before the first public push)

- [x] License: **Apache-2.0** (`LICENSE` present). `NOTICE` added (holder "The Afterparty authors", **owner to confirm**), `license` field in all 23 package.json files. Dependency audit: [license-audit.md](license-audit.md) (no GPL/AGPL; one LGPL shared library through `sharp`, flagged).
- [ ] Name check: npm scope, GitHub org, domain, trademark search. Do not use other products' names in mode names or UI (comparisons in docs are fine).
- [x] `assets/CREDITS.md` complete; every third-party asset has its LICENSE file in `assets/third-party/<source>/`.
- [x] Example content is self-made (T0.5), not someone else's slides.
- [x] `README.md` (quick start, screenshots), `CONTRIBUTING.md` (how to add a mode: points to the `new-game-mode` skill and docs), `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1), `SECURITY.md` (how to report vulnerabilities). **Open for the owner:** a contact address in CODE_OF_CONDUCT.md and the repository URL in `.github/ISSUE_TEMPLATE/config.yml` (`OWNER/REPO`).
- [x] CI (GitHub Actions, `.github/workflows/ci.yml`, not run on GitHub yet): `pnpm check`, build, the playtest on the example pack.
- [x] No secrets in the tree (scan 2026-12-17: only fake `sk-ant-...` test fixtures) and `.env.example` documents the variables. No git history exists yet; **re-scan before the first push**. `.devcontainer/` names a private Azure endpoint (`ANTHROPIC_FOUNDRY_BASE_URL`, `firewall-common.sh`): not a secret, but decide whether the devcontainer is published.
- [x] Issue templates: bug, new mode proposal, translation.
- [x] Privacy note in the README: what is stored (nicknames, answers; no IP addresses), where, and for how long.
