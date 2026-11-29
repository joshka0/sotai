import type { InputHTMLAttributes } from 'react';
import { Input } from '@heroui/react';

export interface LabeledInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

/** Labeled text input shared by the auth screens and the admin dialogs. */
export function LabeledInput({ label, ...inputProps }: LabeledInputProps) {
  return (
    <label className="flex flex-col gap-1.5 text-body">
      <span className="font-medium text-foreground">{label}</span>
      <Input fullWidth {...inputProps} />
    </label>
  );
}
