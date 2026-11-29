import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Plus, RotateCcw, X } from 'lucide-react';
import { PALETTE, type ColorBy, type GraphSettings } from './graphModel';
import '../i18n/register';
import { Select } from '../ui/Select';
import { Checkbox } from '../ui/Checkbox';
import { CloseButton } from '../ui/CloseButton';
import { SearchField } from '../ui/SearchField';

export interface GraphControlsProps {
  settings: GraphSettings;
  onChange: (patch: Partial<GraphSettings> | 'reset') => void;
  /** The local graph: depth and direction are offered. */
  local: boolean;
  onClose: () => void;
}

function Section({ title, defaultOpen, children }: { title: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen ?? false);

  return (
    <div className="border-b border-border py-1.5 last:border-b-0 dark:border-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1 rounded px-1 py-1 text-left text-xs font-semibold text-muted hover:bg-surface-muted dark:text-muted dark:hover:bg-surface-muted"
      >
        {open ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
        {title}
      </button>
      {open && <div className="flex flex-col gap-2 px-1 pb-1 pt-1.5">{children}</div>}
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <span title={hint}>
      <Checkbox checked={checked} onChange={onChange} label={label} />
    </span>
  );
}

function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-0.5 text-xs text-foreground dark:text-muted">
      <span className="flex justify-between">
        <span>{label}</span>
        <span className="tabular-nums text-muted">{Number.isInteger(step) ? value : value.toFixed(step < 0.1 ? 2 : 1)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-focus" />
    </label>
  );
}

const inputClass =
  'w-full rounded border border-border bg-surface px-2 py-1 text-xs text-foreground placeholder:text-muted focus:border-accent focus:outline-none dark:border-border dark:bg-surface dark:text-foreground';

