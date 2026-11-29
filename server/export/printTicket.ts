import { randomBytes } from 'node:crypto';
import type { Request } from '../authz/types.js';

export const PRINT_TICKET_TTL_MS = 60_000;

interface PrintTicket { html: string; request: Request; resources: string[]; expires: number }

const tickets = new Map<string, PrintTicket>();

function sweep(now: number): void {
  for (const [id, ticket] of tickets) if (ticket.expires <= now) tickets.delete(id);
}

export function issuePrintTicket(html: string, request: Request, resources: string[]): string {
  const now = Date.now();
  sweep(now);
  const id = randomBytes(24).toString('hex');
  tickets.set(id, { html, request, resources, expires: now + PRINT_TICKET_TTL_MS });

  return id;
}

export function consumePrintTicket(id: string): PrintTicket | undefined {
  sweep(Date.now());
  const ticket = tickets.get(id);
  tickets.delete(id);

  return ticket;
}
