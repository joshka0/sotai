import type { ReactNode } from 'react';
import { AlertDialog } from '@heroui/react';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import '../i18n/register';

export interface ConfirmDialogProps {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Confirm/cancel dialog, e.g. for page deletion: HeroUI's AlertDialog (role `alertdialog`) in the Modal's shell.
 * A destructive one shows a danger icon tile and a danger confirm button. HeroUI's alert dialog ignores Escape and
 * backdrop clicks by default; this one keeps the kit's behaviour, where both cancel.
 */
export function ConfirmDialog({ title, children, confirmLabel, destructive, busy, onConfirm, onCancel }: ConfirmDialogProps) {
  const { t } = useTranslation('app');

  const content = (
    <>
      <AlertDialog.Header>
        <AlertDialog.Heading className="text-dialog-title font-[650] text-foreground">{title}</AlertDialog.Heading>
      </AlertDialog.Header>
      <AlertDialog.Body className="mt-1.5 text-body text-foreground">{children}</AlertDialog.Body>
    </>
  );

  return (
    <AlertDialog.Backdrop
      isOpen
      isDismissable
      isKeyboardDismissDisabled={false}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialog.Container className="sm:w-full">
        <AlertDialog.Dialog className="max-w-[34rem] gap-0 overflow-hidden rounded-2xl border border-edge bg-dialog p-0 shadow-dialog">
          <AlertDialog.CloseTrigger aria-label={t('ui.close')} />
          {destructive ? (
            <div className="flex gap-3.5 p-5 pr-12">
              <AlertDialog.Icon status="danger" className="rounded-xl bg-danger-muted text-danger">
                <Trash2 size={20} aria-hidden />
              </AlertDialog.Icon>
              <div className="min-w-0 flex-1">{content}</div>
            </div>
          ) : (
            <div className="px-5 pb-4 pt-[18px] pr-14">{content}</div>
          )}
          <AlertDialog.Footer className="border-t border-edge bg-band px-5 py-3">
            <Button variant="secondary" onPress={onCancel}>
              {t('ui.cancel')}
            </Button>
            <Button variant={destructive ? 'danger' : 'primary'} isDisabled={busy} onPress={onConfirm}>
              {busy ? t('ui.pleaseWait') : (confirmLabel ?? t('ui.confirm'))}
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}
