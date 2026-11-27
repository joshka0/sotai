/**
 * Minimal transient message shown over the editor when a widget refuses to
 * write (block deleted remotely, source no longer parses, …). Deliberately DOM
 * only: widgets need it from contexts where no React tree is available.
 */
import type { EditorView } from '@codemirror/view';
import './toast.css';

const TIMEOUT_MS = 4000;

/** A toast that offers something stays longer: it is a choice, not a notice. */
const ACTION_TIMEOUT_MS = 9000;

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export function showToast(view: EditorView, message: string, action?: ToastAction): void {
  const host = view.dom.closest('.sotai-editor') ?? view.dom;
  const existing = host.querySelector('.sotai-editor__toast');

  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = 'sotai-editor__toast';
  toast.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = message;
  toast.appendChild(text);

  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sotai-editor__toast-action';
    button.textContent = action.label;
    button.addEventListener('click', () => {
      toast.remove();
      action.onClick();
    });
    toast.appendChild(button);
  }

  host.appendChild(toast);

  setTimeout(() => toast.remove(), action ? ACTION_TIMEOUT_MS : TIMEOUT_MS);
}
