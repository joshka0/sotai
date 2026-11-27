import type { BoardExportScene } from '../boardExportPayload';
import type { ExportExtension } from '../exportFilename';
import { downloadBlob } from '../download';
import { abortable } from './abortable';

interface ExportRequest {
  attempt: number;
  format: ExportExtension;
  filename: string;
  scene: BoardExportScene | null;
  controller: AbortController;
  timer: ReturnType<typeof setTimeout>;
}

export function createExportControl(doc: Document, signal: AbortSignal, callbacks: {
  current: () => boolean;
  finish: (attempt: number, ok: boolean, missing?: readonly string[]) => void;
}) {
  let active: ExportRequest | null = null;

  const cancel = () => {
    const request = active;

    if (!request) return null;
    active = null;
    clearTimeout(request.timer);
    request.scene = null;
    request.filename = '';
    request.controller.abort();

    return request.attempt;
  };

  const execute = async (request: ExportRequest) => {
    try {
      if (active !== request || signal.aborted || !request.scene) return;
      const scene = request.scene;
      request.scene = null;
      let missing: readonly string[] = [];
      let blob: Blob;

      if (request.format === 'excalidraw') {
        blob = new Blob([JSON.stringify(scene, null, 2)], { type: 'application/vnd.excalidraw+json' });
      } else {
        const { createBoardExport } = await abortable(import('./exportJob'), request.controller.signal);

        if (active !== request || signal.aborted) return;
        blob = await createBoardExport(scene, request.format, doc, request.controller.signal, characters => { missing = characters; });
      }

      if (active !== request || signal.aborted || request.controller.signal.aborted) return;

      if (!callbacks.current()) throw new Error('Board is no longer current');
      downloadBlob(blob, request.filename);
      const attempt = cancel();

      if (attempt !== null) {
        if (missing.length) callbacks.finish(attempt, true, missing);
        else callbacks.finish(attempt, true);
      }
    } catch {
      if (active !== request || signal.aborted) return;
      const attempt = cancel();

      if (attempt !== null) callbacks.finish(attempt, false);
    }
  };

  return {
    start(scene: BoardExportScene, format: ExportExtension, filename: string, attempt: number): void {
      cancel();
      const controller = new AbortController();

      const timer = setTimeout(() => {
        if (active?.controller !== controller) return;
        const timedOut = cancel();

        if (timedOut !== null && !signal.aborted) callbacks.finish(timedOut, false);
      }, 60_000);

      const request = { attempt, format, filename, scene, controller, timer };
      active = request;
      void execute(request);
    },
    cancel,
  };
}
