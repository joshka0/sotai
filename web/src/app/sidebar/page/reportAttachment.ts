import { MAX_IMAGE_BYTES } from '../../../sentry';

/**
 * The screenshot of the open report. DevTools records every Model and Message, so the file never enters either: this
 * module holds it, with the object URL of its preview, and the Model keeps only the name and that URL. One report is
 * open at a time, so one screenshot is held. `clear` runs when the dialog opens and when it closes.
 */
let held: { file: File; previewUrl: string } | null = null;

export type Held =
  | Readonly<{ _tag: 'Held'; name: string; previewUrl: string }>
  | Readonly<{ _tag: 'TooLarge' }>;

/** The first image of a list: a picked file list or a paste's clipboard. */
export const firstImage = (files: FileList | ReadonlyArray<File> | null | undefined): File | null => {
  for (const file of Array.from(files ?? [])) if (file.type.startsWith('image/')) return file;

  return null;
};

export const clearScreenshot = (): void => {
  if (held) URL.revokeObjectURL(held.previewUrl);
  held = null;
};

/** Keeps the image in place of an earlier one. An image over the size limit changes nothing. */
export const holdScreenshot = (file: File): Held => {
  if (file.size > MAX_IMAGE_BYTES) return { _tag: 'TooLarge' };
  clearScreenshot();
  held = { file, previewUrl: URL.createObjectURL(file) };

  return { _tag: 'Held', name: file.name, previewUrl: held.previewUrl };
};

export const heldScreenshot = (): File | null => held?.file ?? null;
