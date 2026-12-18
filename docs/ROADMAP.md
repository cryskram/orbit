# Orbit Roadmap

Statuses: planned, in progress, blocked, complete.

## M0: Repository foundation
Status: complete
- [x] Confirm repository and Go module identity.
- [x] Establish Nix development shell.
- [x] Establish Go module and CLI skeleton.
- [x] Add local quality checks.
- [x] Review architecture and decisions.
- [x] Commit foundation.

## M1: Domain and Cloudflare design
Status: complete (see [DNS.md](DNS.md))
- [x] Inventory existing domain configuration (parked at Hostinger, no Vercel records).
- [x] Design Cloudflare DNS migration without interrupting the website.
- [x] Define `*.vageesh.in` wildcard behavior and the reserved-name list.
- [x] Route `orbit.vageesh.in` to the dashboard.
- [x] Design Tunnel hostname routing.
- [x] Document rollback.
- [x] Owner moves nameservers to Cloudflare and attaches the Vercel portfolio (Phase A).
- [x] Owner hardens the zone (Phase B).
No DNS or account changes without explicit approval.

## M1.5: Cloudflare as code
Status: in progress
- [x] Adopt the existing zone (records, SSL settings, DNSSEC) in `infra/cloudflare`; plan shows 10 imports and no changes.
- [x] Owner applied the imports; follow-up plan shows no changes.
- [x] Private drive at `files.<zone>`: Worker + R2 + Access (D015); owner applied, login and upload verified, both roots plan clean.
- [x] Expiring single-file share links (1 hour to 3 days), live.
- [x] Terraform state for `infra/cloudflare` and `infra/drive` in a private R2 bucket (`infra/state`) with lockfile locking (D016).

## M2: VM infrastructure (provider to be decided)
Status: on hold; CloudPe draft in `infra/cloudpe`
- [x] Verify billing granularity and VM pricing.
- [ ] Verify balance and credit/trial terms (owner, in the dashboard).
- [x] Verify public IPv4, storage, networking and extra charges.
- [x] Verify Terraform provider resources and arguments (v3.5.1 docs).
- [ ] Verify OpenStack API compatibility (first successful `terraform plan`).
- [x] Write Terraform configuration.
- [ ] Owner runs `terraform plan` and reviews it.
No Terraform commands or provisioning without explicit approval.

## M3: VM networking and ingress
Status: planned
- [ ] Design firewall policy.
- [ ] Configure Tunnel and Traefik after approval.
- [ ] Define unknown-host behavior.
- [ ] Test with a disposable service.

## M4: Orbit CLI
Status: planned
- [ ] Add CLI entry point and config loading.
- [ ] Add `version`, `doctor`, and `init`.
- [ ] Add unit tests.

## M5: Container lifecycle
Status: planned
- [ ] Integrate Docker Engine API.
- [ ] Build, start, stop, restart and remove applications.
- [ ] Add health checks and resource limits.

## M6: Routing
Status: planned
- [ ] Allocate unique hostnames.
- [ ] Register and remove Traefik routes.
- [ ] Reject unregistered hostnames.
- [ ] Test route lifecycle.

## M7: Git-based deployment
Status: planned
- [ ] Clone repositories.
- [ ] Support Dockerfile builds and branch selection.
- [ ] Capture build logs and deployment status.

## M8: Operations
Status: planned
- [ ] Logs, deployment history and rollbacks.
- [ ] Persistent volumes and resource visibility.

## M9: Open-source release
Status: planned
- [x] Select license (MIT).
- [ ] Complete README and installation guide.
- [ ] Add examples, contribution guide and security policy.
- [ ] Prepare first tagged release.

Complete one milestone at a time. Do not automatically start the next milestone.
