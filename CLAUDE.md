# Orbit Engineering Instructions

## Mission
Orbit is an open-source, self-hosted deployment platform. Initial target:
- Domain: `vageesh.in`
- App namespace: `*.vageesh.in`
- Dashboard: `orbit.vageesh.in`
- VM: CloudPe
- IaC: Terraform
- DNS/edge: Cloudflare
- Connectivity: Cloudflare Tunnel
- Reverse proxy: Traefik
- Runtime: Docker
- Language: Go
- Development: NixOS / Nix flakes

The owner's Vercel portfolio is served at `vageesh.in` and `www` and must remain operational. Never assume or alter its DNS records. Never commit IP addresses or other infrastructure identifiers.

## Absolute infrastructure execution boundary

**Do not execute Terraform, cloud, provider, DNS, or remote infrastructure commands unless the user explicitly asks you to run that specific operation in the current conversation.**

This includes every Terraform command (`init`, `fmt`, `validate`, `plan`, `apply`, `destroy`, `state`, etc.), CloudPe/OpenStack/Cloudflare/Vercel CLIs, SSH commands that alter remote systems, DNS changes, deployments, and anything that can spend money or consume credits.

Do not infer permission from a milestone, roadmap, prior approval, or credentials being available. Approval must be explicit and current.

You may edit Terraform files as text, research official documentation, explain commands, and prepare plans for the user to review. If a local command might contact a cloud service, mutate remote state, change live DNS, or incur cost, do not run it. Explain and ask first.

Never inspect, print, copy, or commit secrets. Use placeholders and environment-variable references.

## Working style
- Inspect the repository before changing it.
- Work one milestone at a time.
- Prefer simple, maintainable implementations.
- Do not invent APIs, provider resources, flags, or successful test results.
- Research official documentation for unfamiliar integrations.
- Do not automatically start the next milestone after completing one.
- Continue with safe independent local work if blocked.

## Code and comments
- Keep code concise and readable.
- Prefer descriptive names over explanatory comments.
- Do not add comments that narrate obvious code.
- Avoid redundant docstrings and comments on every function.
- Add comments only for non-obvious behavior, security assumptions, tricky algorithms, or important API contracts.
- Keep necessary Go documentation comments short.
- Avoid TODO/FIXME comments unless linked to a tracked issue.

## Git
Use short Conventional Commits: `type(scope): concise imperative description`.
Examples:
- `chore: initialize repository`
- `build(nix): add development shell`
- `feat(cli): add version command`
- `fix(proxy): reject unknown hosts`
- `test(deploy): cover health checks`
- `docs: clarify deployment flow`

Keep subjects ideally under 60 characters. One logical change per commit. Inspect diffs, check for secrets, and run relevant safe local tests before committing. Never push, publish, amend, rewrite history, or force-push unless explicitly requested.

## Project records
Keep these files current:
- `docs/ROADMAP.md`
- `docs/ARCHITECTURE.md`
- `docs/DECISIONS.md`
- `docs/PROGRESS.md`

Do not claim completion without implementation and verification.

## Initial task: M0 only
1. Inspect repository and local development environment.
2. Review starter files and identify gaps.
3. Complete only local repository foundation.
4. Do not run Terraform or cloud/provider/DNS commands.
5. Do not provision or modify remote infrastructure.
6. Do not start M1 automatically.
7. Run only safe local checks relevant to changed files.
8. Create a short Git commit if the repository is initialized and changes are ready.
9. Report changes, checks, commit, blockers, and next proposed milestone.
10. Wait for the user's instruction before proceeding.
