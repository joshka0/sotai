# User removal gate run

Source: `0c5aa890842d522733c866947db7642e43a6c852`. Baseline: `7b06925b474d5333a6190ba0414b57469ec413ae`.
Command: `npm run gate:user-removal`.
Started: 2026-11-02T02:40:14.425Z. Elapsed: 95053 ms. Budget: 900000 ms.
Results: {"PASS":79,"RED":0,"PREREQUISITE-RED":0,"HARNESS_ERROR":0,"BUDGET":0}. Cleanup complete: true.
Receipt: `artifacts/1793587214425-78073/results.json`.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| U1 | 2 | 2 | PASS |
| U2 | 2 | 2 | PASS |
| U3 | 2 | 2 | PASS |
| U4 | 2 | 2 | PASS |
| U5 | 2 | 2 | PASS |
| U6 | 2 | 2 | PASS |
| A1 | 4 | 4 | PASS |
| A2 | 2 | 2 | PASS |
| A3 | 4 | 4 | PASS |
| A4 | 2 | 2 | PASS |
| A5 | 2 | 2 | PASS |
| A6 | 1 | 1 | PASS |
| W1 | 24 | 24 | PASS |
| W2 | 24 | 24 | PASS |
| W3 | 1 | 1 | PASS |
| W4 | 3 | 3 | PASS |
| W5 | 0 | 0 | NOT RUN |
| R1 | 0 | 0 | NOT RUN |
| R2 | 0 | 0 | NOT RUN |
| R3 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and failure |
|---|---|---|---|
| U1 | admin: every personal table is empty | PASS | ; admin-personal-after.json |
| U2 | admin: user id remains as an anonymous disabled tombstone | PASS | ; admin-tombstone.json |
| U3 | admin: team history, references, bodies and versions retain their ids | PASS | ; admin-team-after.json |
| U4 | admin: API, MCP, presence and rendered screens expose no old identity | PASS | ; target-admin-admin.png; target-admin-page.png; target-admin-history.png; target-admin-access.png; target-admin-identity-observations.json |
| U5 | admin: old cookie, PAT, OAuth access/refresh and open socket stop working | PASS | ; admin-old-credentials.json |
| U6 | admin: old password and OIDC cannot reach the former account | PASS | ; admin-old-signin.json |
| A5 | admin: one removal audit event has actor, target and time without personal data | PASS | ; admin-removal-audit.json |
| A3 | admin: already removed user changes nothing (admin 204, scim 404) | PASS | ; admin-repeat.json |
| U1 | scim: every personal table is empty | PASS | ; scim-personal-after.json |
| U2 | scim: user id remains as an anonymous disabled tombstone | PASS | ; scim-tombstone.json |
| U3 | scim: team history, references, bodies and versions retain their ids | PASS | ; scim-team-after.json |
| U4 | scim: API, MCP, presence and rendered screens expose no old identity | PASS | ; target-scim-admin.png; target-scim-page.png; target-scim-history.png; target-scim-access.png; target-scim-identity-observations.json |
| U5 | scim: old cookie, PAT, OAuth access/refresh and open socket stop working | PASS | ; scim-old-credentials.json |
| U6 | scim: old password and OIDC cannot reach the former account | PASS | ; scim-old-signin.json |
| A5 | scim: one removal audit event has actor, target and time without personal data | PASS | ; scim-removal-audit.json |
| A3 | scim: already removed user changes nothing (admin 204, scim 404) | PASS | ; scim-repeat.json |
| W1 | admin: admitted emoji-star leaves no personal row | PASS | ; W1-emoji-star.json |
| W2 | admin: removal completes with emoji-star in flight | PASS |  |
| W1 | admin: admitted space-star leaves no personal row | PASS | ; W1-space-star.json |
| W2 | admin: removal completes with space-star in flight | PASS |  |
| W1 | admin: admitted page-star leaves no personal row | PASS | ; W1-page-star.json |
| W2 | admin: removal completes with page-star in flight | PASS |  |
| W1 | admin: admitted saved-search leaves no personal row | PASS | ; W1-saved-search.json |
| W2 | admin: removal completes with saved-search in flight | PASS |  |
| W1 | admin: admitted personal-token leaves no personal row | PASS | ; W1-personal-token.json |
| W2 | admin: removal completes with personal-token in flight | PASS |  |
| W1 | admin: admitted agent-token leaves no personal row | PASS | ; W1-agent-token.json |
| W2 | admin: removal completes with agent-token in flight | PASS |  |
| W1 | admin: admitted invite leaves no personal row | PASS | ; W1-invite.json |
| W2 | admin: removal completes with invite in flight | PASS |  |
| W1 | admin: admitted confluence-pat leaves no personal row | PASS | ; W1-confluence-pat.json |
| W2 | admin: removal completes with confluence-pat in flight | PASS |  |
| W1 | admin: admitted confluence-cloud leaves no personal row | PASS | ; W1-confluence-cloud.json |
| W2 | admin: removal completes with confluence-cloud in flight | PASS |  |
| W1 | admin: admitted assistant-model leaves no personal row | PASS | ; W1-assistant-model.json |
| W2 | admin: removal completes with assistant-model in flight | PASS |  |
| W1 | admin: admitted assistant-key leaves no personal row | PASS | ; W1-assistant-key.json |
| W2 | admin: removal completes with assistant-key in flight | PASS |  |
| W1 | admin: admitted oauth-consent leaves no personal row | PASS | ; W1-oauth-consent.json |
| W2 | admin: removal completes with oauth-consent in flight | PASS |  |
| W1 | admin: admitted oauth-refresh-oauth_access_tokens leaves no personal row | PASS | ; W1-oauth-refresh-oauth_access_tokens.json |
| W2 | admin: removal completes with oauth-refresh-oauth_access_tokens in flight | PASS |  |
| W1 | admin: admitted oauth-refresh-oauth_refresh_tokens leaves no personal row | PASS | ; W1-oauth-refresh-oauth_refresh_tokens.json |
| W2 | admin: removal completes with oauth-refresh-oauth_refresh_tokens in flight | PASS |  |
| W1 | admin: admitted conversation-run leaves no personal row | PASS | ; W1-conversation-run.json |
| W2 | admin: removal completes with conversation-run in flight | PASS |  |
| W1 | admin: admitted conversation-stream leaves no personal row | PASS | ; W1-conversation-stream.json |
| W2 | admin: removal completes with conversation-stream in flight | PASS |  |
| W1 | admin: admitted assistant-start-ai_messages leaves no personal row | PASS | ; W1-assistant-start-ai_messages.json |
| W2 | admin: removal completes with assistant-start-ai_messages in flight | PASS |  |
| W1 | admin: admitted assistant-start-ai_runs leaves no personal row | PASS | ; W1-assistant-start-ai_runs.json |
| W2 | admin: removal completes with assistant-start-ai_runs in flight | PASS |  |
| W1 | admin: admitted assistant-feedback leaves no personal row | PASS | ; W1-assistant-feedback.json |
| W2 | admin: removal completes with assistant-feedback in flight | PASS |  |
| W1 | admin: admitted assistant-survey leaves no personal row | PASS | ; W1-assistant-survey.json |
| W2 | admin: removal completes with assistant-survey in flight | PASS |  |
| W1 | admin: admitted notification-delivery leaves no personal row | PASS | ; W1-notification-delivery.json |
| W2 | admin: removal completes with notification-delivery in flight | PASS |  |
| W1 | admin: admitted notification-read leaves no personal row | PASS | ; W1-notification-read.json |
| W2 | admin: removal completes with notification-read in flight | PASS |  |
| W1 | admin: admitted access-request leaves no personal row | PASS | ; W1-access-request.json |
| W2 | admin: removal completes with access-request in flight | PASS |  |
| W1 | admin: admitted share-link leaves no personal row | PASS | ; W1-share-link.json |
| W2 | admin: removal completes with share-link in flight | PASS |  |
| W4 | other user emoji-star completes while target removal waits | PASS | ; W4-emoji-star.json; W4-emoji-star-after-release.json |
| W4 | other user saved-search completes while target removal waits | PASS | ; W4-saved-search.json; W4-saved-search-after-release.json |
| W4 | other user personal-token succeeds after queued removal | PASS | ; W4-personal-token.json; W4-personal-token-after-release.json |
| W3 | live assistant run stops after target removal commits | PASS | ; W3-provider-before.json; W3-after.json |
| A1 | non-admin cannot remove another user | PASS |  |
| A1 | SCIM refuses missing bearer | PASS |  |
| A1 | SCIM refuses wrong bearer | PASS |  |
| A1 | an admin PAT cannot authorize removal | PASS |  |
| A3 | admin: unknown user is 404 without changes | PASS |  |
| A3 | scim: unknown user is 404 without changes | PASS |  |
| A4 | admin: commit fault rolls back everything; retry succeeds | PASS | ; fault-admin-positive-controls.json; admin-rollback.json |
| A4 | scim: commit fault rolls back everything; retry succeeds | PASS | ; fault-scim-positive-controls.json; scim-rollback.json |
| A6 | SCIM active PATCH still disables and enables without erasure | PASS |  |
| A2 | self-removal requires confirmation and permits it with another admin | PASS |  |
| A2 | last enabled admin cannot be removed even with confirmation | PASS |  |
