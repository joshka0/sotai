# Sotai Helm chart

Sotai runs exactly one replica with `Recreate`. Live editing rooms belong to
one process. There is no replica-count value or PodDisruptionBudget.

## Resources

| Object | Purpose |
|---|---|
| App Deployment | One pod, uid 1000, read-only root, writable `/tmp`, health probes |
| App ServiceAccount | Configurable annotations for IRSA; also usable with EKS Pod Identity |
| App PVC | `/app/data` for local assets and assistant state in both backend modes |
| Postgres 17 StatefulSet | Enabled by default; retained data PVC |
| Redis Deployment | Enabled by default; transient data only |
| ExternalSecret | Optional core Secret projection from a ClusterSecretStore |
| Ingress | Off by default |

Set resource requests and limits under `sotai.resources`, `postgres.resources`
and `redis.resources`. The server health route is `/api/health`. It reports
process health; it does not check database or object-store availability.

## Secrets and external services

Create the Secret named by `secretName` before installation. Supply these keys:

| Selection | Secret key |
|---|---|
| Every installation | `FOLIO_SECRET` with at least 32 characters |
| `postgres.enabled: true` | `POSTGRES_PASSWORD`, URL-safe characters |
| `postgres.enabled: false` | `DATABASE_URL`, a complete Postgres connection URL |
| `redis.enabled: true` | `REDIS_PASSWORD`, URL-safe characters |
| `redis.enabled: false` | `REDIS_URL`, a complete Redis connection URL |

Use Postgres 17. Use TLS in external connection URLs as required by the provider.
If the provider signs its certificate with a private CA (Amazon RDS does), put
the PEM bundle in a ConfigMap and set `databaseCa.configMap`. Then use
`sslmode=verify-full` in `DATABASE_URL`.
Disabling a bundled service removes its workload and Service. It does not copy
data to an external service. The Postgres PVC remains after StatefulSet removal.

Keep `FOLIO_SECRET` unchanged to preserve encrypted AI keys. Changing the
Postgres Secret does not rotate an existing database password.
`externalSecret.enabled` projects the keys selected by the table above from
`externalSecret.remoteKey`. Create any separate S3 Secret outside the chart.

## Images and local installation

Set exactly one of `image.digest` or `image.tag`. Use a digest for releases.
Bundled Postgres and Redis require image digests. The local example pins both.
On OrbStack, build with `docker --context orbstack build -t sotai:local .`.
The local example uses `pullPolicy: Never`, so all three images must exist in
OrbStack's shared Docker store. Other clusters must import or pull their images.

For the isolated OrbStack context, use these commands after creating the
namespace and Secret. The first command must list only `orbstack`.

```sh
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack config get-contexts
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack install sotai deploy/chart/sotai -n sotai-local -f deploy/chart/sotai/examples/values-local.yaml --wait
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n sotai-local port-forward svc/sotai 4870:80
```

See [the Kubernetes report](../../../docs/K8S-REPORT.md) for the tested setup,
generated local credentials, complete commands and cleanup.

## Administrator bootstrap

Set `publicUrl` to the exact browser address, including the scheme. Set
`FOLIO_BOOTSTRAP_ADMIN_EMAIL` in `sotai.extraEnv`. The local and EKS examples
show this setting. Only that email can create the first account. Open the
address and choose **Create the first account**. Later password accounts need
invitations. Configure bootstrap before enabling ingress.

## Asset storage and EKS

The default `sotai.assetBackend: local` stores assets on the data PVC.
For S3, set `sotai.assetBackend: s3` and configure `sotai.s3`:

| Value | Container variable |
|---|---|
| `bucket` | `S3_BUCKET`, required |
| `region` | `S3_REGION` |
| Nonempty `endpoint` | `S3_ENDPOINT`, custom S3 service with path-style requests |
| Nonempty `secretName` | `S3_ACCESS_KEY` and `S3_SECRET_KEY` from that Secret |

For AWS S3, leave `endpoint` and `secretName` empty. The SDK selects its AWS
endpoint and uses its default credential chain. Set the IRSA role annotation
in `serviceAccount.annotations`, or create an EKS Pod Identity association for
the generated ServiceAccount. The chart does not provision IAM roles, the
association, the bucket, RDS, Redis or the `gp3` StorageClass.

[The EKS example](examples/eks.yaml) uses IRSA and Secret-backed external URLs.
[The custom S3 example](examples/values-s3.yaml) uses static keys.
The data PVC remains in S3 mode for assistant state. Changing the backend does
not move existing blobs. Copy them before changing a live installation.

## Backup and upgrade

Back up Postgres, the asset store and assistant state together. The chart has
no backup job. A Helm uninstall removes the app PVC; the Argo CD annotation
protects it only from Argo CD pruning. The Postgres PVC is retained.

Build and publish the next image, then upgrade with its digest. The app applies
forward-only database migrations before its port opens. Upgrades cause downtime.
A downgrade after a migration is not supported.
