import assert from 'node:assert/strict';
import { Observation, TOOLS, result, denied, CHUNK, MAX, sha, key, success } from './protocol.mjs';
import { fresh, oauth, refresh, literal } from './fixtures.mjs';
import { ident } from './observe.mjs';
import { Formal } from './formal.mjs';
import { WalFull } from './storage-full.mjs';
import { exportPrivacy } from './archive-privacy.mjs';

export function probes(c) {
  const { api, stack, db } = c;
  const formal = new Formal(c.root, c.folder, (value) => stack.clean(value));

  return {
    Observation,
    ident,
    key,
    emptyHash: sha(Buffer.alloc(0)),
    async assistant(mode, target) {
      const output = stack.appNode(
        `
        const {findUserById}=await import('./server/auth/store.ts');
        const {openAssistantTools}=await import('./server/assistant/tools.ts');
        const {buildSotaiMcpServer}=await import('./server/mcp.ts');
        const {Client}=await import('@modelcontextprotocol/sdk/client/index.js');
        const {InMemoryTransport}=await import('@modelcontextprotocol/sdk/inMemory.js');
        const user=await findUserById(process.argv[1]);
        const mode=process.argv[2];const names=JSON.parse(process.argv[3]);
        const handle=await openAssistantTools(user,mode==='public'?'ask':mode,{runId:'gate',conversationId:'gate',space:null,pageId:null,signal:new AbortController().signal,...(mode==='public'?{publicSpace:process.argv[4]}:{})});
        const offered=handle.definitions.map(t=>t.name).filter(n=>names.includes(n));const readAvailable=handle.definitions.some(t=>t.name==='sotai_read_page');await handle.close();
        const server=buildSotaiMcpServer({user,scopes:['read'],tokenId:'assistant',...(mode==='public'?{publicSpace:process.argv[4]}:{})});
        const [a,b]=InMemoryTransport.createLinkedPair();const client=new Client({name:'gate-ask',version:'1'});await Promise.all([client.connect(a),server.connect(b)]);
        const listed=(await client.listTools()).tools.map(t=>t.name).filter(n=>names.includes(n));
        const direct=[];for(const name of names){try{const r=await client.callTool({name,arguments:name===names[0]?JSON.parse(process.argv[5]):{uploadId:'invented-upload-handle-128-bit'}});direct.push({name,denied:r.isError===true});}catch{direct.push({name,denied:true});}}
        await client.close();await server.close();console.log(JSON.stringify({offered,readAvailable,listed,direct}));process.exit(0);
      `,
        [
          c.owner.id,
          mode,
          JSON.stringify(TOOLS),
          target.slug,
          JSON.stringify({ space: target.slug, pageId: target.page, filename: 'ask.bin', size: 0, sha256: sha(Buffer.alloc(0)), retryKey: key() }),
        ],
      );

      const out = JSON.parse(output.trim().split('\n').at(-1));
      assert.equal(out.readAvailable, true, 'assistant catalog must include sotai_read_page');
      assert.deepEqual([...out.listed].sort(), [...TOOLS].sort(), 'MCP tools/list control must include every transfer tool');
      assert.deepEqual(out.offered, []);
      assert.ok(out.direct.every((x) => x.denied));
      c.evidence.push({ assistant: mode, ...out });
    },
    async requireCeiling(f) {
      success(await api.http(`/api/agents/${f.tokenId}`, 'PATCH', { maximum: 'viewer', scopes: null }, { cookie: f.actor.cookie }));
      denied(await api.call(f.token, TOOLS[0], { ...f.s.manifest, retryKey: key() }));
      denied(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)));
    },
    async requireMoves(f) {
      const parent = success(await api.http('/api/folders', 'POST', { parent: f.target.space, name: 'Move folder' }, { cookie: f.actor.cookie }));
      const s = await api.ready(f.token, f.target, Buffer.from('same-space move'));
      success(await api.http(`/api/nodes/${f.target.page}/move`, 'POST', { destination: parent.id }, { cookie: f.actor.cookie }));
      await api.complete(f.token, s.uploadId);
      success(await api.http(`/api/users/${f.actor.id}`, 'PATCH', { isAdmin: true }, { cookie: c.admin.cookie }));
      const renamed = await api.ready(f.token, f.target, Buffer.from('space display-name change'));
      success(await api.http(`/api/admin/spaces/${f.target.slug}`, 'PATCH', { name: 'Renamed specimen space' }, { cookie: f.actor.cookie }));
      await api.complete(f.token, renamed.uploadId);
      const other = success(await api.http('/api/spaces', 'POST', { name: 'Other destination' }, { cookie: f.actor.cookie }));
      const crossing = await api.ready(f.token, f.target, Buffer.from('cross-space refused'));
      success(await api.http(`/api/nodes/${f.target.page}/move`, 'POST', { destination: other.id }, { cookie: f.actor.cookie }));
      denied(await api.call(f.token, TOOLS[3], { uploadId: crossing.uploadId }));
    },
    async clearActive() {
      // External cleanup makes only unfinished, disposable sessions eligible for the product cleanup.
      stack.sql(`UPDATE ${ident(db.session)} SET expires_at=clock_timestamp()-interval '1 second' WHERE state IN ('receiving','ready')`);
      await stack.restart();
      assert.equal(Number(stack.sql(`SELECT count(*) FROM ${ident(db.session)} WHERE state IN ('receiving','ready')`)), 0);
    },
    async clearRecords() {
      if (!db.columns.includes('receipt_expires_at')) throw new Observation('DB2: receipt retention field is unresolved');
      await this.clearActive();
      stack.sql(`UPDATE ${ident(db.session)} SET receipt_expires_at=clock_timestamp()-interval '1 second' WHERE state NOT IN ('receiving','ready')`);
      await stack.restart();
      assert.equal(Number(stack.sql(`SELECT count(*) FROM ${ident(db.session)}`)), 0);
    },
    async requireOAuthIdle() {
      const f = await fresh(c);
      const o = await oauth(api, f.actor);
      const s = await api.begin(o.access, f.target, Buffer.alloc(0));
      const next = await refresh(api, o);
      const after = await api.get(next.access, s.uploadId);
      assert.equal(after.expiresAt, s.expiresAt);
      assert.equal(after.absoluteExpiresAt, s.absoluteExpiresAt);
      await api.cancel(next.access, s.uploadId);
    },
    async requireFormal(row) {
      c.evidence.push(await formal.require(row));
    },
    async requireStorageFull() {
      const f = await fresh(c);
      const bytes = Buffer.alloc(CHUNK + 1, 157);
      bytes.write(key());
      const session = await api.begin(f.token, f.target, bytes);
      result(await api.chunk(f.token, session.uploadId, 0, bytes.subarray(0, CHUNK)));
      const before = db.snapshot();

      const receipt = await new WalFull(stack).run(async () => {
        const outcome = await Promise.allSettled([api.chunk(f.token, session.uploadId, CHUNK, bytes.subarray(CHUNK))]);

        if (outcome[0].status === 'rejected') {
          assert.ok(outcome[0].reason instanceof TypeError, 'only transport refusal is expected during WAL failure');

          return { transportRefused: true };
        }

        const wire = outcome[0].value;
        assert.ok(wire.status >= 400 || wire.body?.error || wire.body?.result?.isError === true, 'full WAL must not acknowledge a successful chunk');

        return { status: wire.status, acknowledged: false };
      });

      assert.equal((await api.get(f.token, session.uploadId)).nextOffset, CHUNK, 'previous acknowledged prefix survives WAL failure');
      assert.equal(db.count(session.uploadId), 1);
      assert.deepEqual(db.snapshot(), before);
      result(await api.chunk(f.token, session.uploadId, CHUNK, bytes.subarray(CHUNK)));
      await api.readback((await api.complete(f.token, session.uploadId)).asset, bytes, { cookie: f.actor.cookie });
      c.evidence.push({ storageFull: receipt });
    },
    async requireExportPrivacy(f) {
      await exportPrivacy(c, f);
    },
  };
}
