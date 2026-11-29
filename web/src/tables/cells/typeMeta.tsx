import {
  AlignLeft,
  AtSign,
  CalendarDays,
  CheckSquare,
  Circle,
  Hash,
  Link2,
  Sigma,
  List,
  Type,
} from 'lucide-react';
import type { TableColumn } from '@shared/contracts';

/**
 * Round 26 (DATA TABLES) — the column-type icon shown in every header
 * (spec §17.2: "everything is visible in the header — the type icon, ⓘ with the description").
 *
 * lucide-react is already the app's icon set (see BoardExportMenu, ui/Modal),
 * so no new dependency. Icons are picked to read the same way they do in
 * Notion/Confluence, since that's what the audience recognises:
 * text = "T", longtext = paragraph lines, number = #, date = calendar,
 * checkbox = ticked box, select = list, status = filled dot, user = @,
 * link = chain.
 */

const ICONS: Record<TableColumn['type'], typeof Type> = {
  text: Type,
  longtext: AlignLeft,
  number: Hash,
  date: CalendarDays,
  checkbox: CheckSquare,
  select: List,
  status: Circle,
  user: AtSign,
  link: Link2,
  formula: Sigma,
};

export function ColumnTypeIcon({ type, size = 13 }: { type: TableColumn['type']; size?: number }) {
  const Icon = ICONS[type] ?? Type;

  // aria-hidden: the type is already announced through the header's own
  // accessible text/tooltip; a second announcement per column is noise.
  return <Icon size={size} aria-hidden className="shrink-0 text-muted dark:text-muted" />;
}
