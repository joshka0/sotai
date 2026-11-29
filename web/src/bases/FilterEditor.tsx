import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, X } from 'lucide-react';
import type { BaseFilter } from '@shared/bases/types';
import { FILE_OPS, FILTER_OPS, VALUELESS_OPS, fromFilterNode, toFilterNode, type FilterNode, type FilterOp, type FilterRule } from '@shared/bases/filterModel';
import { Select } from '../app/ui/Select';
import { PropertyInput, inputClass, smallButton, iconButton } from './editorParts';
import './i18n/register';

// ---------------------------------------------------------------------------
// filters
// ---------------------------------------------------------------------------

function RuleEditor({ rule, onChange, listId }: { rule: FilterRule; onChange: (r: FilterRule) => void; listId: string }) {
  const { t } = useTranslation('bases');
  const fileOp = FILE_OPS.has(rule.op);

  return (
    <div className="grid flex-1 grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)]">
      {fileOp ? (
        <span className="self-center px-1 text-xs text-muted dark:text-muted">{t('filter.theFile')}</span>
      ) : (
        <PropertyInput value={rule.property} onChange={(property) => onChange({ ...rule, property })} listId={listId} label={t('filter.property')} />
      )}
      <Select size="sm" className="w-full"
        value={rule.op}
        aria-label={t('filter.operator')}
        onChange={(e) => onChange({ ...rule, op: e.target.value as FilterOp, property: FILE_OPS.has(e.target.value as FilterOp) ? rule.property : rule.property.startsWith('file.') && FILE_OPS.has(rule.op) ? '' : rule.property })}
      >
        {FILTER_OPS.map((op) => (
          <option key={op} value={op}>
            {t(`op.${op}`)}
          </option>
        ))}
      </Select>
      {VALUELESS_OPS.has(rule.op) ? (
        <span />
      ) : (
        <div className="flex gap-1">
          <input value={rule.value} aria-label={t('filter.value')} onChange={(e) => onChange({ ...rule, value: e.target.value })} className={inputClass} type={rule.valueType === 'date' ? 'date' : 'text'} />
          {!fileOp && (
            <Select size="sm" value={rule.valueType} aria-label={t('filter.valueType')} onChange={(e) => onChange({ ...rule, valueType: e.target.value as FilterRule['valueType'] })}>
              {(['text', 'number', 'date', 'bool'] as const).map((vt) => (
                <option key={vt} value={vt}>
                  {t(`valueType.${vt}`)}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}
    </div>
  );
}

function GroupEditor({ node, onChange, onRemove, listId, depth }: { node: FilterNode & { kind: 'group' }; onChange: (n: FilterNode) => void; onRemove?: () => void; listId: string; depth: number }) {
  const { t } = useTranslation('bases');
  const setItem = (i: number, item: FilterNode) => onChange({ ...node, items: node.items.map((x, j) => (j === i ? item : x)) });
  const removeItem = (i: number) => onChange({ ...node, items: node.items.filter((_, j) => j !== i) });
  const add = (item: FilterNode) => onChange({ ...node, items: [...node.items, item] });

  return (
    <div className={`space-y-2 rounded-md ${depth > 0 ? 'border border-border p-2 dark:border-border' : ''}`}>
      <div className="flex items-center gap-2">
        <Select size="sm" value={node.op} aria-label={t('filter.conjunction')} onChange={(e) => onChange({ ...node, op: e.target.value as 'and' | 'or' | 'not' })}>
          <option value="and">{t('filter.and')}</option>
          <option value="or">{t('filter.or')}</option>
          <option value="not">{t('filter.not')}</option>
        </Select>
        {onRemove && (
          <button type="button" className={iconButton} onClick={onRemove} aria-label={t('filter.removeGroup')} title={t('filter.removeGroup')}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
      {node.items.length === 0 && <p className="text-xs text-muted dark:text-muted">{t('filter.emptyGroup')}</p>}
      {node.items.map((item, i) => (
        <div key={i} className="flex items-start gap-1">
          {item.kind === 'group' ? (
            <div className="flex-1">
              <GroupEditor node={item} onChange={(n) => setItem(i, n)} onRemove={() => removeItem(i)} listId={listId} depth={depth + 1} />
            </div>
          ) : (
            <>
              {item.kind === 'rule' ? (
                <RuleEditor rule={item.rule} onChange={(rule) => setItem(i, { kind: 'rule', rule })} listId={listId} />
              ) : (
                <input
                  value={item.text}
                  aria-label={t('filter.expression')}
                  placeholder={t('filter.expressionPlaceholder')}
                  onChange={(e) => setItem(i, { kind: 'raw', text: e.target.value })}
                  className={`${inputClass} flex-1 font-mono text-xs`}
                  spellCheck={false}
                />
              )}
              <button type="button" className={iconButton} onClick={() => removeItem(i)} aria-label={t('filter.remove')} title={t('filter.remove')}>
                <X size={14} />
              </button>
            </>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-1">
        <button type="button" className={smallButton} onClick={() => add({ kind: 'rule', rule: { property: '', op: 'is', value: '', valueType: 'text' } })}>
          <Plus size={12} aria-hidden="true" />
          {t('filter.addCondition')}
        </button>
        {depth < 3 && (
          <button type="button" className={smallButton} onClick={() => add({ kind: 'group', op: 'or', items: [] })}>
            <Plus size={12} aria-hidden="true" />
            {t('filter.addGroup')}
          </button>
        )}
        <button type="button" className={smallButton} onClick={() => add({ kind: 'raw', text: '' })}>
          <Plus size={12} aria-hidden="true" />
          {t('filter.addExpression')}
        </button>
      </div>
    </div>
  );
}

export function FilterSection({ title, hint, filter, onChange, listId }: { title: string; hint: string; filter: BaseFilter | undefined; onChange: (f: BaseFilter | undefined) => void; listId: string }) {
  const [node, setNode] = useState<FilterNode>(() => toFilterNode(filter));

  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs text-muted dark:text-muted">{hint}</p>
      </div>
      <GroupEditor
        node={node as FilterNode & { kind: 'group' }}
        onChange={(n) => {
          setNode(n);
          onChange(fromFilterNode(n));
        }}
        listId={listId}
        depth={0}
      />
    </section>
  );
}
