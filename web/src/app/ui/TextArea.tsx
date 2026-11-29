import type { ComponentProps } from 'react';
import { TextArea as HeroTextArea } from '@heroui/react';

export type TextAreaProps = Omit<ComponentProps<typeof HeroTextArea>, 'className'> & { className?: string };

/**
 * The app's multi-line text field: HeroUI's TextArea at the full width of its column, resizable up and down.
 * It takes the props of a native <textarea> (`value`, `onChange`, `rows`, `maxLength`, `onPaste`) and a ref.
 * Name it with `aria-label` or a <label htmlFor>.
 */
export function TextArea({ className, ...props }: TextAreaProps) {
  return <HeroTextArea fullWidth className={`kit-textarea ${className ?? ''}`} {...props} />;
}
