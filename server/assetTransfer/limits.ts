/**
 * The frozen MCP transfer bounds (operator decision MT3, ADR 0019). Bounds are
 * inclusive. tla/mcp-transfer binds its model constants to these literals.
 */

/** The largest file, in decoded bytes (operator decision D4). */
export const TRANSFER_MAX_FILE_BYTES = 52428800;

/** Every chunk but the last has exactly this many decoded bytes. */
export const TRANSFER_CHUNK_BYTES = 524288;

export const TRANSFER_MAX_CHUNKS = 100;

/** Canonical padded base64 of one full chunk. */
export const TRANSFER_ENCODED_CHUNK_CHARACTERS = 699052;

export const TRANSFER_USER_SESSIONS = 2;

export const TRANSFER_GLOBAL_SESSIONS = 16;

/** Declared sizes of active sessions, unreceived bytes included. */
export const TRANSFER_USER_RESERVED_BYTES = 104857600;

export const TRANSFER_GLOBAL_RESERVED_BYTES = 838860800;

/** Session records of any state, terminal receipts included. */
export const TRANSFER_USER_RECORDS = 1000;

export const TRANSFER_GLOBAL_RECORDS = 10000;

/** File assemblies across all replicas. Each upload also has one exclusive permit (permits.ts). */
export const TRANSFER_ASSEMBLY_SLOTS = 2;

/** Chunk handlers that decode at the same time in one process. */
export const TRANSFER_DECODES_PER_PROCESS = 4;

export const TRANSFER_IDLE_MS = 3600000;

export const TRANSFER_ABSOLUTE_MS = 86400000;

export const TRANSFER_RECEIPT_MS = 86400000;

export const TRANSFER_CLEANUP_MS = 60000;

/**
 * The detection window of a lost permit connection (MT42 amendment): an
 * application probe on the permit connection, and the same values as the
 * session's TCP keepalive. Whole seconds; INTERVAL is at most IDLE, so the
 * window is IDLE + INTERVAL * COUNT.
 */
export const TRANSFER_PERMIT_PROBE_IDLE_MS = 10000;

export const TRANSFER_PERMIT_PROBE_INTERVAL_MS = 5000;

export const TRANSFER_PERMIT_PROBE_COUNT = 3;

/** Two-int advisory namespaces of the finalization permits. Disjoint from AUTHORIZATION_QUEUE_NAMESPACE (590161). */
export const TRANSFER_UPLOAD_PERMIT_NAMESPACE = 590162;

export const TRANSFER_SLOT_PERMIT_NAMESPACE = 590163;

/**
 * The one lock order of every transfer transaction and of user removal. An
 * operation takes the locks it needs in this order and never another order.
 */
export const TRANSFER_LOCK_ORDER = ['authorizationQueue', 'enabledUser', 'globalReservation', 'userReservation', 'session'] as const;

export type TransferLock = (typeof TRANSFER_LOCK_ORDER)[number];
