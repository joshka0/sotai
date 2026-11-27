/** Editor state used to decide whether selection actions may appear. */
export interface SelectionState {
  selectedElementIds: Readonly<Record<string, boolean>>;
  viewModeEnabled?: boolean;
  activeTool: { type: string };
  cursorButton?: string;
  isResizing?: boolean;
  isRotating?: boolean;
  selectedElementsAreBeingDragged?: boolean;
  editingTextElement?: unknown;
  newElement?: unknown;
  multiElement?: unknown;
  resizingElement?: unknown;
  selectionElement?: unknown;
}

/**
 * True when the editor is in the state in which per-selection affordances (the reaction
 * and "Make heading" buttons) may show: the editor (not View), the selection tool and no
 * gesture in progress (drag, resize, rotate, text editing, drawing a shape).
 */
export function selectionIsIdle(appState: SelectionState): boolean {
  if (appState.viewModeEnabled) return false;

  if (appState.activeTool.type !== 'selection') return false;

  // Same rule Excalidraw uses to suppress its own affordances while the user is mid-gesture.
  return !(
    appState.cursorButton === 'down' ||
    appState.isResizing ||
    appState.isRotating ||
    appState.selectedElementsAreBeingDragged ||
    appState.editingTextElement ||
    appState.newElement ||
    appState.multiElement ||
    appState.resizingElement ||
    appState.selectionElement
  );
}
