import { Schema } from 'effect';
import { ApiError } from '../api';
import { apiErrorText, type Translate } from '../errorText';

/**
 * What a failed request leaves in a Model: the status and the server's own words, not the error object.
 * The text is made when the view draws, so it follows a language change.
 */
export const Failure = Schema.Struct({ status: Schema.NullOr(Schema.Number), message: Schema.String });

export type Failure = typeof Failure.Type;

export const failureOf = (error: unknown): Failure =>
  error instanceof ApiError ? { status: error.status, message: error.message } : { status: null, message: '' };

/** The localized text of a failure, by the same rules as every other request error (errorText.ts). */
export const failureText = (t: Translate, failure: Failure, fallbackKey: string): string =>
  apiErrorText(t, failure.status === null ? null : new ApiError(failure.status, failure.message), fallbackKey);
