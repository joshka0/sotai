import { buttonVariants } from '@heroui/styles';
import { type Attribute, type ChildAttribute, type Html, type HtmlBuilder } from 'foldkit/html';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export type ButtonConfig<Message> = Readonly<{
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  isIconOnly?: boolean;
  isDisabled?: boolean;
  onClick?: Message;
  className?: string;
  attributes?: ReadonlyArray<Attribute<Message> | ChildAttribute>;
}>;

const KIT_CLASS: Record<ButtonVariant, string> = {
  primary: 'kit-button kit-button--primary',
  secondary: 'kit-button kit-button--secondary',
  danger: 'kit-button kit-button--danger',
  ghost: 'kit-button',
};

/** The class string of the kit button, for an element that only looks like a button (a link, a menu trigger). */
export const buttonClass = (variant: ButtonVariant = 'secondary', size: 'sm' | 'md' = 'md', isIconOnly = false, className = ''): string =>
  `${buttonVariants({ variant, size, isIconOnly })} ${KIT_CLASS[variant]} ${className}`.trim();

/**
 * The kit button: HeroUI's look on a native button. Not Foldkit's Button: its disabled state is `aria-disabled`,
 * so a disabled button stays in the Tab order. Native `disabled` removes it, as React Aria does.
 */
export const button = <Message>(h: HtmlBuilder<Message>, config: ButtonConfig<Message>, children: ReadonlyArray<Html | string>): Html =>
  h.button([
    h.Type('button'),
    h.Disabled(config.isDisabled ?? false),
    ...(config.onClick === undefined ? [] : [h.OnClick(config.onClick)]),
    ...(config.attributes ?? []),
    h.DataAttribute('slot', 'button'),
    h.Class(buttonClass(config.variant, config.size, config.isIconOnly, config.className)),
  ], children);
