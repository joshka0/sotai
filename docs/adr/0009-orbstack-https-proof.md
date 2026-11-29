# ADR 0009: Use HTTPS for the OrbStack proof

- Date: 2026-10-25
- Status: accepted
- Topic: effect-folio-kubernetes

## Context

Folio's MCP provider requires HTTPS for public resource URLs. The requested
HTTP hostname fails that validation before Folio listens. OrbStack documents
local HTTPS and wildcard Kubernetes LoadBalancer domains. This cluster's
Traefik Service was NodePort-only.

## Options

1. Use HTTPS and change the local Traefik Service to LoadBalancer.
2. Expose Folio through its own LoadBalancer Service.
3. Change the app's HTTPS validation.

## Choice

The operator chose HTTPS and authorized either local LoadBalancer option.
Use the existing Traefik ingress with option 1. Set
`PUBLIC_URL=https://folio.k8s.orb.local`. Keep the app and its validation unchanged.
Prefer OrbStack's built-in HTTPS. If it cannot serve this ingress, use Traefik
TLS with a local CA. Browser checks must validate certificates.

## Consequences

The choice matches the HTTPS scheme planned for EKS. The shared local Traefik
Service changes from NodePort to LoadBalancer. Its existing NodePorts remain.
Before and after snapshots and the revert command belong in `ORBSTACK-PROOF.md`.
This authorizes no change outside OrbStack and no TLS validation bypass.

## Operator-approved fallback

The operator later authorized plain port-forward access as a separate mode.
Each mode has one `PUBLIC_URL`. The localhost mode sets
`http://localhost:8080` and disables Folio ingress. HTTPS mode enables ingress
and sets `https://folio.k8s.orb.local`. Mode changes replace the app pod.

After the approved OrbStack restart, DNS and validated HTTPS curl requests
worked. Headless browsers still reported `ERR_ADDRESS_UNREACHABLE`. The final
release therefore uses the authorized localhost fallback. Its browser proof
passes. No extra trusted origin or TLS bypass was added.
