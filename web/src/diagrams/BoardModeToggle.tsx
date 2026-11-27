import { useTranslation } from 'react-i18next';
import { ToggleButtonGroup } from '../app/ui/ToggleButtonGroup';
import type { BoardMode } from './boardMode';

const MODES: readonly BoardMode[] = ['view', 'edit'];

export interface BoardModeToggleProps {
  mode: BoardMode;
  onSelect: (mode: BoardMode) => void;
}

/** Board's own "View | Edit" switch, rendered top-right, above the board (see BoardCanvas.tsx). */
export function BoardModeToggle({ mode, onSelect }: BoardModeToggleProps) {
  const { t } = useTranslation('diagrams');

  return (
    <ToggleButtonGroup
      className="sentry-unmask pointer-events-auto"
      aria-label={t('board.mode.aria')}
      value={mode}
      onChange={onSelect}
      options={MODES.map((option) => ({ value: option, label: t(`board.mode.${option}`) }))}
    />
  );
}