/** Obsidian-like settings panel: filters, groups, display, forces; compact, everything remembered per space. */
export function GraphControls({ settings, onChange, local, onClose }: GraphControlsProps) {
  const { t } = useTranslation('app');
  const s = settings;

  const setGroup = (i: number, patch: Partial<{ query: string; color: string }>) =>
    onChange({ groups: s.groups.map((g, j) => (j === i ? { ...g, ...patch } : g)) });

  return (
    <div className="flex max-h-full flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-lg backdrop-blur dark:border-border dark:bg-surface">
      <div className="flex shrink-0 items-center justify-between border-b border-border px-2 py-1.5 dark:border-border">
        <span className="text-xs font-semibold text-foreground dark:text-foreground">{t('graph.settings')}</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onChange('reset')}
            title={t('graph.reset')}
            aria-label={t('graph.reset')}
            className="rounded p-1 text-muted hover:bg-surface-muted hover:text-foreground dark:hover:bg-surface-muted dark:hover:text-foreground"
          >
            <RotateCcw size={13} />
          </button>
          <CloseButton onPress={onClose} title={t('ui.close')} aria-label={t('ui.close')} />
        </div>
      </div>
      <div className="min-h-0 overflow-y-auto px-2">
        {local && (
          <Section title={t('graph.local.title')} defaultOpen>
            <Slider label={t('graph.local.depth')} value={s.depth} min={1} max={3} step={1} onChange={(depth) => onChange({ depth })} />
            <label className="flex items-center justify-between gap-2 text-xs text-foreground dark:text-muted">
              <span>{t('graph.local.direction')}</span>
              <Select size="sm" className="w-auto" value={s.direction} onChange={(e) => onChange({ direction: e.target.value as GraphSettings['direction'] })}>
                <option value="both">{t('graph.local.both')}</option>
                <option value="out">{t('graph.local.out')}</option>
                <option value="in">{t('graph.local.in')}</option>
              </Select>
            </label>
          </Section>
        )}
        <Section title={t('graph.filters.title')} defaultOpen>
          <SearchField
            value={s.search}
            onChange={(search) => onChange({ search })}
            placeholder={t('graph.filters.search')}
            aria-label={t('graph.filters.search')}
          />
          <p className="text-[11px] leading-snug text-muted">{t('graph.filters.hint')}</p>
          <Toggle label={t('graph.filters.tags')} checked={s.showTags} onChange={(showTags) => onChange({ showTags })} />
          <Toggle label={t('graph.filters.files')} checked={s.showFiles} onChange={(showFiles) => onChange({ showFiles })} />
          <Toggle label={t('graph.filters.unresolved')} checked={s.showUnresolved} onChange={(showUnresolved) => onChange({ showUnresolved })} />
          <Toggle label={t('graph.filters.orphans')} checked={s.showOrphans} onChange={(showOrphans) => onChange({ showOrphans })} />
          <Toggle label={t('graph.filters.tree')} hint={t('graph.filters.treeHint')} checked={s.showTree} onChange={(showTree) => onChange({ showTree })} />
        </Section>
        <Section title={t('graph.groups.title')} defaultOpen>
          <label className="flex items-center justify-between gap-2 text-xs text-foreground dark:text-muted">
            <span>{t('graph.groups.colorBy')}</span>
            <Select size="sm" className="w-auto" value={s.colorBy} onChange={(e) => onChange({ colorBy: e.target.value as ColorBy })}>
              <option value="kind">{t('graph.groups.byKind')}</option>
              <option value="folder">{t('graph.groups.byFolder')}</option>
              <option value="tag">{t('graph.groups.byTag')}</option>
              <option value="none">{t('graph.groups.none')}</option>
            </Select>
          </label>
          {s.groups.map((g, i) => (
            <div key={i} className="flex items-center gap-1">
              <input
                type="color"
                value={g.color}
                onChange={(e) => setGroup(i, { color: e.target.value })}
                aria-label={t('graph.groups.color')}
                className="h-6 w-6 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <input value={g.query} onChange={(e) => setGroup(i, { query: e.target.value })} placeholder={t('graph.groups.query')} aria-label={t('graph.groups.query')} className={inputClass} />
              <button
                type="button"
                onClick={() => onChange({ groups: s.groups.filter((_, j) => j !== i) })}
                aria-label={t('graph.groups.remove')}
                title={t('graph.groups.remove')}
                className="rounded p-1 text-muted hover:bg-surface-muted hover:text-foreground dark:hover:bg-surface-muted"
              >
                <X size={12} />
              </button>
            </div>
          ))}
          {s.groups.length < 12 && (
            <button
              type="button"
              onClick={() => onChange({ groups: [...s.groups, { query: '', color: PALETTE[s.groups.length % PALETTE.length] }] })}
              className="flex items-center gap-1 self-start rounded px-1.5 py-1 text-xs text-accent hover:bg-accent-muted dark:text-accent dark:hover:bg-accent-muted"
            >
              <Plus size={12} /> {t('graph.groups.add')}
            </button>
          )}
        </Section>
        <Section title={t('graph.display.title')}>
          <Toggle label={t('graph.display.arrows')} checked={s.arrows} onChange={(arrows) => onChange({ arrows })} />
          <Toggle label={t('graph.display.sizeByDegree')} checked={s.sizeByDegree} onChange={(sizeByDegree) => onChange({ sizeByDegree })} />
          <Slider label={t('graph.display.labelZoom')} value={s.labelZoom} min={0.2} max={4} step={0.1} onChange={(labelZoom) => onChange({ labelZoom })} />
          <Slider label={t('graph.display.nodeSize')} value={s.nodeSize} min={0.4} max={3} step={0.1} onChange={(nodeSize) => onChange({ nodeSize })} />
          <Slider label={t('graph.display.linkThickness')} value={s.linkThickness} min={0.2} max={4} step={0.1} onChange={(linkThickness) => onChange({ linkThickness })} />
        </Section>
        <Section title={t('graph.forces.title')}>
          <Slider label={t('graph.forces.center')} value={s.centerForce} min={0} max={1} step={0.05} onChange={(centerForce) => onChange({ centerForce })} />
          <Slider label={t('graph.forces.repel')} value={s.repelForce} min={0} max={20} step={0.5} onChange={(repelForce) => onChange({ repelForce })} />
          <Slider label={t('graph.forces.link')} value={s.linkForce} min={0} max={1} step={0.05} onChange={(linkForce) => onChange({ linkForce })} />
          <Slider label={t('graph.forces.distance')} value={s.linkDistance} min={10} max={300} step={5} onChange={(linkDistance) => onChange({ linkDistance })} />
        </Section>
      </div>
    </div>
  );
}
