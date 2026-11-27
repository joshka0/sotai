import { useEffect, useState, type ClipboardEvent, type DragEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NS } from './i18n';
import './attachments.css';

export interface ReadingAttachments {
  /** Handlers for the reading surface. */
  surface: { onDragOver: (event: DragEvent) => void; onDrop: (event: DragEvent) => void; onPaste: (event: ClipboardEvent) => void };
  /** The confirmation or the refusal, when a file event happened. */
  prompt: ReactNode;
  /** Files the person chose to attach; the editor inserts them once and calls `taken`. */
  forEditor: readonly File[] | undefined;
  taken: () => void;
}

/**
 * Reading mode has no editor. A file dropped or pasted on the page surface must
 * not navigate the browser, and it must not change the page without a click
 * (operator decision D2): the files wait in this mounted page's memory until the
 * person chooses **Edit to attach files** or discards them. A page change or a
 * reload forgets them. Somebody who cannot edit gets the reason, and nothing is sent.
 */
export function useReadingAttachments(canAttach: boolean, pageId: string, openEditor: () => void): ReadingAttachments {
  const { t } = useTranslation(NS);
  const [files, setFiles] = useState<File[]>([]);
  const [denied, setDenied] = useState(false);
  const [forEditor, setForEditor] = useState<File[]>();
  useEffect(() => {
    setFiles([]);
    setDenied(false);
    setForEditor(undefined);
  }, [pageId]);

  const take = (list: FileList | null | undefined, event: { preventDefault: () => void }) => {
    const chosen = list ? Array.from(list) : [];

    if (chosen.length === 0) return;
    event.preventDefault();

    if (!canAttach) setDenied(true);
    else setFiles((previous) => [...previous, ...chosen]);
  };

  const surface: ReadingAttachments['surface'] = {
    onDragOver: (event) => {
      if (Array.from(event.dataTransfer.types).includes('Files')) event.preventDefault();
    },
    onDrop: (event) => take(event.dataTransfer.files, event),
    onPaste: (event) => take(event.clipboardData.files, event),
  };

  let prompt: ReactNode = null;

  if (denied) {
    prompt = <p role="status" className="sotai-editor__attach-prompt">{t('upload.reading.denied')}</p>;
  } else if (files.length > 0) {
    prompt = (
      <div role="status" className="sotai-editor__attach-prompt">
        <span>{t('upload.reading.ready', { count: files.length })}</span>
        <button type="button" onClick={() => { setForEditor(files); setFiles([]); openEditor(); }}>{t('upload.reading.edit')}</button>
        <button type="button" onClick={() => setFiles([])}>{t('upload.reading.discard')}</button>
      </div>
    );
  }

  return { surface, prompt, forEditor, taken: () => setForEditor(undefined) };
}
