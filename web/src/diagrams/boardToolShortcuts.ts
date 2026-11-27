export const BOARD_TOOL_SHORTCUTS = {
  select: 'V 1', hand: 'H', eraser: 'E 0', laser: 'K', rectangle: 'R 2', diamond: 'D 3', ellipse: 'O 4', arrow: 'A 5',
  line: 'L 6', freedraw: 'P X 7', text: 'T 8', frame: 'F',
} as const;

export type BoardTool = keyof typeof BOARD_TOOL_SHORTCUTS;

export function boardToolForShortcut(key: string): BoardTool | null {
  const normalized = key.toUpperCase();

  for (const tool of ['select', 'hand', 'eraser', 'laser', 'rectangle', 'diamond', 'ellipse', 'arrow', 'line', 'freedraw', 'text', 'frame'] as const) {
    if (BOARD_TOOL_SHORTCUTS[tool].split(' ').includes(normalized)) return tool;
  }

  return null;
}
