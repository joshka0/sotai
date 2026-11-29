import path from 'node:path';
import { build, type Plugin } from 'vite';

/**
 * ADR 0048: the answer frame's renderer is our own code, bundled once and
 * inlined into the frame's srcdoc, so the frame loads nothing over the network
 * (its CSP has no script source but inline). `import frameScript from
 * 'virtual:sotai-openui-frame'` gives the bundle as a string.
 */
const VIRTUAL_ID = 'virtual:sotai-openui-frame';

const RESOLVED_ID = `\0${VIRTUAL_ID}`;

const repoRoot = path.resolve(import.meta.dirname, '../..');

const entry = path.join(repoRoot, 'web/src/app/ui/openui/frame/renderer.ts');

export async function bundleOpenuiFrame(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    root: repoRoot,
    resolve: { alias: { '@shared': path.join(repoRoot, 'shared'), 'ci-info': path.join(repoRoot, 'web/vite-plugins/ciInfoStub.ts') } },
    // lang-core reads process.env only to look for opt-in telemetry; the frame has neither.
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      write: false,
      minify: true,
      sourcemap: false,
      emptyOutDir: false,
      lib: { entry, formats: ['iife'], name: 'SotaiAnswerFrame', fileName: () => 'frame.js' },
    },
  });

  const outputs = (Array.isArray(result) ? result : [result]) as { output: { type: string; code?: string }[] }[];
  const chunk = outputs.flatMap((o) => o.output).find((o) => o.type === 'chunk');

  if (!chunk?.code) throw new Error('openui frame bundle produced no code');

  // The bundle goes inside <script>…</script> in an HTML string.
  return chunk.code.replaceAll('</script', '<\\/script');
}

export function openuiFramePlugin(): Plugin {
  return {
    name: 'sotai-openui-frame',
    resolveId: (id) => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
    async load(id) {
      if (id !== RESOLVED_ID) return undefined;
      this.addWatchFile(entry);
      this.addWatchFile(path.join(repoRoot, 'shared/assistantOpenui.ts'));

      return `export default ${JSON.stringify(await bundleOpenuiFrame())};`;
    },
  };
}
