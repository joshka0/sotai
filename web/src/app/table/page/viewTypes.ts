import { type HtmlBuilder } from 'foldkit/html';
import { type Message } from './message';

export type Translate = (key: string, options?: Record<string, unknown>) => string;

export type Identity = Readonly<{ id?: string; name: string; username?: string; color: string; colorLight: string }>;

export type Inputs = Readonly<{ t: Translate; identity: Identity }>;

export type H = HtmlBuilder<Message>;
