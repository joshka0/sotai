import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/Button';

/**
 * One interactive part of an assistant answer (ADR 0048): an `openui` program
 * drawn by the shared frame module in a sandboxed frame. The label, the Stop
 * control and the link confirmation are drawn here, outside the frame.
 */
export function AssistantAnswerUi({ program, complete }: { program: string; complete: boolean }) {
  const { t } = useTranslation('app');
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [link, setLink] = useState<{ url: string; allowed: boolean } | null>(null);

  useEffect(() => {
    if (!complete || stopped || failed || !host.current) return;
    const container = host.current;
    let handle: { destroy(): void } | null = null;
    let cancelled = false;
    // The frame module and its inlined renderer load only when an answer has a program.
    void import('../ui/openui/answerFrame').then(({ mountAnswerFrame }) => {
      if (cancelled) return;
      handle = mountAnswerFrame(container, {
        program,
        theme: currentTheme(),
        onOpenLink: setLink,
        onFailed: () => setFailed(true),
      });
    });

    return () => {
      cancelled = true;
      handle?.destroy();
    };
  }, [program, complete, stopped, failed]);

  if (!complete) {
    return (
      <p data-testid="assistant-openui-placeholder" className="my-1 text-xs text-muted">
        {t('assistant.chat.interactive.building')}
      </p>
    );
  }

  if (failed) {
    return (
      <pre data-testid="assistant-openui-fallback" className="my-1 overflow-x-auto rounded-md bg-surface-muted p-2 text-[13px]">
        <code>{program}</code>
      </pre>
    );
  }

  return (
    <div data-testid="assistant-openui" className="my-2 rounded-md border border-border p-2">
      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted">
        <span>{t('assistant.chat.interactive.label')}</span>
        {!stopped && (
          <button type="button" data-testid="assistant-openui-stop" className="underline" onClick={() => setStopped(true)}>
            {t('assistant.chat.interactive.stop')}
          </button>
        )}
      </div>
      {stopped ? <p className="text-xs text-muted">{t('assistant.chat.interactive.stopped')}</p> : <div ref={host} />}
      {link && (
        <div data-testid="assistant-openui-link" className="mt-2 rounded-md border border-border p-2 text-xs">
          <p className="mb-1">{link.allowed ? t('assistant.chat.interactive.linkConfirm') : t('assistant.chat.interactive.linkRefused')}</p>
          <code className="block break-all">{link.url}</code>
          <div className="mt-2 flex gap-2">
            {link.allowed && (
              <Button
                data-testid="assistant-openui-link-open"
                size="sm"
                onPress={() => {
                  void import('../ui/openui/answerFrame').then(({ openAnswerLink }) => openAnswerLink(link.url));
                  setLink(null);
                }}
              >
                {t('assistant.chat.interactive.linkOpen')}
              </Button>
            )}
            <Button size="sm" onPress={() => setLink(null)}>
              {t('assistant.chat.interactive.linkCancel')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The app's effective theme: `data-theme` wins, else the OS preference (web/src/app/settings.tsx). */
function currentTheme(): 'light' | 'dark' {
  const chosen = document.documentElement.getAttribute('data-theme');

  if (chosen === 'dark' || chosen === 'light') return chosen;

  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
