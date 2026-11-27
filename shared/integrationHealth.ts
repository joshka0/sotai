/** Integration checks, as GET /api/admin/integration-health reports them to an instance admin (ADR 0042 preflight). */

export type IntegrationCheckState = 'ok' | 'failing' | 'unknown';

export interface IntegrationCheck {
  /** One entry per configured Entra tenant, in ENTRA_TENANT_ID order. */
  kind: 'graph-domains';
  label: string;
  /** The Graph application permission the check needs. */
  permission: string;
  state: IntegrationCheckState;
  /** When the check last ran in this server process; null until it runs. */
  checkedAt: string | null;
  reason: string | null;
  /** One line that tells the admin what to change; null when nothing is to change. */
  fix: string | null;
}

export interface IntegrationHealth {
  checks: IntegrationCheck[];
  /** False while a check that email resolution needs is failing. */
  emailSharing: boolean;
}
