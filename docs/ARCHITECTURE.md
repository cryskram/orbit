# Orbit Architecture

## Product shape
Orbit is intended to be a self-hosted deployment platform with a small control plane and deployment agent. The initial target is one CloudPe VM. Multi-VM support is a future design constraint, not an initial requirement.

## Intended request path
```text
Browser
  -> Cloudflare DNS / Edge
  -> Cloudflare Tunnel
  -> cloudflared on VM
  -> Traefik
  -> application container
```

Applications use `<service>.vageesh.in`; the Orbit dashboard is `orbit.vageesh.in`. Wildcard DNS resolves unclaimed names to the Tunnel target; explicit records (root, `www`, anything else already in the zone) take precedence and stay untouched. Traefik routes only registered services; unknown hostnames return 404.

## Private drive
`files.<zone>` is served by a Cloudflare Worker (`web/`) over a private R2 bucket, behind Cloudflare Access; it does not use the VM or the tunnel (D015).

## Intended deployment path
```text
Developer
  -> Orbit CLI / API
  -> deployment agent
  -> clone source
  -> build image
  -> start container
  -> register route
  -> health check
```

The deployment path and request path are separate concerns.

## Existing website constraint
The root domain and `www` serve the owner's Vercel-hosted portfolio through explicit, DNS-only records (see [DNS.md](DNS.md)). Orbit must never require moving it or changing those records. Orbit must not require moving it to the VM. DNS migration must preserve Vercel's exact required records and be approved before changes.

## Initial technology direction
- Go for CLI and agent.
- Docker for application runtime.
- Traefik for HTTP routing.
- Cloudflare Tunnel for ingress.
- Terraform for infrastructure definitions.
- SQLite for initial metadata, subject to review.
- Nix flakes for development.

## Security boundaries
- Never expose unauthenticated Docker TCP.
- Treat Docker socket access as highly privileged.
- Protect administrative interfaces.
- Prefer Tailscale for VM administration.
- Apply workload resource limits.
- Keep secrets out of Git, logs and Terraform state where possible.
- Cloudflare proxying does not replace application authentication.

This describes intended architecture, not deployed infrastructure.
