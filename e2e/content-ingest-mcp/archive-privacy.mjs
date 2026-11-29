import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { sha, key, success } from './protocol.mjs';

// Python's standard ZIP reader checks CRCs and handles ZIP64 without a host package install.
const READER = String.raw`
import sys,json,struct,io,zipfile,hashlib
b=sys.stdin.buffer.read();n=struct.unpack('>I',b[:4])[0];rules=json.loads(b[4:4+n]);data=b[4+n:]
budget=134217728;entries=[];matches=[];public_matches=[]
def inspect(name,data,depth):
 global budget
 budget-=len(data)
 if budget<0: raise ValueError('archive expansion exceeds 128 MiB')
 digest=hashlib.sha256(data).hexdigest()
 if any(x.encode() in data for x in rules['needles']) or digest in rules['hashes']: matches.append(name)
 if any(x.encode() in data for x in rules['publicNeedles']): public_matches.append(name)
 entries.append({'path':name,'size':len(data),'sha256':digest})
 if zipfile.is_zipfile(io.BytesIO(data)):
  if depth>=3: raise ValueError('nested archive depth exceeds three')
  with zipfile.ZipFile(io.BytesIO(data)) as archive:
   for info in archive.infolist():
    if info.is_dir(): continue
    if info.file_size>budget: raise ValueError('archive entry exceeds expansion budget')
    inspect(name+'/'+info.filename,archive.read(info),depth+1)
inspect('response',data,0)
print(json.dumps({'entries':entries,'leaks':matches,'publicMatches':public_matches,'archive':zipfile.is_zipfile(io.BytesIO(data))}))
`;

export function inspectPrivacy(bytes, needles, hashes = [], publicNeedles = []) {
  const header = Buffer.from(JSON.stringify({ needles, hashes, publicNeedles }));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(header.length);

  const output = execFileSync('python3', ['-c', READER], {
    input: Buffer.concat([size, header, bytes]),
    encoding: 'utf8',
    maxBuffer: 2 * 1024 * 1024,
    timeout: 30000,
  });

  const receipt = JSON.parse(output);
  assert.deepEqual(receipt.leaks, [], 'private staged bytes or manifest appeared in decoded response');

  return receipt;
}

export async function exportPrivacy(c, f) {
  const { api, stack } = c;
  const auth = { cookie: f.actor.cookie };
  // A real import supplies a nonempty report. The source serves invented public text only.
  api.secret(stack.password);

  const started = success(
    await api.http(
      '/api/import/confluence',
      'POST',
      {
        pageUrl: 'http://source:4871/wiki/spaces/GATE/pages/1001/Public+report+specimen',
        targetSpace: f.target.slug,
        includeChildren: false,
        auth: { kind: 'pat', token: stack.password },
      },
      auth,
    ),
    'real report fixture import',
  );

  let report;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const until = Date.now() + 45000;

    while (Date.now() < until) {
      const wire = await api.http(`/api/import/jobs/${started.id}`, 'GET', undefined, auth);
      success(wire, 'report read');

      if (['done', 'error'].includes(wire.body.status)) {
        report = wire;
        break;
      }

      await delay(100);
    }

    if (report) break;
    stack.commands.push({ label: 'report-fixture', attempt, timedOut: true, uptime: execFileSync('uptime', { encoding: 'utf8' }).trim() });
  }

  assert.ok(report, 'real report fixture timed out on two unchanged waits');
  assert.equal(report.body.status, 'done');
  assert.ok(report.body.report.imported.length > 0, 'report must contain an actual imported page');
  const needles = [f.s.uploadId, f.s.manifest.sha256, f.bytes.subarray(0, 48).toString()];
  const hashes = [sha(f.bytes), sha(f.bytes.subarray(0, 524288))];
  const receipts = [];

  for (const route of [`/api/import/jobs/${started.id}`, `/api/pages/${f.target.page}/export.md`]) {
    const wire = await api.http(route, 'GET', undefined, auth);
    assert.equal(wire.status, 200);
    receipts.push({ route: route.startsWith('/api/import') ? 'import report' : 'page export', ...inspectPrivacy(wire.bytes, needles, hashes) });
  }

  // Space export requires instance-admin plus explicit space access; neither is inferred.
  success(await api.http(`/api/users/${f.actor.id}`, 'PATCH', { isAdmin: true }, { cookie: c.admin.cookie }));
  const archive = await api.http(`/api/admin/spaces/${f.target.slug}/export.zip`, 'GET', undefined, auth);
  assert.equal(archive.status, 200);
  const decoded = inspectPrivacy(archive.bytes, needles, hashes, ['Public report content sentinel.']);
  assert.equal(decoded.archive, true, 'space export must be a decoded ZIP');
  assert.ok(decoded.entries.length > 1, 'ZIP must contain public page entries');
  assert.ok(decoded.publicMatches.length > 0, 'decoded ZIP must contain the real imported public content');
  const publicHash = sha(Buffer.from('Public report content sentinel.'));
  // Inspect the imported Markdown through its own export as a positive control for public content.
  const imported = await api.http(`/api/pages/${report.body.report.imported[0].id}/export.md`, 'GET', undefined, auth);
  assert.equal(imported.status, 200);
  assert.ok(imported.text.includes('Public report content sentinel.'));
  receipts.push({ route: 'space export', ...decoded, publicContentControl: true, publicSentinelSha256: publicHash });
  c.evidence.push({ privacy: receipts });
}
