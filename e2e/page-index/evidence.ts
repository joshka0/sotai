import assert from 'node:assert/strict';

export type Case = { id: string; name: string; run: () => Promise<void> };

/** A checkpoint of the case did not happen: the interleaving the item needs was not reached. It is not a product assertion. */
export class CheckpointError extends assert.AssertionError {
  constructor(message: string) { super({ message: `CHECKPOINT not reached: ${message}` }); this.name = 'CheckpointError'; }
}

/** The product lacks a column, table or field that ADR 0025 adds. It counts as RED with the reason "not implemented". */
export class NotImplemented extends assert.AssertionError {
  constructor(message: string) { super({ message: `NOT IMPLEMENTED: ${message}` }); this.name = 'NotImplemented'; }
}

/** The item cannot be expressed as an observable test in this gate (reason in the message). */
export class NotExpressed extends Error {
  constructor(message: string) { super(`NOT EXPRESSED: ${message}`); this.name = 'NotExpressed'; }
}
