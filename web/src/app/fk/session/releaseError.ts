export class WidgetReleaseFailed extends Error {
  constructor(readonly failure: unknown) {
    super('A widget root could not be released');
    this.name = 'WidgetReleaseFailed';
  }
}

export class VolatileRetentionFailed extends Error {
  constructor(readonly failure: unknown) {
    super('Offline changes are only in this tab');
    this.name = 'VolatileRetentionFailed';
  }
}

export class UncertainRetentionFailed extends Error {
  constructor(readonly failure: unknown) {
    super('The server may have received offline changes');
    this.name = 'UncertainRetentionFailed';
  }
}

export function recoveryFor(error: unknown): 'retry' | 'volatile' | 'uncertain' | 'reload' {
  if (error instanceof WidgetReleaseFailed) return 'reload';

  if (error instanceof VolatileRetentionFailed) return 'volatile';

  if (error instanceof UncertainRetentionFailed) return 'uncertain';

  return 'retry';
}
