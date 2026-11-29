# Kubernetes chart report

Date: 2026-10-25. Branch: `feat/k8s-chart`. Base: `1362615`.
Executor: Codex, `gpt-6-astra`, high effort. No delegation or push.

## Result

The chart passed the local and S3 deployment smoke on OrbStack. A replacement
app pod served the same page and file with the original session. The EKS
example passed Helm lint and rendering. Cleanup removed the release, namespace,
PVCs, PVs and the built image tag.

| Check | Exit | Result |
|---|---:|---|
| Isolated context inventory | 0 | Only `orbstack`; node Ready, Kubernetes `v1.36.5+orb1` |
| `sfw npm ci --no-audit --no-fund` | 0 | 936 packages installed; lockfile unchanged |
| S3 regression before fix | 1 | AWS host/path assertion fails; custom endpoint passes |
| S3 regression after fix | 0 | 2/2 pass |
| `npm run typecheck` | 0 | Both `tsrs` checks pass |
| Docker build | 0 | `linux/arm64`; native SDK check and Vite build pass |
| Helm local lint and install | 0 | Release revision 1, bundled Postgres 17 and Redis |
| Local deployment smoke | 0 | All eight checks pass |
| Local volume and uid check | 0 | Asset directory exists; uid 1000 |
| Local SQL counts | 0 | Two content rows and two asset rows |
| MinIO deployment and bucket creation | 0 | Private test bucket ready |
| Disposable database reset | 0 | Fresh database for the unchanged smoke's bootstrap requirement |
| Helm S3 lint and upgrade | 0 | Release revision 2, static keys from a Secret |
| S3 deployment smoke and pod replacement | 0 | Eight smoke checks; page and file survive replacement |
| MinIO object listing | 0 | Exactly two objects, 54 and 72 bytes |
| Existing asset tests plus S3 regression | 0 | 6/6 pass against disposable Postgres |
| EKS lint and template | 0 | IRSA account, external URLs, no bundled services or static S3 keys |
| EKS ExternalSecret render | 0 | Projects `FOLIO_SECRET`, `DATABASE_URL`, `REDIS_URL` |
| Local and custom-S3 examples | 0 | Local lint and combined S3 template pass |
| `git diff --check` | 0 | No whitespace errors |
| Helm uninstall, PVC and namespace deletion | 0 | All test resources removed |
| Namespace and named PV readback | 0 | No resources returned |
| Docker image removal | 0 | Built tag and image removed |

## Changes

- Keep the fixed app replica count, `Recreate`, health probes and resource values.
- Add `folio.s3` settings mapped to the six existing asset environment variables.
- Use an optional Secret for static S3 keys. Omit the keys for the AWS credential chain.
- Add an annotated ServiceAccount and bind it to the app pod.
- Switch bundled Postgres and Redis independently with their `enabled` values.
- Read external `DATABASE_URL` and `REDIS_URL` from the core Secret.
- Make ExternalSecret select the corresponding password or URL keys.
- Keep the data PVC in both modes because the assistant also writes under `/app/data`.
- Accept exactly one app image tag or digest. The operator approved this interface change.
- Keep the EKS example digest-pinned. Use a local tag and `Never` pull policy on OrbStack.
- Correct bootstrap notes, storage documentation and uninstall semantics. Update chart version to `0.2.0`.

The Helm chart has no storage reference to Git or its former repository directory.
[ADR 0008](adr/0008-kubernetes-storage-and-identity.md) records the deployment contract.

## S3 addressing

`forcePathStyle: true` forced the bucket into the request path even without a
custom endpoint. The regression captures the real SDK's built request before
network transport. It fails on the original AWS hostname and path, then passes
with `forcePathStyle: Boolean(process.env.S3_ENDPOINT)`. The custom endpoint
case passes before and after. Both cases resolve generated AWS environment
credentials through the SDK default chain with Folio's static-key variables unset.

