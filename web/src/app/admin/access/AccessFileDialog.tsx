import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccessBatchResult, AccessMatrix } from '@shared/accessBatch';
import { request } from '../../api-request';
import { Modal } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { TextArea } from '../../ui/TextArea';
import { accessMatrixKey } from './useAccessSave';
import { batchOf, planAccessFile, type AccessFileChange } from './accessFile';

const EXAMPLE = 'spaces:\n  devops:\n    editor: [AWS-SSO-devops, AWS-SSO-monitoring]\n';

const kindOf = (c: AccessFileChange) => c.from === null ? 'Add' : c.to === null ? 'Remove' : 'Change';

/**
 * Applies an access file: paste or pick the YAML, read the exact group role changes it makes, then apply them
 * all in one atomic batch. The file owns the groups it names; see `planAccessFile`.
 */
export function AccessFileDialog({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const matrix = useQuery({ queryKey: accessMatrixKey, queryFn: () => request<AccessMatrix>('/api/admin/access/matrix') });
  const [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ applied: number } | { failed: string } | { refused: { change: AccessFileChange; reason: string }[] } | null>(null);
  const plan = matrix.data && text.trim() ? planAccessFile(text, matrix.data) : null;
  const changes = plan?.changes ?? [];
  const counts = { Add: 0, Change: 0, Remove: 0 };

  for (const c of changes) counts[kindOf(c)]++;

  async function pick(file: File | undefined) {
    if (!file) return;
    setText(await file.text());
    setOutcome(null);
  }

  async function apply() {
    setBusy(true);

    try {
      const result = await request<AccessBatchResult>('/api/admin/access/batch', { method: 'POST', body: JSON.stringify({ changes: batchOf(changes) }) });

      if (result.ok) {
        await client.invalidateQueries({ queryKey: accessMatrixKey });
        setOutcome({ applied: changes.length });
      } else setOutcome({ refused: result.refusals.map(r => ({ change: changes[r.index], reason: r.reason })) });
    } catch (e) { setOutcome({ failed: e instanceof Error ? e.message : String(e) }); }
    finally { setBusy(false); }
  }

  const ready = plan !== null && plan.errors.length === 0 && changes.length > 0;

  return <Modal size="lg" title="Apply access file" onClose={onClose} footer={<div className="flex w-full items-center justify-end gap-2">
      <Button onPress={onClose}>Close</Button>
      <Button variant="primary" isDisabled={!ready || busy} disabledReason={!ready ? 'Apply turns on when the file is valid and changes something.' : undefined} onPress={() => void apply()}>
        {busy ? 'Applying…' : `Apply ${changes.length} ${changes.length === 1 ? 'change' : 'changes'}`}
      </Button>
    </div>}>
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-body font-medium text-foreground">Access file (YAML)
        <TextArea aria-label="Access file" rows={8} className="font-mono" placeholder={EXAMPLE} value={text} onChange={e => { setText(e.target.value); setOutcome(null); }} />
      </label>
      <label className="flex items-center gap-2 text-body text-foreground">Or pick a file
        <input type="file" accept=".yaml,.yml,text/yaml" onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>

      {matrix.isError && <p role="alert">Could not load current access.</p>}
      {plan && plan.errors.length > 0 && <ul role="alert" className="flex flex-col gap-1 text-small text-danger">
        {plan.errors.map(e => <li key={e}>{e}</li>)}
      </ul>}
      {outcome && 'applied' in outcome && <p role="status">Applied {outcome.applied} {outcome.applied === 1 ? 'change' : 'changes'}. Access now matches the file.</p>}
      {outcome && 'failed' in outcome && <p role="alert">Nothing was applied: {outcome.failed}</p>}
      {outcome && 'refused' in outcome && <div role="alert" className="text-small text-danger">
        <p>Nothing was applied. Refused:</p>
        <ul>{outcome.refused.map(r => <li key={`${r.change?.space}:${r.change?.group}`}>{r.change ? `${r.change.groupName} on ${r.change.spaceName}` : 'A change'}: {r.reason}</li>)}</ul>
      </div>}
      {plan && plan.errors.length === 0 && !(outcome && 'applied' in outcome) && (changes.length === 0
        ? <p role="status">Access already matches the file.</p>
        : <section aria-label="Changes" className="flex flex-col gap-1">
          <p className="text-small text-muted">{counts.Add} to add · {counts.Change} to change · {counts.Remove} to remove</p>
          <table className="w-full text-left text-body">
            <thead><tr className="text-small text-muted"><th>Space</th><th>Group</th><th>Now</th><th>After</th><th></th></tr></thead>
            <tbody>{changes.map(c => <tr key={`${c.space}:${c.group}`}>
              <td>{c.spaceName}</td><td>{c.groupName}</td><td>{c.from ?? '—'}</td><td>{c.to ?? '—'}</td><td>{kindOf(c)}</td>
            </tr>)}</tbody>
          </table>
        </section>)}
    </div>
  </Modal>;
}
