import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { Toast, ToastQueue } from '@heroui/react';
import { usePhone } from './usePhone';

type Tone = 'error' | 'info';

/**
 * Optional trailing action. With `href` it is a link (trash round: the after-restore toast links to the restored
 * page) — a plain <a>, since the toast host sits outside the controlled Router.
 * With `onClick` it is a button (the file-replace toast's «Undo»); the toast closes when it is pressed.
 */
export type ToastAction = { label: string; href: string; onClick?: never } | { label: string; onClick: () => void; href?: never };

interface ToastContent {
  message: string;
  tone: Tone;
  action?: ToastAction;
}

const ToastContext = createContext<((message: string, tone?: Tone, action?: ToastAction) => void) | null>(null);

const ACTION_CLASS = 'mt-1 block truncate font-medium text-accent underline underline-offset-2';

/** App-wide corner toasts, mainly for surfacing failed mutations (create/rename/move/delete). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [queue] = useState(() => new ToastQueue<ToastContent>());

  const show = useCallback(
    (message: string, tone: Tone = 'error', action?: ToastAction) => {
      // a toast carrying an action sticks around longer — it's an offer to act, not just a notice
      queue.add({ message, tone, action }, { timeout: action ? 9000 : 4500 });
    },
    [queue],
  );

  // A bottom toast covers the save bars and the bottom tools, so toasts sit at the top: centred on a phone.
  const phone = usePhone();

  return (
    <ToastContext.Provider value={show}>
      {children}
      <Toast.Provider<ToastContent> queue={queue} placement={phone ? 'top' : 'top end'} width={320}>
        {({ toast }) => {
          const { message, tone, action } = toast.content;

          return (
            <Toast toast={toast} variant={tone === 'error' ? 'danger' : 'default'}>
              <Toast.Content>
                <Toast.Title>{message}</Toast.Title>
                {action?.href !== undefined && (
                  <a href={action.href} className={ACTION_CLASS}>
                    {action.label}
                  </a>
                )}
                {action?.onClick && (
                  <button
                    type="button"
                    onClick={() => {
                      action.onClick();
                      queue.close(toast.key);
                    }}
                    className={ACTION_CLASS}
                  >
                    {action.label}
                  </button>
                )}
              </Toast.Content>
              <Toast.CloseButton />
            </Toast>
          );
        }}
      </Toast.Provider>
    </ToastContext.Provider>
  );
}

/** Returns `show(message, tone?, action?)`. Must be called under <ToastProvider> (mounted once in App). */
export function useToast() {
  const show = useContext(ToastContext);

  if (!show) throw new Error('useToast must be used within <ToastProvider>');

  return show;
}
