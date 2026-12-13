# Architecture Decisions

## D001: Initial scope
Status: accepted

Orbit starts as a personal, single-VM deployment platform. Multi-VM support is a future design constraint, not an initial implementation requirement.

## D002: Application namespace
Status: proposed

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

Module `github.com/cryskram/orbit`, hosted at `github.com/cryskram/orbit`, public. No license yet, so all rights reserved until one is chosen.

## D007: Go toolchain from the flake
Status: accepted

The Nix devshell is the supported toolchain (Go 1.27, golangci-lint v2). `go.mod` targets the devshell's Go minor version; host Go may be older.

## D008: Quality checks
Status: accepted

`just check` runs `golangci-lint run` (default linters plus gofmt), `go vet` and `go test`. It never rewrites files; `just fmt` does.

## Open decisions
- License: MIT or Apache-2.0.
- CloudPe VM size and billing model.
- Whether control plane initially runs locally or on the VM.
- Traefik Docker provider versus file provider.
- Initial authentication model.
- Terraform (BUSL) or OpenTofu (MPL) for IaC.
- Edge TLS for `*.apps.vageesh.in`: Universal SSL covers only one subdomain level, so a second-level wildcard needs Advanced Certificate Manager or Total TLS (cost to verify in M1), or a flat `<service>-apps.vageesh.in` scheme.
