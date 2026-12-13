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

## Open decisions
- CloudPe VM size and billing model.
- Whether control plane initially runs locally or on the VM.
- Traefik Docker provider versus file provider.
- Initial authentication model.
- Terraform (BUSL) or OpenTofu (MPL) for IaC.
