/**
 * The steps of a run (ADR 0027): each tool call and reasoning passage, as the
 * client sees them live and as the answer saves them. This module caps and
 * filters a step; runs.ts records it on the run and emits it.
 */
import type { AssistantStep } from '../../shared/contracts.js';

export const STEP_LIMITS = { inputBytes: 4096, outputBytes: 8192, reasoningBytes: 8192, steps: 64 } as const;

/** Cuts `text` to at most `bytes` UTF-8 bytes, never inside a character. */
export function capText(text: string, bytes: number): { text: string; truncated: boolean } {
  const encoded = Buffer.from(text, 'utf8');

  if (encoded.length <= bytes) return { text, truncated: false };
  let end = bytes;

  // A UTF-8 continuation byte is 10xxxxxx: step back to the start of the character it belongs to.
  while (end > 0 && (encoded[end]! & 0xc0) === 0x80) end -= 1;

  return { text: encoded.subarray(0, end).toString('utf8'), truncated: true };
}

/** A tool's input or result as text: a string as it is, anything else as JSON. */
export function stepText(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;

  if (typeof value === 'string') return value;

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * The step as a run records it: values capped, and for a public visitor's run only the tool's name, status and
 * input. Returns null for a step the run does not record (any public reasoning, an empty reasoning passage).
 */
export function recordableStep(step: AssistantStep, publicRun: boolean): AssistantStep | null {
  if (step.kind === 'reasoning') {
    if (publicRun || !step.text.trim()) return null;
    const text = capText(step.text, STEP_LIMITS.reasoningBytes);

    return { kind: 'reasoning', id: step.id, text: text.text, ...(text.truncated || step.truncated ? { truncated: true } : {}) };
  }

  const input = step.input === undefined ? undefined : capText(step.input, STEP_LIMITS.inputBytes);
  const output = step.output === undefined || publicRun ? undefined : capText(step.output, STEP_LIMITS.outputBytes);
  const truncated = step.truncated || input?.truncated || output?.truncated;

  return {
    kind: 'tool',
    id: step.id,
    name: step.name,
    status: step.status,
    ...(input ? { input: input.text } : {}),
    ...(output ? { output: output.text } : {}),
    ...(truncated ? { truncated: true } : {}),
  };
}

/**
 * Adds `step` to `steps`, or replaces the step with its id. Returns false when nothing changed: the step equals the
 * one it replaces (a reasoning passage already at its cap), or the run already has its limit of steps and this one
 * is new, so it is dropped.
 */
export function upsertStep(steps: AssistantStep[], step: AssistantStep): boolean {
  const index = steps.findIndex((existing) => existing.id === step.id);

  if (index >= 0) {
    if (JSON.stringify(steps[index]) === JSON.stringify(step)) return false;
    steps[index] = step;

    return true;
  }

  if (steps.length >= STEP_LIMITS.steps) return false;
  steps.push(step);

  return true;
}
