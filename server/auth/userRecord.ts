import type { User, UiLanguage } from '../../shared/contracts.js';

export interface UserRow {
  id: string;
  email: string;
  name: string;
  is_admin: boolean;
  disabled: boolean;
  created_at: string;
  /** Round 10: NULL = no preference set — callers fall back to DEFAULT_UI_LANGUAGE. */
  lang: string | null;
  /** Round 15: NULL = no @mention handle chosen yet. Always already lower-case (see updateUsername). */
  username: string | null;
  /** 039: a built-in system account (the public visitor), never a person. */
  is_system: boolean;
  dismissed_hints: User['dismissedHints'];
}

export function rowToUser(row: UserRow): User {
  return {
    dismissedHints: row.dismissed_hints ?? [],
    id: row.id,
    email: row.email,
    name: row.name,
    isAdmin: row.is_admin,
    disabled: row.disabled,
    createdAt: new Date(row.created_at).toISOString(),
    // DB CHECK constraint already guarantees this is a UiLanguage or null; the
    // cast just tells TS what the CHECK already enforces at the DB layer.
    lang: (row.lang as UiLanguage | null) ?? undefined,
    username: row.username ?? undefined,
    // Only ever present (true) on a system account: a real person's user JSON stays exactly as before.
    ...(row.is_system ? { isSystem: true } : {}),
  };
}

/** The user record Better Auth returns (getSession, sign-in), in Sotai's User shape. */
export function userFromAuthRecord(record: {
  id: string;
  email: string;
  name: string;
  createdAt: Date | string;
  isAdmin?: boolean | null;
  disabled?: boolean | null;
  lang?: string | null;
  username?: string | null;
  isSystem?: boolean | null;
}): User {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    isAdmin: record.isAdmin === true,
    disabled: record.disabled === true,
    createdAt: new Date(record.createdAt).toISOString(),
    lang: (record.lang as UiLanguage | null) ?? undefined,
    username: record.username ?? undefined,
    ...(record.isSystem ? { isSystem: true } : {}),
  };
}
