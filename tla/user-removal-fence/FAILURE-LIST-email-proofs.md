# Email-proof writer failures

ADR 0014:26-36 governs every insert, update, upsert and increment.
ADR 0036 keeps proof publication in short authorization transactions.

Exemption: migration 074's `invalidate_user_email_proofs` only drops proofs and
raises `email_refresh_generation` (and the binding revision). It only erases
proofs and writes no personal data, so ADR 0014's fence does not apply.
The database reproduction's `disabled-sync-email-trigger-exemption` case pins
this behavior through the real sync update path.

- A locally disabled owner receives a refresh-generation increment.
- A refresh started while enabled publishes proof after local disable.
- A disabled owner receives an initial tenant binding or a conflict-generation increment.
- A disabled password owner receives a captured or backfilled pinned proof.
- A removed owner's in-flight refresh recreates proof after account deletion.
- A queued writer takes its enabled-user share lock before queue admission.
- A writer takes its account lock before its user lock and cycles with an adapter writer.
- A stale owner lookup fences a different owner from the locked account row.
- A refused writer stops the whole scheduled batch instead of skipping that owner.
- A stale refresh publishes after a newer generation or binding change.
- An enabled owner is incorrectly refused by a deny-all fix.
- A fence-removal mutant passes the same disabled-owner regression.

The database reproduction owns the disabled-refresh regression and enabled/removal controls.
The coordinator's independent author must add cases outside that regression.

## Trigger exemption check (2026-11-16)

`disabled-sync-email-trigger-exemption` publishes a proof for a synced owner,
then commits local disable. The proof still exists before the email update.
The case calls `applyItem` with an `update` item, which calls `updateProfile`.
It supplies matching Graph observations for the new email as data.
The profile email changes and the owner stays disabled. No proof remains.
Binding revision changes from 0 to 1; refresh generation changes from 1 to 2.

The case compares rows before and after the update in these tables:

- `users` and `accounts`. Only the requested email, its update timestamp,
  binding revision and refresh generation may change.
- `sessions`, `oauth_access_tokens`, `oauth_refresh_tokens`, `oauth_consents`,
  `oauth_clients`, `api_keys`, `verifications`.
- `ai_message_feedback`, `ai_conversation_surveys`, `ai_unanswered_questions`,
  `ai_runs`, `ai_conversations`, `ai_messages`.
- `git_credentials`, `confluence_credentials`, `user_assistant_settings`,
  `notifications`, `stars`, `saved_searches`.
- `page_access_grants`, `space_members`, `access_requests`, `share_links`,
  `invites`, `import_jobs`.
- `asset_upload_sessions`, `asset_upload_chunks`, `asset_upload_reservations`.

The proof count is checked separately in `account_email_proofs`.
These checks cover stored row values in the named tables. They do not claim
that no SQL statement touched an unchanged row.

Run command, with a disposable PostgreSQL 18.6 database:

```sh
DATABASE_URL=postgres://postgres@127.0.0.1:32785/trigger_pin \
  node --import tsx tla/user-removal-fence/reproduce-email-proofs.mjs
```

| Run | Exit | Result |
| --- | --- | --- |
| Branch code | 0 | New exemption case and all five existing cases pass. |
| Trigger bypass | 1 | The proof-erasure assertion fails with `1 !== 0`. |
| Restored script | 0 | All six cases pass again. |

The bypass adds `ALTER TABLE users DISABLE TRIGGER invalidate_user_email_proofs`
immediately before `applyItem`, in the disposable test schema only.
The script is restored byte for byte before the final run.
This check changes no product code, migration or model.

`sfw npm ci` exits 0. The first typecheck exits 2 because the licensed HeroUI
modules are absent. After `gondr run -- node node_modules/@heroui-pro/react/dist/postinstall/index.js`
exits 0, `npm run typecheck` exits 0. `npm run lint` exits 0.
