# Architecture Decisions

## D001: Initial scope
Status: accepted

Orbit starts as a personal, single-VM deployment platform. Multi-VM support is a future design constraint, not an initial implementation requirement.

## D002: Application namespace
Status: superseded by D009

Use `<service>.apps.vageesh.in` rather than placing every workload directly under `vageesh.in`. This separates personal services from deployed applications and scopes wildcard routing.

## D003: Initial runtime
Status: proposed

Use Docker for the first implementation. Reconsider only when a concrete requirement appears.

## D004: Primary language
Status: proposed

Use Go for the initial CLI and deployment agent because of its Docker/infrastructure ecosystem and straightforward single-binary distribution.

## D005: Infrastructure execution approval
Status: accepted

No Terraform, cloud-provider, DNS, or remote infrastructure commands may be executed unless the project owner explicitly authorizes the specific operation in the current conversation.

## D006: Module path and hosting
Status: accepted

Module `github.com/cryskram/orbit`, hosted at `github.com/cryskram/orbit`, public, MIT licensed.

## D007: Go toolchain from the flake
Status: accepted

The Nix devshell is the supported toolchain (Go 1.27, golangci-lint v2). `go.mod` targets the devshell's Go minor version; host Go may be older.

## D008: Quality checks
Status: accepted

`just check` runs `golangci-lint run` (default linters plus gofmt), `go vet` and `go test`. It never rewrites files; `just fmt` does.

## D009: Flat application namespace
Status: accepted

Applications use `<service>.vageesh.in`; the dashboard is `orbit.vageesh.in`. A proxied one-level wildcard is covered by Cloudflare Universal SSL, unlike `*.apps.vageesh.in`. Explicit DNS records win over the wildcard, so the Vercel root and `www` are unaffected.

Consequences:
- Orbit must reject service names that collide with reserved or existing names (`www`, `orbit`, and every name already in the zone).
- Apps share the parent domain with the website, so cookies set for `.vageesh.in` are visible to every app; the website should not use domain-wide cookies.

## D010: Cloudflare DNS with one wildcard tunnel route
Status: accepted

Move `vageesh.in` to Cloudflare (Free, full setup), point the apex and `www` at the Vercel portfolio (DNS only), keep the no-mail records, and send `*.vageesh.in` through one tunnel to Traefik. Details in [DNS.md](DNS.md).

## D011: Terraform for infrastructure
Status: accepted

Use Terraform (owner's choice) with the OpenStack provider `~> 3.5`. It runs from the default devshell and is applied only by the owner.

## D012: Private VM on CloudPe
Status: accepted

One Ubuntu 24.04 VM (`a.cpu1.4g`, IN-WEST2) on a private network behind a router, with no ingress rules and no public IPv4.

## D013: Admin access through Tailscale
Status: accepted

cloud-init joins Tailscale with a single-use auth key; SSH happens over the tailnet. A failed join means replacing the VM, not opening ports.

## D014: Cloudflare managed by Terraform
Status: accepted

`infra/cloudflare` manages DNS records, zone settings and DNSSEC for any zone; every account-specific value lives in a gitignored `terraform.tfvars`. Existing records are adopted with `import` blocks driven by `import_record_ids`; an empty map creates them instead, so forks need no code changes. The zone itself is only looked up, and DNSSEC has `prevent_destroy`.

## D015: Private drive on Workers, R2 and Access
Status: accepted

`files.<zone>` is one Cloudflare Worker (UI and API) bound to a private R2 bucket, behind Cloudflare Access with one-time email codes for an allow list. The `workers.dev` address is disabled and the Worker verifies the Access JWT on every request, so neither layer alone guards the data. No R2 keys exist. `infra/drive` is a separate Terraform root with its own state, and Terraform deploys the built Worker too. Vercel hosting was rejected: Access can't gate DNS-only hosts and `*.vercel.app` would bypass it. The Zero Trust team is created once in the dashboard (onboarding on the Free plan) and only referenced by name. Expiring single-file share links come in phase 2.

## D016: Terraform state in R2
Status: accepted

`infra/state` creates one private R2 bucket (`prevent_destroy`) and keeps its own tiny state locally. `infra/cloudflare` and `infra/drive` use the S3 backend against it with `use_lockfile` (R2 supports atomic conditional writes). Bucket and account endpoint live in the gitignored `infra/backend.tfbackend`; R2 keys come from `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`, never from files in the repo.

## Open decisions
- Whether control plane initially runs locally or on the VM.
- Traefik Docker provider versus file provider.
- Initial authentication model.
