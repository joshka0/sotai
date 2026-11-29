# Sign-in gate changelog

## 2026-10-19

### Added

- An independent sign-in acceptance suite covers the 33-item auth failure
  list with 67 HTTP and WebSocket cases. `e2e/auth/run.sh` starts disposable
  PostgreSQL, Redis, and OIDC containers and writes the baseline report.

The repository commit hook blocks growth in the large central changelog.
This task keeps its change note here and leaves that central file unchanged.

## 2026-10-19 (authorize redirect forms)

### Changed

- Item 25 and the consent step accept an authorize redirect as a 302/303 with
  `Location`, or as a 200 JSON body `{ "redirect": true, "url": "..." }`.
  `authorizeRedirect` in `client.ts` parses both. A 200 without
  `redirect: true`, or a redirect URL without `error` on a refusal, still fails.

## 2026-10-19 (consent code from JSON)

### Fixed

- `consentRequest` no longer parses a JSON authorize response as a redirect.
  A 302/303 reads `consent.codeField` from the `Location` query. Any other
  response reads `body[consent.codeField]`, as the adapter defines it. This
  restores items 12, 25 (S256 exchange), 26, 27 and 28 when the adapter uses
  `codeField: 'url'`. `authorizeRedirect` stays in use for the item-25 refusals.
