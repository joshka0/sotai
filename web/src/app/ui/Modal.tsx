import type { ReactNode } from 'react';
import { Modal as HeroModal } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import '../i18n/register';

export interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Optional footer, typically Cancel/Confirm buttons. */
  footer?: ReactNode;
  /** 'md' (default, 34rem as in the kit boards) fits forms and share sheets; 'lg' is for content with real width needs (e.g. the history panel's list+preview). */
  size?: 'md' | 'lg' | 'xl';
}

const SIZE_CLASS: Record<'md' | 'lg' | 'xl', string> = { md: 'max-w-[34rem]', lg: 'max-w-3xl', xl: 'max-w-6xl' };

/**
 * Small centered dialog: backdrop click and Escape both close it. No routing/URL state — purely local UI.
 * The dialog is a header (title), a body and an optional footer band, on the dialog surface.
 * The body has no side margin: HeroUI's -3px margin assumes a padded dialog and made the body wider than this one.
 * HeroUI's Modal portals to document.body, so a caller under a `backdrop-filter` ancestor (the header) cannot
 * turn the backdrop's `position: fixed` into a header-sized box.
 */
export function Modal({ title, onClose, children, footer, size = 'md' }: ModalProps) {
  const { t } = useTranslation('app');

  return (
    <HeroModal.Backdrop
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <HeroModal.Container className="sm:w-full">
        <HeroModal.Dialog className={`${SIZE_CLASS[size]} gap-0 overflow-hidden rounded-2xl border border-edge bg-dialog p-0 shadow-dialog`}>
          <HeroModal.CloseTrigger aria-label={t('ui.close')} />
          <HeroModal.Header className="px-5 pt-[18px] pr-14">
            <HeroModal.Heading className="text-dialog-title font-[650] text-foreground">{title}</HeroModal.Heading>
          </HeroModal.Header>
          <HeroModal.Body className="mx-0 px-5 py-4 text-body text-foreground">{children}</HeroModal.Body>
          {footer && <HeroModal.Footer className="border-t border-edge bg-band px-5 py-3">{footer}</HeroModal.Footer>}
        </HeroModal.Dialog>
      </HeroModal.Container>
    </HeroModal.Backdrop>
  );
}