AWS still supports path-style access for general-purpose buckets. This change
restores SDK virtual-host addressing; the old flag does not break every AWS
bucket. Directory-bucket requests require virtual-host addressing. No AWS
request or directory-bucket deployment was made.
[General-purpose addressing](https://docs.aws.amazon.com/AmazonS3/latest/userguide/VirtualHosting.html)
and [PutObject addressing requirements](https://docs.aws.amazon.com/AmazonS3/latest/API/API_PutObject.html).

The app keeps Kubernetes API token automounting disabled. IRSA and Pod Identity
use their own projected credentials and require EKS configuration outside this
chart. [AWS identity guidance](https://docs.aws.amazon.com/eks/latest/best-practices/identity-and-access-management.html).

## Runtime receipts

Both backend runs printed:

```text
- health: ok
- first account created and signed in
- space created: smoke-test
- page written and read back
- attachment uploaded and read back byte for byte
- binary page uploaded, read back byte for byte and denied without a session
- Chromium PDF export returned a PDF
- WebSocket (real-time editing): connected, data received
All checks passed.
```

The S3 pod changed from `21e9467a-8fb1-4c2b-b2eb-30e074869808` to
`b337fedb-5bee-411c-8a1a-5ea7985a5813`. The same session read the same Markdown
and byte-for-byte file after replacement. The pod UID assertion also passed.

MinIO returned:

```text
MinIO object count: 2
13379c6f312ddbd6ff3fc079567202bdb67daba041e0745ffbb95afe90770271 54
e836b51fca743599c004978cb2a8e553595645eebe00a81d28b7e2d81d0358d4 72
```

The running Deployment read back `1 Recreate folio`: one replica, `Recreate`
strategy, and the generated ServiceAccount. Post-replacement restart count was zero.

## Failures and limits

- The first regression failed as intended. The AWS request used `s3.eu-west-1.amazonaws.com` and a bucket-prefixed path.
- Initial app startup restarted twice while Postgres initialized. The prior log shows `ECONNREFUSED`; Helm then completed successfully.
- The image reports the existing optional Cursor sandbox `__res_init` warning. Folio does not use that sandbox.
- Vite reports its existing large-chunk warning. The build passes.
- A documentation edit initially matched multiple changelog headings and stopped on its assertion. A unique section anchor fixed it.
- An exploratory file search used the wrong migration path. The runner is `db/migrate.ts`; no product change followed.
- The smoke source is unchanged. Its first-account requirement needs a fresh database for each run.
- The local-to-S3 upgrade uses fresh disposable database rows. It does not prove migration of existing blobs.
- Restart persistence was tested for S3. Local assets passed upload/readback on a mounted PVC; local pod replacement was not tested.
- EKS, RDS, managed Redis, IRSA and Pod Identity were not deployed or authenticated.
- The EKS example contains a placeholder image digest and neutral role/bucket names. Replace them before installation.
- External URL wiring and ExternalSecret selection were rendered only. No External Secrets Operator ran.
- No public ingress, TLS, browser UI, x86_64 image, backup restore or paid assistant request was tested.
- `/api/health` reports process health. It does not check database or asset-store availability.
- No independent reviewer or gate author ran. The requested regression was written before the fix; no production test hook was added.

## History checks

Git commit `939df4c` introduced one replica, digest-only images and a read-only
root filesystem. Commit `32b0997` already forced S3 path style; its reason is
not recorded there. `docs/DEPLOY-REPORT.md` records the custom-endpoint concern.
`server/assistant/workspace.ts` explains why the data PVC remains in S3 mode.
ADR 0007 establishes Postgres plus binary assets. Fleet searches found no chart
or addressing decision beyond the supplied brief. No linked issue or PR was
available for this local branch. Error tracking was not needed for a client
configuration reproduced before network transport.

## Failure list recorded before implementation


- A second Folio replica can split live collaboration rooms. Keep one replica and `Recreate`.
- Local uploads can disappear after pod replacement. Keep the data PVC and verify bytes after restart.
- S3 settings can use wrong variable names or leak static keys into values. Use explicit Secret references.
- Forced path-style requests prevent AWS virtual-host addressing. Capture real SDK requests before network transport.
- Custom endpoints need path-style requests for MinIO. Cover both endpoint modes in the regression.
- Missing static keys must leave the AWS credential chain active. Exercise the SDK with AWS environment credentials.
- Disabled bundled services must leave no workload or password reference. Render external URL references from a Secret.
- An unused ServiceAccount cannot receive IRSA credentials. Bind the app pod to the annotated account.
- Security settings can block startup, volume writes or Chromium. Run the existing smoke in the built Kubernetes pod.
- Backend selection does not migrate old assets. Use disposable fresh test data for each backend.

The S3 regression owns endpoint construction. The existing local asset tests do
not exercise it. The test uses the real SDK middleware and adds no production
export. The deployment smoke owns runtime checks. No agent was delegated work.


## Reproduce

Run from this branch. Ports 4988 and 15489 must be free. The scripts below
keep generated credentials in memory and Kubernetes Secrets. They do not write
credential values to local files or logs. Every cluster subprocess has the
isolated kubeconfig and explicit OrbStack context. Never substitute the default
kubeconfig. The setup requires a namespace that does not already exist.

Save each following block at its named `/tmp` path. The first script creates
the non-secret local Helm values file. MinIO is test-only and outside the chart.

### `/tmp/folio-k8s-setup.mjs`

```javascript
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const env = { ...process.env, KUBECONFIG: `${process.env.HOME}/.kube/isolated/orbstack.yaml` };
function kube(args, input) {
  const r = spawnSync('kubectl', ['--context', 'orbstack', ...args], { env, input, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`kubectl ${args[0]} failed (${r.status}): ${r.stderr}`);
  process.stdout.write(r.stdout);
}
kube(['create', 'namespace', 'folio-k8s-smoke']);
kube(['-n', 'folio-k8s-smoke', 'create', '-f', '-'], JSON.stringify({apiVersion:'v1',kind:'Secret',metadata:{name:'folio-secrets'},stringData:{FOLIO_SECRET:randomBytes(32).toString('hex'),POSTGRES_PASSWORD:randomBytes(24).toString('hex'),REDIS_PASSWORD:randomBytes(24).toString('hex')}}));
kube(['-n', 'folio-k8s-smoke', 'create', '-f', '-'], JSON.stringify({apiVersion:'v1',kind:'Secret',metadata:{name:'folio-minio'},stringData:{S3_ACCESS_KEY:randomBytes(16).toString('hex'),S3_SECRET_KEY:randomBytes(32).toString('hex')}}));
writeFileSync('/tmp/folio-k8s-local.yaml', `image:
  repository: folio
  tag: k8s-orbstack-1362615
  pullPolicy: Never
publicUrl: http://127.0.0.1:4988
folio:
  persistence:
    size: 1Gi
  extraEnv:
    - name: FOLIO_BOOTSTRAP_ADMIN_EMAIL
      value: admin@example.com
postgres:
  image:
    repository: postgres
    digest: sha256:b0f9560a2de083e2cc7382e75f808c7381a32852a7ec49117deedb300e552b24
  persistence:
    size: 1Gi
redis:
  image:
    repository: redis
    digest: sha256:e7723ff73d963f5cc6d9c4643ea3d989527a402a319239054e9472a7fb9219a2
`);
```

### `/tmp/folio-k8s-smoke.mjs`

```javascript
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const restart = process.argv.includes('--restart');
const env = { ...process.env, KUBECONFIG: `${process.env.HOME}/.kube/isolated/orbstack.yaml` };
const common = ['--context', 'orbstack', '-n', 'folio-k8s-smoke'];
function kube(args) {
  const r = spawnSync('kubectl', [...common, ...args], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, `kubectl ${args[0]}: ${r.stderr}`);
  return r.stdout.trim();
}
const base = 'http://127.0.0.1:4988';
let forward;
async function startForward() {
  forward = spawn('kubectl', [...common, 'port-forward', '--address', '127.0.0.1', 'svc/folio', '4988:80'], { env, stdio: 'ignore' });
  console.log(`port-forward PID ${forward.pid}`);
  for (let i=0; i<100; i++) {
    assert.equal(forward.exitCode, null, 'port-forward stopped');
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch {}
    await setTimeout(300);
  }
  throw new Error('port-forward did not become ready');
}
async function stopForward() {
  if (forward?.exitCode === null) {
    const ended = once(forward, 'exit');
    forward.kill('SIGTERM');
    await ended;
  }
}
const realFetch = globalThis.fetch;
let page, file, cookie;
globalThis.fetch = async (input, init) => {
  const response = await realFetch(input, init);
  const pathname = new URL(input).pathname;
  if ((!init?.method || init.method === 'GET') && response.ok) {
    if (/^\/api\/pages\/[^/]+$/.test(pathname)) {
      page = { path: pathname, markdown: (await response.clone().json()).markdown };
      cookie = init.headers.cookie;
    }
    if (/^\/api\/pages\/[^/]+\/file$/.test(pathname)) {
      file = { path: pathname, bytes: Buffer.from(await response.clone().arrayBuffer()) };
    }
  }
  return response;
};
try {
  await startForward();
  process.argv = ['node', 'deploy/smoke.mjs', base, 'admin@example.com'];
  await import(pathToFileURL(`${process.cwd()}/deploy/smoke.mjs`).href);
  if (restart) {
    assert.ok(page && file && cookie, 'smoke captured a page, file and session');
    globalThis.fetch = realFetch;
    const selector = 'app.kubernetes.io/instance=folio,app.kubernetes.io/component=folio';
    const oldUid = kube(['get', 'pods', '-l', selector, '-o', 'jsonpath={.items[0].metadata.uid}']);
    await stopForward();
    console.log(kube(['delete', 'pods', '-l', selector, '--wait=true']));
    console.log(kube(['rollout', 'status', 'deployment/folio', '--timeout=180s']));
    const newUid = kube(['get', 'pods', '-l', selector, '-o', 'jsonpath={.items[0].metadata.uid}']);
    assert.notEqual(newUid, oldUid);
    await startForward();
    const pageBack = await fetch(base + page.path, { headers: { cookie } });
    assert.equal(pageBack.status, 200);
    assert.equal((await pageBack.json()).markdown, page.markdown);
    const fileBack = await fetch(base + file.path, { headers: { cookie } });
    assert.equal(fileBack.status, 200);
    assert.deepEqual(Buffer.from(await fileBack.arrayBuffer()), file.bytes);
    console.log(`Restart PASS: pod ${oldUid} replaced by ${newUid}; same session, page text and binary bytes`);
  }
} finally {
  await stopForward();
}
```

### `/tmp/folio-k8s-minio.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: minio
spec:
  replicas: 1
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: minio
  template:
    metadata:
      labels:
        app: minio
    spec:
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
        runAsGroup: 65532
        fsGroup: 65532
      containers:
        - name: minio
          image: cgr.dev/chainguard/minio@sha256:0f95aa412a12351a95bb43c3b54b66440eb0aa022bb3f3458942678a489e915b
          imagePullPolicy: Never
          args: [server, /data]
          env:
            - name: MINIO_ROOT_USER
              valueFrom:
                secretKeyRef:
                  name: folio-minio
                  key: S3_ACCESS_KEY
            - name: MINIO_ROOT_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: folio-minio
                  key: S3_SECRET_KEY
          ports:
            - name: s3
              containerPort: 9000
          readinessProbe:
            httpGet:
              path: /minio/health/ready
              port: s3
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: '1'
              memory: 512Mi
          volumeMounts:
            - name: data
              mountPath: /data
      volumes:
        - name: data
          emptyDir: {}
---
apiVersion: v1
kind: Service
metadata:
  name: minio
spec:
  selector:
    app: minio
  ports:
    - name: s3
      port: 9000
      targetPort: s3
```

### `/tmp/folio-k8s-s3.yaml`

```yaml
folio:
  assetBackend: s3
  s3:
    endpoint: http://minio:9000
    region: us-east-1
    bucket: folio-smoke
    secretName: folio-minio
```

### `/tmp/folio-k8s-bucket.mjs`

```javascript
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const env = { ...process.env, KUBECONFIG: `${process.env.HOME}/.kube/isolated/orbstack.yaml` };
const common = ['--context', 'orbstack', '-n', 'folio-k8s-smoke'];
const secret = spawnSync('kubectl', [...common, 'get', 'secret', 'folio-minio', '-o', 'json'], { env, encoding: 'utf8' });
assert.equal(secret.status, 0, 'read local-only MinIO Secret');
const { data } = JSON.parse(secret.stdout);
const credentials = {accessKeyId: Buffer.from(data.S3_ACCESS_KEY,'base64').toString(), secretAccessKey: Buffer.from(data.S3_SECRET_KEY,'base64').toString()};
const operation = process.argv[2] === 'create'
  ? `await client.send(new CreateBucketCommand({Bucket:'folio-smoke'})); console.log('Private test bucket created');`
  : `const r=await client.send(new ListObjectsV2Command({Bucket:'folio-smoke'})); if(r.KeyCount!==2) throw new Error('Expected two objects'); console.log('MinIO object count:',r.KeyCount); for(const o of r.Contents) console.log(o.Key, o.Size);`;
const r = spawnSync('kubectl', [...common, 'exec', '-i', 'deployment/folio', '--', 'node', '--input-type=module'], { env, encoding: 'utf8', input: `import {S3Client,CreateBucketCommand,ListObjectsV2Command} from '@aws-sdk/client-s3'; const client=new S3Client({endpoint:'http://minio:9000',region:'us-east-1',forcePathStyle:true,credentials:${JSON.stringify(credentials)}}); ${operation}` });
assert.equal(r.status, 0, `MinIO operation failed: ${r.stderr}`);
process.stdout.write(r.stdout);
```

### `/tmp/folio-k8s-assets-tests.mjs`

```javascript
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import net from 'node:net';
import assert from 'node:assert/strict';
const env={...process.env,KUBECONFIG:`${process.env.HOME}/.kube/isolated/orbstack.yaml`};
const common=['--context','orbstack','-n','folio-k8s-smoke'];
const r=spawnSync('kubectl',[...common,'get','secret','folio-secrets','-o','json'],{env,encoding:'utf8'});
assert.equal(r.status,0);
const password=Buffer.from(JSON.parse(r.stdout).data.POSTGRES_PASSWORD,'base64').toString();
const forward=spawn('kubectl',[...common,'port-forward','--address','127.0.0.1','svc/folio-postgres','15489:5432'],{env,stdio:'ignore'});
console.log(`Postgres port-forward PID ${forward.pid}`);
try {
 for(let i=0;i<100;i++) {
  const ready=await new Promise(resolve=>{const s=net.connect(15489,'127.0.0.1');s.on('connect',()=>{s.destroy();resolve(true)});s.on('error',()=>resolve(false));});
  if(ready) break;
  assert.notEqual(i,99,'Postgres port-forward timeout');
  await setTimeout(300);
 }
 const tests=spawn('npm',['test','--','server/assets.test.ts','server/assets.s3.test.ts'],{env:{...env,DATABASE_URL:`postgresql://folio:${password}@127.0.0.1:15489/folio`},stdio:'inherit'});
 const [code]=await once(tests,'exit');
 process.exitCode=code;
} finally {
 const end=once(forward,'exit');forward.kill('SIGTERM');await end;
}
```

### Commands in run order

All commands below returned 0 unless marked as an expected regression or
validation failure. The two first regression invocations use the same test;
only the second runs after the one-line `server/assets.ts` fix.

```sh
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack config get-contexts
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack get nodes
sfw npm ci --no-audit --no-fund
npm test -- server/assets.s3.test.ts
# Before the fix: exit 1, one AWS addressing failure and one custom-endpoint pass.
npm test -- server/assets.s3.test.ts
# After the fix: exit 0, 2/2 pass.
npm run typecheck
docker --context orbstack build --progress=plain -t folio:k8s-orbstack-1362615 . > /tmp/folio-k8s-build.log 2>&1
node /tmp/folio-k8s-setup.mjs
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack lint deploy/chart/folio -f /tmp/folio-k8s-local.yaml
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack install folio deploy/chart/folio -n folio-k8s-smoke -f /tmp/folio-k8s-local.yaml --wait --timeout 4m
node /tmp/folio-k8s-smoke.mjs
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke exec deployment/folio -- sh -c 'test -d /app/data/assets && test "$(id -u)" = 1000'
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke exec folio-postgres-0 -- psql -U folio -d folio -Atc 'SELECT count(*) FROM page_content; SELECT count(*) FROM assets;'
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke apply -f /tmp/folio-k8s-minio.yaml
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke rollout status deployment/minio --timeout=120s
node /tmp/folio-k8s-bucket.mjs create
# Reset only this run's disposable database so the unchanged smoke can bootstrap.
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke scale deployment/folio --replicas=0
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke wait --for=delete pod -l app.kubernetes.io/instance=folio,app.kubernetes.io/component=folio --timeout=120s
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke exec folio-postgres-0 -- psql -U folio -d postgres -c 'DROP DATABASE folio WITH (FORCE);'
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke exec folio-postgres-0 -- psql -U folio -d postgres -c 'CREATE DATABASE folio OWNER folio;'
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack lint deploy/chart/folio -f /tmp/folio-k8s-local.yaml -f /tmp/folio-k8s-s3.yaml
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack upgrade folio deploy/chart/folio -n folio-k8s-smoke -f /tmp/folio-k8s-local.yaml -f /tmp/folio-k8s-s3.yaml --wait --timeout 4m
node /tmp/folio-k8s-smoke.mjs --restart
node /tmp/folio-k8s-bucket.mjs list
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke get deployment folio -o jsonpath='{.spec.replicas}{" "}{.spec.strategy.type}{" "}{.spec.template.spec.serviceAccountName}{"\n"}'
node /tmp/folio-k8s-assets-tests.mjs
```

The smoke wrapper imports the unchanged `deploy/smoke.mjs` with arguments
`http://127.0.0.1:4988 admin@example.com`. It captures the session and readback
bytes in memory. With `--restart`, it deletes the app pod, waits for the new
pod, restarts its port-forward and compares the same page and file.
It stops each port-forward in `finally`. Recorded PIDs were 53393, 74437 and
76432. The asset-test wrapper stopped its Postgres port-forward, PID 85108.

### Render checks

These lint and render commands returned 0. Inspection of the rendered EKS
Deployment confirmed the selected ServiceAccount, one replica, `Recreate`,
Secret-backed URLs and omission of static S3 keys and `S3_ENDPOINT`.

```sh
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack lint deploy/chart/folio -f deploy/chart/folio/examples/eks.yaml
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack template folio deploy/chart/folio -f deploy/chart/folio/examples/eks.yaml > /tmp/folio-k8s-eks.yaml
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack template folio deploy/chart/folio -f deploy/chart/folio/examples/eks.yaml --set externalSecret.enabled=true --set externalSecret.clusterSecretStore=example --set externalSecret.remoteKey=folio > /tmp/folio-k8s-eks-secret.yaml
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack lint deploy/chart/folio -f deploy/chart/folio/examples/values-local.yaml
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack template folio deploy/chart/folio -f deploy/chart/folio/examples/values-local.yaml -f deploy/chart/folio/examples/values-s3.yaml > /tmp/folio-k8s-custom-s3.yaml
git diff --check
```

Both invalid image selections below returned 1 with
`image requires exactly one of digest or tag`:

```sh
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack template folio deploy/chart/folio -f deploy/chart/folio/examples/eks.yaml --set image.tag=local > /dev/null
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack template folio deploy/chart/folio -f deploy/chart/folio/examples/eks.yaml --set image.digest= > /dev/null
```

## Image and file binding

Built image tag: `folio:k8s-orbstack-1362615`, now removed.
Image ID: `sha256:e563abaea6e5227d513c52d43c7b1d470580336eb26f6c947cb53b344a6abac1`.
Architecture: `arm64`. The tag names the base; these hashes bind the changed source.

| File | SHA-256 |
|---|---|
| `server/assets.ts` | `f94818feeb46001cb0e78f41f6580c2332fc9428a46b44e81c12220743ea1321` |
| `server/assets.s3.test.ts` | `d322c6eba7310375fe2ca81d76130d1f15223124b3ad991e8710ca3aa4d39d26` |
| `Dockerfile` | `e6824b88f2c6e2d1f46ba3f3d12d44f66fd41e45c9eb809847e727d236a4eec2` |
| `deploy/smoke.mjs` | `f7140e0a6441631868ff027977b5abf7d01450e204067c0d72bd105d5a95f3c2` |

## Cleanup

These commands returned 0. Namespace and PV readbacks returned no resources.
The image removal reported both the tag and image deleted. MinIO used an
`emptyDir`, so namespace deletion removed its test objects too.

```sh
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml helm --kube-context orbstack uninstall folio -n folio-k8s-smoke --wait --timeout 2m
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack -n folio-k8s-smoke delete pvc --all --wait=true
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack delete namespace folio-k8s-smoke --wait=true --timeout=120s
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack get namespace folio-k8s-smoke --ignore-not-found
KUBECONFIG=$HOME/.kube/isolated/orbstack.yaml kubectl --context orbstack get pv pvc-c0fa1f8e-b038-4ceb-93ec-044611c362c7 pvc-a4bf9b6e-2d3c-4b5e-b9d4-93d372c55f62 --ignore-not-found
docker --context orbstack image rm folio:k8s-orbstack-1362615
```

No new image tag is retained. Existing base images and shared build caches
remain. The named scratch files above, rendered manifests, build log, installed
`node_modules` and local asset-test `data` were removed after recording evidence.
No gate or test process remained in this worktree at cleanup.

`wt mine` returned no owned worktrees. The coordinator supplied this checkout;
it remains at `<workspace>` on the
unmerged, unpushed branch `feat/k8s-chart`. No other checkout was removed.
