# Space list scaling check

Work item 14 measures the real `GET /api/spaces` route and Better Auth
identity middleware over HTTP. The harness omits unrelated background jobs.
It runs one request at a time. Two server processes retain their normal
in-process authorization state while the driver alternates versions.

Use a fresh disposable PostgreSQL database. Set `DATABASE_URL`, `PUBLIC_URL`
and a synthetic `SOTAI_SECRET` before each command. Do not use live data.

1. Run `./node_modules/.bin/tsx e2e/space-list-scaling/seed.ts 2 /tmp/small-session.json`.
2. Run `./node_modules/.bin/tsx e2e/space-list-scaling/measure.mjs /tmp/small-session.json /tmp/small-result.json <source-root>`.
3. Check the two-space response and a small profile before increasing the fixture.
4. Create another empty disposable database and set its `DATABASE_URL`.
5. Run `./node_modules/.bin/tsx e2e/space-list-scaling/seed.ts 1024 /tmp/large-session.json`.
6. Run `SPACE_LIST_ROUNDS=5 ./node_modules/.bin/tsx e2e/space-list-scaling/measure.mjs /tmp/large-session.json /tmp/results.json <old-root> <new-root>`.

For each source root, use a complete checkout or archive of `server`,
`shared`, `db`, `themes`, `package.json` and the TypeScript configuration.
Dependencies must match the lockfile. The driver checks a real authenticated
session before timing. It then requires HTTP 200, all spaces and the exact
sum of page counts. Startup and identity warmup are outside the measured
request. Server responses and full JSON body parsing are inside it.

`SPACE_LIST_PROFILE=/absolute/path/profile.cpuprofile` captures one separate
request on the last source root after timing. Do not report that request's
duration as an unprofiled timing. Node's inspector records the profile.
The trace includes a little IPC and network idle time around that request.

The seed derives its facts from accepted kernel commands. It flattens their
final snapshot into Genesis and checks that the fact sets match. It creates
1,024 spaces and 1,769 ordinary pages, with real content and index rows.
It preserves the authorization facts but does not fabricate an audit log.
Session files contain synthetic credentials; remove them after the check.

## Visibility differential

Run `./node_modules/.bin/tsx e2e/space-list-scaling/differential.ts /tmp/differential.json` on a
disposable database. It creates its own test schema and compares every count
with the unchanged `readablePageIds` function. The matrix includes an admin,
owner, member, guest, outsider, personal token, share-link session, revoked
link and an index-key drift. Private, restricted and `.agent` pages are
present. The fixture uses real sessions and authority commands.

The script drops its schema after the check. The scope is the count used by
the signed-in space list. Anonymous share pages remain outside that API.
The count query keeps F07's ID-based rule; it does not adopt the path checks
of `visiblePagesSql`.

## Regression

`server/spaceListScaling.test.ts` fails before the fix: three spaces cause
four page enumerations instead of two. The test counts real kernel calls;
it does not impose a machine-dependent timing limit. Other cases verify
restricted pages, `.agent`, guest metadata and a later access change.

`FAILURES.md` records the failure cases before implementation.
