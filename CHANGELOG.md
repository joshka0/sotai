# Changelog

Notable changes to Sotai. Versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

The first public release of Sotai.

Sotai began as a fork of [Folio](https://github.com/evergreen-it-dev/folio) by
Evergreen, at Folio's commit `e79f1609` (2026-10-18). Folio's own changelog
covers everything before that point:
<https://github.com/evergreen-it-dev/folio/blob/main/CHANGELOG.md>.

Since the fork, among other changes:

- Most of the interface runs on Foldkit (ADR 0030). Page content and the board
  still run in React.
- Microsoft Entra ID sign-in and a directory sync that pulls users and groups
  from Microsoft Graph (ADR 0028).
- Sotai AI can run on Amazon Bedrock.
- Formal models (TLA+, Quint, Bend) for the page index, the page write order,
  session teardown, user removal, MCP transfers and the authorization kernel,
  with gates that bind them to the source.
- The interface components are open source (HeroUI and React Aria), so a
  build needs no licence key. Sotai AI's Cursor runtime uses the proprietary
  `@cursor/sdk` package under Cursor's terms.
- Every name is Sotai: environment variables (`SOTAI_*`), token prefixes
  (`sotai_pat_`, `sotai_oat_`, `sotai_ort_`), the Entra scopes `Sotai.Read`
  and `Sotai.Write`, browser storage and the database. Settings, tokens and
  stored data of a Folio deployment do not carry over.

The architecture decisions behind these changes are in [docs/adr](docs/adr/).
