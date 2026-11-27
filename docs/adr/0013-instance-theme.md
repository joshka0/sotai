# 0013: Instance theme

Date: 2026-10-26. Status: accepted. Topic: `sotai-theming`.

## Context

The web app hard-codes its look: Tailwind palette classes (`neutral-300`, `amber-100` and others) and about 300 hex colours across `web/src`. The product name "Sotai" and its logo are fixed in `web/index.html` and a few components. Dark mode exists (`data-theme` and `prefers-color-scheme`). One code base must run as the neutral product (working name Sotai) and as a branded instance for an organisation that deploys it.

## Options

1. Brand only: name, logo, favicon and one accent colour.
2. Brand and palette: semantic colour tokens for light and dark, plus brand assets and font. Chosen.
3. Full design system: also spacing, radii, density and component styles. Rejected for now: larger than the need.

Who sets the theme:

1. Per instance, by deployment config. Chosen.
2. Per instance, in an admin UI stored in Postgres. Rejected for now: no need to change a brand at run time.
3. Per instance and per space. Rejected for now.

## Choice

The operator chose on 2026-10-26: brand and palette, set per instance by configuration.

- The UI uses semantic colour tokens only (for example surface, text, muted text, border, accent, danger, warning, success), defined as CSS custom properties for light and dark, and mapped into Tailwind's theme. No component uses a raw palette class or hex colour for UI chrome.
- Content colours that users pick (table cell colours, status colours, board colours) stay a fixed user-facing palette, not theme tokens.
- A theme is a file: tokens for light and dark, product name, logo (light and dark), favicon, optional font, and the colours for generated images (Open Graph). The deployment selects it (Helm value or environment). The server validates it at startup and refuses to start on an invalid theme.
- The default theme is the neutral product theme. An organisation's theme file is its own deployment's configuration, not part of this repository.

## Consequences

- Every component that hard-codes colours changes to tokens. This is a large, mechanical diff.
- A theme cannot break contrast: validation checks WCAG AA contrast for the token pairs the UI uses. Accent, danger, warning and success used as text need 4.5:1 against background, surface and surface-muted; the existing contrast pairs remain required.
- Exports and public pages use the same theme. Public browser titles keep `page title · site name`. Public `og:site_name` and fallback `og:image:alt` keep the owner's site name. Instance branding appears in the footer when present. T2 checks case-sensitive whole words `Sotai` and `Sotai` in public titles, `og:site_name`, `og:title` and `og:image:alt`; user-content descriptions are outside this check.
- Later (not started): an admin UI for themes, per-space themes, spacing and density.

## MCP identity clarification

On 2026-10-26, the coordinator clarified the protocol identity. A theme name
is display text and can change between deployments. Using it as the MCP
server id would also change the identity clients see.

The server uses the stable id `sotai`. Its MCP `title` and instructions use
the theme product name. Per-theme server ids were rejected. This separates
protocol identity from instance branding without changing tool names.

## Public site identity clarification

On 2026-10-26, the coordinator chose to retain public browser titles as
`page title · site name`. Published sites carry their owner's name and can
use their own domain. Appending the instance name was rejected.

The coordinator corrected the initial metadata decision on the same date.
Public `og:site_name` keeps the owner's site name. The instance theme does
not change public titles or site metadata. The public footer can show the
instance brand.

## Review clarifications

On 2026-10-26, the coordinator chose availability while the browser loads
its theme: render with a validated cache or bundled Sotai theme, then apply
the instance response. A failed theme request must not hide the app's own
connection-error screen. The server still refuses an invalid theme before
it listens.

Generate the default preview image on first use and retain either its result
or its failure until restart. On failure, serve a static, unbranded image.
Per-request retries were rejected because they consume export capacity.
The demo preview remains a static file. DOCX body defaults remain unchanged
unless the theme supplies a font; the UI foreground colour is not forced
onto document text.
