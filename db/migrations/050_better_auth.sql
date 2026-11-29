-- Sign-in on Better Auth (server/auth/betterAuth.ts). Forward-only.
--
-- 1. Remove the old sign-in data: Folio's own sessions, personal access tokens,
--    the OAuth 2.1 server for MCP, and the Slack/Teams link previews that rode on
--    it. Everybody signs in again; personal access tokens and MCP connections are
--    created again.
-- 2. Better Auth's `user` model is the existing `users` table: users.id stays the
--    user id that about thirty tables reference. Better Auth needs three more
--    columns. Folio's own columns stay as they are.
--    users.password_hash (bcrypt) and users.google_sub are no longer read. They
--    stay until the operator decides how existing password users get a Better
--    Auth credential (parked); dropping them here would lose that data for good.
-- 3. Better Auth's tables. Column names are the snake_case form of Better Auth's
--    field names (Kysely CamelCasePlugin). Better Auth checks this schema at start.
-- 4. bootstrap_admin_claims: FOLIO_BOOTSTRAP_ADMIN_EMAIL signs up once; the row is
--    the atomic "once".
-- 5. Invitations name one email and are used once: email becomes required,
--    max_uses/uses become accepted_at. An old invitation without an email cannot
--    be used under that rule and is deleted.

DROP TABLE IF EXISTS chat_pending_unfurls;
DROP TABLE IF EXISTS chat_connect_pending;
DROP TABLE IF EXISTS chat_links;
DROP TABLE IF EXISTS oauth_tokens;
DROP TABLE IF EXISTS oauth_codes;
DROP TABLE IF EXISTS oauth_grants;
DROP TABLE IF EXISTS oauth_authz_requests;
DROP TABLE IF EXISTS oauth_clients;
DROP TABLE IF EXISTS api_tokens;
DROP TABLE IF EXISTS sessions;

-- 2. users
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS image text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
-- Better Auth compares lower-cased addresses; citext already made them unique case-insensitively.
UPDATE users SET email = lower(email) WHERE email <> lower(email);

