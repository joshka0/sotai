/*
 * The closed list of kit derivations that T1 and T5 accept beside the 21 theme
 * tokens (CONTRACT.md, "Derived chrome colours"). Each name is a custom
 * property that web/src/theme/kit.css declares from --theme-* variables. The
 * list changes only with the contract and ADR 0023.
 */
export const kitDerivations = [
  '--kit-page',
  '--kit-panel',
  '--kit-dialog',
  '--kit-band',
  '--kit-well',
  '--kit-edge',
  '--kit-edge-control',
  '--kit-secondary',
  '--kit-secondary-hover',
  '--kit-primary-hover',
  '--kit-disabled-bg',
  '--kit-disabled-fg',
  '--kit-danger-fill',
  '--kit-danger-fill-hover',
  '--kit-danger-fill-foreground',
  '--kit-danger-fill-edge',
  '--kit-shadow-panel',
  '--kit-shadow-dialog',
  '--kit-shadow-well',
  '--kit-primary-glow',
] as const;

export type DerivedColours = { issues: string[]; accepted: Record<string, string>; resolved: Record<string, string[]> };

/*
 * Runs in the page. It reads every declaration of each listed property from the
 * live CSSOM (any selector, any @supports/@layer/@media block, and inline style on
 * html and body), rejects any declaration that reads something other than --theme-*
 * keys and listed names, then resolves each accepted property on a probe element
 * under the current mode. `accepted` maps a normalized colour to the property that
 * produced it. Shadow properties contribute the colours inside the computed shadow.
 */
export function readDerivedColours(page: import('@playwright/test').Page, keys: readonly string[]): Promise<DerivedColours> {
  return page.evaluate(
    ({ names, keys }) => {
      const normalize = (value: string) => {
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        const x = c.getContext('2d')!;
        x.fillStyle = value;
        x.fillRect(0, 0, 1, 1);

        return [...x.getImageData(0, 0, 1, 1).data].join(',');
      };

      const allowedVars = new Set<string>([...keys.map((key) => `--theme-${key}`), ...names, '--lightningcss-light', '--lightningcss-dark']);
      const words = new Set(['in', 'oklab', 'oklch', 'srgb', 'lab', 'lch', 'from', 'h', 'inset', 'transparent', 'color-mix', 'light-dark', 'var']);

      const fault = (text: string) => {
        if (/(?:oklch|oklab|lab|lch)\(\s*(?!from\b)/.test(text)) return 'a colour function without "from" is a literal colour';
        const tokens = /--[\w-]+|[a-zA-Z][\w-]*|[+-]?(?:\d*\.)?\d+(?:px|rem|em|%)?/g;

        for (const [token] of text.matchAll(tokens)) {
          if (token.startsWith('--')) {
            if (!allowedVars.has(token)) return `reads ${token}`;
          } else if (/^[a-zA-Z]/.test(token) && !words.has(token)) return `uses ${token}`;
        }

        if (/[^\s(),/]/.test(text.replace(tokens, ' '))) return 'uses a literal or an unknown token';

        return '';
      };

      const declared = new Map<string, { where: string; text: string }[]>();

      const add = (name: string, where: string, text: string) => {
        if (text.trim()) declared.set(name, [...(declared.get(name) ?? []), { where, text: text.trim() }]);
      };

      const issues: string[] = [];

      const walk = (rules: CSSRuleList) => {
        for (const rule of rules) {
          if (rule instanceof CSSStyleRule)
            for (const name of names) if ([...rule.style].includes(name)) add(name, rule.selectorText, rule.style.getPropertyValue(name));

          if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules);
        }
      };

      for (const sheet of document.styleSheets) {
        try {
          walk(sheet.cssRules);
        } catch {
          issues.push(`derivation sheet ${sheet.href ?? '(inline)'}: unreadable, cannot verify`);
        }
      }

      for (const el of [document.documentElement, document.body])
        for (const name of names) add(name, `inline ${el.tagName.toLowerCase()}`, el.style.getPropertyValue(name));
      const accepted: Record<string, string> = {};
      const resolved: Record<string, string[]> = {};
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;width:0;height:0;visibility:hidden';
      document.documentElement.append(probe);

      try {
        for (const [name, declarations] of declared) {
          const faults = declarations.flatMap(({ where, text }) => {
            const reason = fault(text);

            return reason ? [`derivation ${name} (${where}): ${reason}: ${text}`] : [];
          });

          if (faults.length) {
            issues.push(...faults);
            continue;
          }

          probe.style.cssText = `position:fixed;width:0;height:0;visibility:hidden;background-color:var(${name});box-shadow:var(${name})`;
          const style = getComputedStyle(probe);

          const colours = [
            style.backgroundColor,
            ...(style.boxShadow === 'none' ? [] : (style.boxShadow.match(/(?:rgba?|color|oklch|oklab)\([^)]*\)/g) ?? [])),
          ];

          resolved[name] = [];

          for (const colour of colours) {
            const normalized = normalize(colour);

            if (normalized.endsWith(',0')) continue;
            accepted[normalized] ??= name;
            resolved[name].push(normalized);
          }
        }
      } finally {
        probe.remove();
      }

      return { issues, accepted, resolved };
    },
    { names: [...kitDerivations], keys },
  );
}
