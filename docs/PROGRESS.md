# Orbit Progress

## Current state
M0 complete. Go module, CLI entry point, Nix devshell and local checks are in place. No cloud infrastructure provisioned. No DNS changes made.

## Current milestone
M1.5: Cloudflare as code. Zone adopted: imports applied, follow-up plan shows no changes. M2 (VM) is on hold.

## Completed
- M0: repository foundation (module `github.com/cryskram/orbit`, `cmd/orbit`, flake devshell, `just check`).
- M1: `vageesh.in` on Cloudflare with DNSSEC; portfolio served from Vercel at the apex and `www`.

## M1 verification (2026-12-13, public lookups)
- Nameservers are Cloudflare; zone active.
- `https://www.vageesh.in` returns 200 from Vercel with a valid Let's Encrypt certificate.
- `https://vageesh.in` has a valid certificate and redirects (308) to `www`.
- Phase B: Full (strict) and Always Use HTTPS set; `http://www` redirects to HTTPS.
- DNSSEC: registry DS key tag matches Cloudflare's KSK (algorithm 13); Google and Cloudflare public resolvers return authenticated (`ad`) answers for in-zone names. `www` answers are not `ad` because Vercel's target zone is unsigned; this is expected.

## M0 verification (2026-12-13, x86_64-linux, NixOS 26.05)
- `nix flake check`: all checks passed (aarch64-linux not evaluated on this host).
- `nix develop -c just check`: golangci-lint 0 issues, `go vet` clean, `go test` passes (no tests yet).
- `go build ./cmd/orbit` builds; binary exits 2 with "no commands yet".

## Next actions
1. Build the private drive (D015): `web/` Worker and `infra/drive`; owner applies with an edit token.

## Infrastructure state
Unknown until explicitly inspected with user approval. Do not infer that Cloudflare, CloudPe, or Vercel changes have occurred.