-- 3. Better Auth
CREATE TABLE sessions (
  id          uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  expires_at  timestamptz NOT NULL,
  token       text NOT NULL UNIQUE,
  created_at  timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at  timestamptz NOT NULL,
  ip_address  text,
  user_agent  text,
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE accounts (
  id                        uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  account_id                text NOT NULL,
  provider_id               text NOT NULL,
  user_id                   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  access_token              text,
  refresh_token             text,
  id_token                  text,
  access_token_expires_at   timestamptz,
  refresh_token_expires_at  timestamptz,
  scope                     text,
  password                  text,
  created_at                timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at                timestamptz NOT NULL
);
CREATE INDEX accounts_user_id_idx ON accounts (user_id);
-- One local identity per provider subject (Better Auth looks accounts up by this pair).
CREATE UNIQUE INDEX accounts_provider_account_uidx ON accounts (provider_id, account_id);

CREATE TABLE verifications (
  id          uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  identifier  text NOT NULL,
  value       text NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at  timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX verifications_identifier_idx ON verifications (identifier);

-- Personal access tokens. reference_id is the owner's users.id (the plugin also
-- supports organizations, so the column is text); `key` is the hash, never the token.
CREATE TABLE api_keys (
  id                      uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  config_id               text NOT NULL,
  name                    text,
  start                   text,
  reference_id            text NOT NULL,
  prefix                  text,
  key                     text NOT NULL,
  refill_interval         integer,
  refill_amount           integer,
  last_refill_at          timestamptz,
  enabled                 boolean,
  rate_limit_enabled      boolean,
  rate_limit_time_window  integer,
  rate_limit_max          integer,
  request_count           integer,
  remaining               integer,
  last_request            timestamptz,
  expires_at              timestamptz,
  created_at              timestamptz NOT NULL,
  updated_at              timestamptz NOT NULL,
  permissions             text,
  metadata                text
);
CREATE INDEX api_keys_config_id_idx ON api_keys (config_id);
CREATE INDEX api_keys_reference_id_idx ON api_keys (reference_id);
CREATE INDEX api_keys_key_idx ON api_keys (key);

-- The OAuth 2.1 authorization server for /mcp (@better-auth/mcp, @better-auth/oauth-provider).
CREATE TABLE oauth_clients (
  id                                   uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  client_id                            text NOT NULL UNIQUE,
  client_secret                        text,
  client_discovery_id                  text,
  disabled                             boolean,
  skip_consent                         boolean,
  enable_end_session                   boolean,
  subject_type                         text,
  scopes                               jsonb,
  client_credentials_scopes            jsonb,
  user_id                              uuid REFERENCES users (id) ON DELETE CASCADE,
  created_at                           timestamptz,
  updated_at                           timestamptz,
  name                                 text,
  uri                                  text,
  icon                                 text,
  contacts                             jsonb,
  tos                                  text,
  policy                               text,
  software_id                          text,
  software_version                     text,
  software_statement                   text,
  redirect_uris                        jsonb NOT NULL,
  post_logout_redirect_uris            jsonb,
  backchannel_logout_uri               text,
  backchannel_logout_session_required  boolean,
  token_endpoint_auth_method           text,
  application_type                     text,
  jwks                                 text,
  jwks_uri                             text,
  grant_types                          jsonb,
  response_types                       jsonb,
  require_pkce                         boolean,
  dpop_bound_access_tokens             boolean,
  reference_id                         text,
  metadata                             jsonb
);
CREATE INDEX oauth_clients_user_id_idx ON oauth_clients (user_id);

CREATE TABLE oauth_resources (
  id                                 uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  identifier                         text NOT NULL UNIQUE,
  name                               text NOT NULL,
  access_token_ttl                   integer,
  refresh_token_ttl                  integer,
  signing_algorithm                  text,
  signing_key_id                     text,
  allowed_scopes                     jsonb,
  custom_claims                      jsonb,
  dpop_bound_access_tokens_required  boolean,
  disabled                           boolean,
  created_at                         timestamptz,
  updated_at                         timestamptz,
  policy_version                     integer,
  metadata                           jsonb
);

CREATE TABLE oauth_client_resources (
  id           uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  client_id    text NOT NULL REFERENCES oauth_clients (client_id) ON DELETE CASCADE,
  resource_id  text NOT NULL REFERENCES oauth_resources (identifier) ON DELETE CASCADE,
  metadata     jsonb,
  created_at   timestamptz
);
CREATE INDEX oauth_client_resources_client_id_idx ON oauth_client_resources (client_id);
CREATE INDEX oauth_client_resources_resource_id_idx ON oauth_client_resources (resource_id);
CREATE UNIQUE INDEX oauth_client_resources_client_id_resource_id_uidx ON oauth_client_resources (client_id, resource_id);

-- A refresh token outlives the browser session it was approved in (session_id SET NULL).
CREATE TABLE oauth_refresh_tokens (
  id                          uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  token                       text NOT NULL UNIQUE,
  client_id                   text NOT NULL REFERENCES oauth_clients (client_id) ON DELETE CASCADE,
  session_id                  uuid REFERENCES sessions (id) ON DELETE SET NULL,
  user_id                     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  reference_id                text,
  authorization_code_id       text,
  resources                   jsonb,
  requested_user_info_claims  jsonb,
  expires_at                  timestamptz NOT NULL,
  created_at                  timestamptz NOT NULL,
  revoked                     timestamptz,
  rotated_at                  timestamptz,
  rotation_replay_response    text,
  rotation_replay_expires_at  timestamptz,
  auth_time                   timestamptz,
  confirmation                jsonb,
  scopes                      jsonb NOT NULL
);
CREATE INDEX oauth_refresh_tokens_client_id_idx ON oauth_refresh_tokens (client_id);
CREATE INDEX oauth_refresh_tokens_session_id_idx ON oauth_refresh_tokens (session_id);
CREATE INDEX oauth_refresh_tokens_user_id_idx ON oauth_refresh_tokens (user_id);
CREATE INDEX oauth_refresh_tokens_authorization_code_id_idx ON oauth_refresh_tokens (authorization_code_id);

CREATE TABLE oauth_access_tokens (
  id                          uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  token                       text NOT NULL UNIQUE,
  client_id                   text NOT NULL REFERENCES oauth_clients (client_id) ON DELETE CASCADE,
  session_id                  uuid REFERENCES sessions (id) ON DELETE SET NULL,
  user_id                     uuid REFERENCES users (id) ON DELETE CASCADE,
  reference_id                text,
  authorization_code_id       text,
  resources                   jsonb,
  requested_user_info_claims  jsonb,
  refresh_id                  uuid REFERENCES oauth_refresh_tokens (id) ON DELETE CASCADE,
  expires_at                  timestamptz NOT NULL,
  created_at                  timestamptz NOT NULL,
  revoked                     timestamptz,
  confirmation                jsonb,
  scopes                      jsonb NOT NULL
);
CREATE INDEX oauth_access_tokens_client_id_idx ON oauth_access_tokens (client_id);
CREATE INDEX oauth_access_tokens_session_id_idx ON oauth_access_tokens (session_id);
CREATE INDEX oauth_access_tokens_user_id_idx ON oauth_access_tokens (user_id);
CREATE INDEX oauth_access_tokens_authorization_code_id_idx ON oauth_access_tokens (authorization_code_id);
CREATE INDEX oauth_access_tokens_refresh_id_idx ON oauth_access_tokens (refresh_id);

-- One row per approved connection ("Connected apps"); revoking deletes it and its tokens.
CREATE TABLE oauth_consents (
  id                          uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  client_id                   text NOT NULL REFERENCES oauth_clients (client_id) ON DELETE CASCADE,
  user_id                     uuid REFERENCES users (id) ON DELETE CASCADE,
  reference_id                text,
  resources                   jsonb,
  requested_user_info_claims  jsonb,
  scopes                      jsonb NOT NULL,
  created_at                  timestamptz NOT NULL,
  updated_at                  timestamptz NOT NULL
);
CREATE INDEX oauth_consents_client_id_idx ON oauth_consents (client_id);
CREATE INDEX oauth_consents_user_id_idx ON oauth_consents (user_id);

-- Single-use tombstones for client assertions (private_key_jwt); unused while Folio has public clients only.
CREATE TABLE oauth_client_assertion (
  id          uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  expires_at  timestamptz NOT NULL
);

-- 4. The one-time bootstrap sign-up.
CREATE TABLE bootstrap_admin_claims (
  email       citext PRIMARY KEY,
  claimed_at  timestamptz NOT NULL DEFAULT now()
);

-- 5. Invitations: one email, one use.
DELETE FROM invites WHERE email IS NULL;
UPDATE invites SET email = lower(email);
ALTER TABLE invites ALTER COLUMN email SET NOT NULL;
ALTER TABLE invites ADD COLUMN accepted_at timestamptz;
UPDATE invites SET accepted_at = now() WHERE max_uses <> 0 AND uses >= max_uses;
ALTER TABLE invites DROP COLUMN max_uses;
ALTER TABLE invites DROP COLUMN uses;
