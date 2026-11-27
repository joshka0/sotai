-- Entra delegated MCP callers use the same upload protocol (ADR 0029).
ALTER TABLE asset_upload_sessions
  DROP CONSTRAINT asset_upload_sessions_credential_kind_check,
  ADD CONSTRAINT asset_upload_sessions_credential_kind_check
    CHECK (credential_kind IN ('personalToken', 'mcpOAuth', 'entraDelegated'));
