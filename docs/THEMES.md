# Instance themes

Sotai is the default theme. Set `THEME_FILE` to an absolute JSON path to
select another theme. Restart the server after a change. The built image
loads the file at startup; you do not need to rebuild it.

Copy `themes/sotai/` as a starting point. Keep images and fonts beside the
JSON file. Asset paths are relative to that file and cannot leave its
directory. The server reads validated assets into memory at startup.

## File format

The required fields are `name`, `logo`, `favicon`, `light`, `dark` and `og`.
The optional fields are `darkLogo` and `font`. Without `darkLogo`, both modes
use `logo`. Without `font`, body text uses the system font stack.

```json
{
  "name": "Example Wiki",
  "logo": "logo.svg",
  "darkLogo": "logo-dark.svg",
  "favicon": "favicon.svg",
  "font": { "family": "Example Sans", "file": "font.woff2" },
  "light": {},
  "dark": {},
  "og": { "background": "#ffffff", "foreground": "#171717" }
}
```

The empty palettes in this outline are invalid. Copy both complete palettes
from `themes/sotai/theme.json`. Each palette requires these keys:

- `background`, `surface`, `surface-muted`, `foreground`, `muted`, `border`
- `accent`, `accent-foreground`, `accent-muted`
- `danger`, `danger-foreground`, `danger-muted`
- `warning`, `warning-foreground`, `warning-muted`
- `success`, `success-foreground`, `success-muted`
- `selection`, `focus`, `overlay`

Colours use six hexadecimal digits, such as `#171717`. Only `overlay` also
accepts eight digits, with alpha last. Unknown keys are errors at every level.
The server trims the name and rejects empty names, markup delimiters, and
Unicode control or format characters. Font family names use letters, numbers,
spaces and hyphens. Logos and favicons accept SVG, PNG, JPEG, WebP or ICO. Fonts accept
WOFF2, WOFF, OTF or TTF. Image files must be at most 2 MiB; fonts at most
10 MiB. SVG cannot contain scripts, event handlers, inline styles, foreign
markup or external references.

## Contrast

The server rejects an invalid theme before it listens. An error names the
field, file or colour pair. Contrast errors include the measured ratio.

Text needs at least 4.5:1: foreground, muted, accent, danger, warning and
success against background, surface and surface-muted; each state foreground
against its state colour; each state colour against its muted background;
foreground against selection. State colours used for borders also satisfy
the weaker 3:1 non-text threshold through these text checks. Border and focus
need at least 3:1 against all three surfaces. Open Graph text needs 4.5:1.

`light`, `dark` and `system` remain personal choices. The instance theme
supplies the palette for each mode. User-selected table chips, status
badges, cell fills, highlights, callouts, board notes and collaborator colours
remain fixed.

Published pages keep their page and site names in browser titles and Open
Graph metadata. The fallback image alt uses the site name. The public footer
uses the instance brand. MCP keeps the stable server id `sotai`; its title
and instructions use the instance name.

## Loading and exports

The app starts with a validated browser cache or the bundled Sotai theme
while it requests the instance theme. A failed request does not hide the
app's connection-error screen. A successful response updates the brand and
colours without a reload.

The default Open Graph image is generated once per process. If generation
fails, requests receive a static, unbranded image until the server restarts.
The demo image stays static. DOCX body text uses an explicitly configured
font; otherwise it keeps the document library's defaults and text colour.

## Docker Compose

```sh
THEME_DIRECTORY=/absolute/path/to/theme \
  docker compose -f docker-compose.yml -f docker-compose.theme.yml up -d
```

The directory is mounted read-only at `/app/instance-theme`. The selected
file is `theme.json`. Set `THEME_FILENAME` to another filename if needed.

## Helm

Create a ConfigMap from your theme directory. It must fit the Kubernetes
ConfigMap size limit.

```sh
kubectl create configmap wiki-theme --from-file=/absolute/path/to/theme
```

Set these chart values:

```yaml
theme:
  configMap: wiki-theme
  file: theme.json
```

The chart mounts it read-only at `/app/instance-theme` and sets `THEME_FILE`.
Restart the deployment after updating the ConfigMap.

## Verification

Run `npm run typecheck`, `npm test -- --maxWorkers 2`, `npm run gate:theme`
and `npm run gate:theme -- --regressions`. The independent gate uses two
complete theme files and checks both modes. See
[the theme report](THEME-REPORT.md) for this change's results.
