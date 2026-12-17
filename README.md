# Orbit

Orbit is an open-source, self-hosted deployment platform for turning your own infrastructure into a personal cloud.

The long-term goal is to deploy applications from Git, build and run containers, allocate hostnames, and manage application lifecycle through a CLI and control plane.

## Initial target
- Domain: `vageesh.in`
- Application namespace: `*.vageesh.in`
- Dashboard: `orbit.vageesh.in`
- VM: CloudPe
- DNS/edge: Cloudflare
- Connectivity: Cloudflare Tunnel
- Reverse proxy: Traefik
- Runtime: Docker
- IaC: Terraform
- Language: Go
- Development: NixOS with Nix flakes

The existing Vercel-hosted website must remain unaffected.

## Status
Initial design and repository-foundation phase. No cloud infrastructure should be provisioned until explicitly approved.

## Development
Enter the development shell with `nix develop`, then run `just check` (lint, vet, test) or `just fmt`. The same shell has Terraform, cloudflared, rclone and jq.

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Decisions](docs/DECISIONS.md)
- [Progress](docs/PROGRESS.md)
- [DNS and Cloudflare](docs/DNS.md)

## Safety
Terraform files may be authored and reviewed locally. No Terraform command or cloud/DNS operation may be executed without explicit, current approval.

## License
[MIT](LICENSE)
