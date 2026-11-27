/**
 * The editor's task title dialog (`/task`, editor/task-title-modal.tsx) for a board's Add task button. It is its own
 * chunk with the editor's styles: a base page does not otherwise load them, and the dialog is drawn with them.
 */
import '../editor/editor.css';
import { TaskTitleModal } from '../editor/task-title-modal';
import type { TaskTitleRequest } from '../editor/editor-services';

export default function TaskTitleDialog({ request, onClose }: { request: TaskTitleRequest; onClose: () => void }) {
  return <TaskTitleModal request={request} onClose={onClose} />;
}
