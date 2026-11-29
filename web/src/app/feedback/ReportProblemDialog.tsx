import { useEffect, useRef, useState } from 'react';
import type { ClipboardEvent } from 'react';
import { useLocation } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ImagePlus, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';
import { describePath, isReplayAvailable, MAX_IMAGE_BYTES, REPLAY_UNMASK_CLASS, sendFeedback } from '../../sentry';
import '../i18n/register';
import { Checkbox } from '../ui/Checkbox';
import { TextArea } from '../ui/TextArea';

export interface ReportProblemDialogProps {
  onClose: () => void;
  /** The Sentry event of the error screen the person is reporting from; the report is linked to it. */
  eventId?: string;
}

function firstImage(files: FileList | File[] | null | undefined): File | null {
  for (const file of Array.from(files ?? [])) if (file.type.startsWith('image/')) return file;

  return null;
}

/**
 * "Report a problem": a message, an optional screenshot (picked or pasted), and the page the person is on. Goes to
 * Sentry only (web/src/sentry). The menu offers it only while error reporting is configured.
 */
export function ReportProblemDialog({ onClose, eventId }: ReportProblemDialogProps) {
  const { t } = useTranslation('app');
  const toast = useToast();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const replayAvailable = isReplayAvailable();
  const [attachReplay, setAttachReplay] = useState(true);
  const [replayInfo, setReplayInfo] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!image) {
      setPreview(null);

      return;
    }

    const url = URL.createObjectURL(image);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [image]);

  function pick(file: File | null) {
    if (!file) return;

    if (file.size > MAX_IMAGE_BYTES) {
      setError(t('feedback.tooLarge'));

      return;
    }

    setError(null);
    setImage(file);
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const file = firstImage(event.clipboardData.files);

    if (!file) return;
    event.preventDefault();
    pick(file);
  }

  async function submit() {
    const text = message.trim();

    if (!text || sending) return;
    setSending(true);
    setError(null);

    try {
      const pageId = /^\/s\/[^/]+\/p\/([^/]+)/.exec(location.pathname)?.[1];
      const cached = pageId ? queryClient.getQueryData<{ kind?: string }>(['page', decodeURIComponent(pageId)]) : undefined;
      await sendFeedback({
        message: text,
        context: describePath(location.pathname, cached?.kind),
        image,
        ...(eventId ? { associatedEventId: eventId } : {}),
        attachReplay: replayAvailable && attachReplay,
      });
      toast(t('feedback.thanks'), 'info');
      onClose();
    } catch {
      setError(t('feedback.failed'));
      setSending(false);
    }
  }

  return (
    <Modal
      title={t('feedback.title')}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-sm text-muted hover:bg-surface-muted dark:text-muted dark:hover:bg-surface-muted">
            {t('ui.cancel')}
          </button>
          <button
            type="button"
            disabled={!message.trim() || sending}
            onClick={() => void submit()}
            className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
          >
            {sending ? t('feedback.sending') : t('feedback.send')}
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted dark:text-muted">{t('feedback.messageLabel')}</span>
          <TextArea
            autoFocus
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onPaste={onPaste}
            rows={5}
            maxLength={5000}
            placeholder={t('feedback.messagePlaceholder')}
          />
        </label>
        <div>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            data-testid="feedback-file"
            onChange={(e) => {
              pick(firstImage(e.target.files));
              e.target.value = '';
            }}
          />
          {preview && image ? (
            <div className="flex items-center gap-2">
              <img src={preview} alt="" className="h-14 w-20 rounded border border-border object-cover dark:border-border" />
              <span className="min-w-0 flex-1 truncate text-xs text-muted">{image.name}</span>
              <button type="button" aria-label={t('feedback.removeImage')} onClick={() => setImage(null)} className="rounded p-1 text-muted hover:bg-surface-muted dark:hover:bg-surface-muted">
                <X size={14} />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-border px-2.5 py-1.5 text-xs text-muted hover:bg-surface-muted dark:border-border dark:text-muted dark:hover:bg-surface-muted">
              <ImagePlus size={14} />
              {t('feedback.attach')}
            </button>
          )}
        </div>
        {replayAvailable && (
          <div className={`text-xs ${REPLAY_UNMASK_CLASS}`}>
            <Checkbox checked={attachReplay} onChange={setAttachReplay} label={t('feedback.attachReplay')} />
            <button
              type="button"
              aria-expanded={replayInfo}
              onClick={() => setReplayInfo((v) => !v)}
              className="ml-6 mt-1 text-muted underline underline-offset-2 hover:text-foreground dark:text-muted dark:hover:text-foreground"
            >
              {t('feedback.replayWhat')}
            </button>
            {replayInfo && (
              <p role="note" className="ml-6 mt-1 text-muted dark:text-muted">
                {t('feedback.replayInfo')}
              </p>
            )}
          </div>
        )}
        {eventId && <p className="text-xs text-muted dark:text-muted">{t('feedback.forError')}</p>}
        <p className="text-xs text-muted dark:text-muted">{t('feedback.privacy')}</p>
        {error && (
          <p role="alert" className="text-xs text-danger dark:text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
