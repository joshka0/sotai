# Sign-in gate hand-off

The independent sign-in acceptance suite is in `e2e/auth/`. Run
`e2e/auth/run.sh` for its 67 HTTP and WebSocket cases across the 33-item
failure list. The runner uses disposable PostgreSQL, Redis, and OIDC
containers. Read `e2e/auth/report.md` for the current baseline and limits.
The Better Auth rewrite is not implemented on this branch. Route and field
choices that need alignment are isolated in `e2e/auth/api.ts`.

The repository commit hook blocks growth in the large central hand-off.
This task keeps its hand-off here and leaves that central file unchanged.
