/**
 * The title dialog of `/task` (task-page.ts): one text field, built on the same
 * ModalShell as the mermaid dialog. Enter or Ctrl/Cmd+Enter creates, Esc cancels.
 * An empty title cannot be created.
 */
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaskTitleRequest } from './editor-services';
import { LabeledInput } from '../app/ui/LabeledInput';
import { NS } from './i18n';
import { ModalShell } from './modal-shell';

export function TaskTitleModal({ request, onClose }: { request: TaskTitleRequest; onClose: () => void }) {
  const { t } = useTranslation(NS);
  const [title, setTitle] = useState(request.initial);

  const cancel = useCallback(() => {
    onClose();
    request.onCancel();
  }, [onClose, request]);

  const save = useCallback(() => {
    const trimmed = title.trim();

    if (trimmed === '') return;
    onClose();
    request.onSubmit(trimmed);
  }, [title, onClose, request]);

  return (
    <ModalShell
      ariaLabel={t('slash.taskPage.modalAria')}
      title={t('slash.taskPage.modalTitle')}
      closeLabel={t('slash.taskPage.close')}
      hint={t('slash.taskPage.hint')}
      cancelLabel={t('slash.taskPage.cancel')}
      saveLabel={t('slash.taskPage.create')}
      onCancel={cancel}
      onSave={save}
      bodyClassName="sotai-modal__body--single"
      compact
    >
      <div style={{ padding: '1rem' }}>
        <LabeledInput
          autoFocus
          label={t('slash.taskPage.prompt')}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              save();
            }
          }}
          onFocus={(event) => event.currentTarget.select()}
        />
      </div>
    </ModalShell>
  );
}

export function useTaskTitleModal() {
  const [request, setRequest] = useState<TaskTitleRequest | null>(null);
  const services = useMemo(() => ({ askTaskTitle: setRequest }), []);
  const close = useCallback(() => setRequest(null), []);

  return { request, services, close };
}
