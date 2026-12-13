# Orbit Progress

## Current state
M0 complete. Go module, CLI entry point, Nix devshell and local checks are in place. No cloud infrastructure provisioned. No DNS changes made.

## Current milestone
None in progress. M1 (Domain and Cloudflare design) is next, pending owner approval.

## Completed
- M0: repository foundation (module `github.com/cryskram/orbit`, `cmd/orbit`, flake devshell, `just check`).

## Verification (2026-12-13, x86_64-linux, NixOS 26.05)
- `nix flake check`: all checks passed (aarch64-linux not evaluated on this host).
- `nix develop -c just check`: golangci-lint 0 issues, `go vet` clean, `go test` passes (no tests yet).
- `go build ./cmd/orbit` builds; binary exits 2 with "no commands yet".

## Next actions
1. Owner chooses license (MIT or Apache-2.0).
2. Owner approves starting M1.

## Infrastructure state
Unknown until explicitly inspected with user approval. Do not infer that Cloudflare, CloudPe, or Vercel changes have occurred.
