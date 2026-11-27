import { useId } from 'react';
import type { ReactNode } from 'react';
import { Button as HeroButton, Tooltip } from '@heroui/react';
import type { ButtonProps as HeroButtonProps } from '@heroui/react';

type HeroVariant = NonNullable<HeroButtonProps['variant']>;

type ClassName = HeroButtonProps['className'];

interface LabeledButtonProps extends Omit<HeroButtonProps, 'variant'> {
  variant?: HeroVariant;
  /** Why the button is disabled. Setting it disables the button and shows the reason under it. */
  disabledReason?: string;
}

interface IconButtonProps extends Omit<HeroButtonProps, 'variant' | 'aria-label' | 'children' | 'isIconOnly'> {
  variant: 'icon';
  /** The button's name: its accessible name and the text of its tooltip. */
  'aria-label': string;
  children: ReactNode;
  /** No fill and no edge until hovered: for a row of small tools (a row's move, remove or clear buttons), where filled buttons would crowd the row. */
  quiet?: boolean;
}

export type ButtonProps = LabeledButtonProps | IconButtonProps;

const KIT_VARIANTS: readonly string[] = ['primary', 'secondary', 'danger'];

function withClass(base: string, className: ClassName): ClassName {
  if (typeof className === 'function') return (values) => `${base} ${className(values)}`;

  return className ? `${base} ${className}` : base;
}

/**
 * The app's button: HeroUI's Button in the kit's four variants. `primary` (one per view), `secondary` (filled
 * with an edge, never bare text), `danger` (deep red fill) and `icon` (needs an `aria-label`, which is also its
 * tooltip; `quiet` drops its fill and edge). Other HeroUI variants pass through unchanged. Use `onPress`, not `onClick`.
 */
export function Button(props: ButtonProps) {
  if (props.variant === 'icon') return <IconButton {...props} />;
  const { variant = 'secondary', disabledReason, className, isDisabled, ...rest } = props;
  const kit = KIT_VARIANTS.includes(variant) ? `kit-button kit-button--${variant}` : undefined;

  const button = (describedBy?: string) => (
    <HeroButton
      variant={variant}
      className={kit ? withClass(kit, className) : className}
      isDisabled={isDisabled || disabledReason !== undefined}
      aria-describedby={describedBy}
      {...rest}
    />
  );

  return disabledReason === undefined ? button() : <WithReason reason={disabledReason} render={button} />;
}

function WithReason({ reason, render }: { reason: string; render: (describedBy: string) => ReactNode }) {
  const id = useId();

  return (
    <span className="inline-flex flex-col items-start gap-1">
      {render(id)}
      <span id={id} className="text-small text-muted">{reason}</span>
    </span>
  );
}

function IconButton({ variant: _variant, quiet, className, children, ...rest }: IconButtonProps) {
  return (
    <Tooltip>
      <HeroButton
        variant={quiet ? 'ghost' : 'secondary'}
        isIconOnly
        className={withClass(quiet ? 'kit-button' : 'kit-button kit-button--icon', className)}
        {...rest}
      >
        {children}
      </HeroButton>
      <Tooltip.Content>{rest['aria-label']}</Tooltip.Content>
    </Tooltip>
  );
}
