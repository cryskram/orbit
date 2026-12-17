# DNS and Cloudflare design (M1)

## Inventory (2026-12-13, public lookups)
| Name | Type | Value | Meaning |
|---|---|---|---|
| `vageesh.in` | NS | `atlas.dns-parking.com`, `hyperion.dns-parking.com` | Hostinger default DNS |
| `vageesh.in` | A | Hostinger parking IP | Hostinger "Parked Domain" page |
| `www` | CNAME | `vageesh.in` | same parked page |
| `vageesh.in` | MX | `0 .` | null MX: domain receives no mail |
| `vageesh.in` | TXT | `v=spf1 -all` | domain sends no mail |
| `_dmarc` | TXT | `v=DMARC1; p=reject` | reject spoofed mail |
| CAA, DS, AAAA | - | none | no DNSSEC, no CA restriction |

No Vercel records existed. The portfolio is a Vercel project that was never attached to this domain. Public lookups cannot list every subdomain; compare with the hPanel zone before switching.

Records are managed in `infra/cloudflare` (D014). Besides the table below, the zone holds a `commitfm` CNAME (another Vercel project) and a Google site-verification TXT.

## Target zone (Cloudflare, Free plan, full setup)
| Name | Type | Value | Proxy | When |
|---|---|---|---|---|
| `vageesh.in` | CNAME (flattened) | target from the Vercel project's Domains page; replaces the imported parking A record | DNS only | Phase A |
| `www` | CNAME | `www` value from the Vercel project's Domains page | DNS only | Phase A |
| `vageesh.in` | MX / TXT | null MX, `v=spf1 -all` | - | Phase A |
| `_dmarc` | TXT | `v=DMARC1; p=reject` | - | Phase A |
| `*` | CNAME | `<tunnel-id>.cfargotunnel.com` | Proxied | Phase C (M3) |

`www` must keep an explicit record; deleting it would let the wildcard send it to Orbit. `orbit.vageesh.in` needs no record of its own: the wildcard covers it and Traefik routes it to the dashboard.

Reserved service names: `www`, `orbit`, `files` (private drive, D015), and every name that has an explicit record in the zone.

The apex and `www` serve the Vercel portfolio and stay DNS only, as Vercel recommends; Vercel issues their certificates. Take record values from the Vercel dashboard, never from memory, and do not commit them.

## Tunnel routing (M3)
One remotely-managed tunnel. Ingress:
1. `*.vageesh.in` -> `http://traefik:80`
2. catch-all -> `http_status:404`

Traefik routes registered hosts only and returns 404 for the rest.

## Phases
- **A: move nameservers and attach the portfolio.** No impact: only a parked page was live.
- **B: harden.** SSL/TLS mode Full (strict), Always Use HTTPS, DNSSEC.
- **C: tunnel.** Needs the VM (M2/M3).

## Rollback
- Before DNSSEC: at Hostinger, switch nameservers back to the Hostinger defaults.
- After DNSSEC: first disable DNSSEC in Cloudflare and delete the DS record at Hostinger, wait for the DS TTL, then switch nameservers.

Sources: Hostinger nameservers <https://www.hostinger.com/support/1696789-how-to-change-nameservers-at-hostinger/>, Cloudflare full setup <https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/>, DNSSEC <https://developers.cloudflare.com/dns/dnssec/>, Universal SSL limits <https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/>, wildcard records <https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/>, Vercel behind a proxy <https://vercel.com/kb/guide/can-i-use-a-proxy-on-top-of-my-vercel-deployment>.
