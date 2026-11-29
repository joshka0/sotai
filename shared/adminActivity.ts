export interface AdminActivityItem {
  id: string;
  at: string;
  actor: { id: string; name: string; email: string } | null;
  action: string;
  target: string | null;
  meta: Record<string, unknown> | null;
}

export interface AdminActivityResponse {
  items: AdminActivityItem[];
  nextCursor: string | null;
}
