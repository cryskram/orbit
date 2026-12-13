# Orbit Progress

## Current state
M0 complete. Go module, CLI entry point, Nix devshell and local checks are in place. No cloud infrastructure provisioned. No DNS changes made.

## Current milestone
M1: Domain and Cloudflare design. Design written in `docs/DNS.md`; waiting for the owner to move nameservers.

## Completed
- M0: repository foundation (module `github.com/cryskram/orbit`, `cmd/orbit`, flake devshell, `just check`).

## M1 verification (2026-12-13, public lookups)
- Nameservers are Cloudflare; zone active.
- `https://www.vageesh.in` returns 200 from Vercel with a valid Let's Encrypt certificate.
- `https://vageesh.in` has a valid certificate and redirects (308) to `www`.
- DNSSEC not yet enabled.

## M0 verification (2026-12-13, x86_64-linux, NixOS 26.05)
- `nix flake check`: all checks passed (aarch64-linux not evaluated on this host).
- `nix develop -c just check`: golangci-lint 0 issues, `go vet` clean, `go test` passes (no tests yet).
- `go build ./cmd/orbit` builds; binary exits 2 with "no commands yet".

## Next actions
1. Owner completes DNS.md Phase B (SSL/TLS Full (strict), Always Use HTTPS, DNSSEC).
2. Owner approves starting M2 (CloudPe infrastructure design).

## Infrastructure state
Unknown until explicitly inspected with user approval. Do not infer that Cloudflare, CloudPe, or Vercel changes have occurred.
