# ADR 0008: Configure Kubernetes storage and identity

- Date: 2026-10-25
- Status: accepted
- Topic: effect-folio-kubernetes

## Context

Folio keeps collaboration rooms in one process. Postgres stores page content.
Binary assets use a local volume or S3. The Kubernetes chart must support a
local OrbStack cluster and later EKS installations with managed services.

## Options

1. Keep one app pod, selectable services and explicit storage settings.
2. Build separate charts for local clusters and EKS.

## Choice

The brief selects option 1. The app has one replica and uses `Recreate`.
The chart creates a ServiceAccount with configurable annotations. The app
uses the AWS credential chain unless a static-key Secret is selected.
External database and Redis URLs come from the core Secret. Bundled services
remain the default. The data PVC remains for assistant state in both modes.

The operator also approved exactly one image tag or digest. Local OrbStack
builds use a tag. Release examples use a digest. This avoids a local registry
for an image that OrbStack already holds.

## Consequences

Upgrades cause downtime. Switching the asset backend does not copy existing
assets. Move the bytes before switching a live instance. External service
provisioning, IAM roles and backups remain the operator's responsibility.
The SDK uses path-style requests only with a custom `S3_ENDPOINT`.
