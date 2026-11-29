import { artifactBridgeMessageSchema } from '@shared/htmlArtifacts';

export interface ArtifactFrameOptions {
  pageId: string;
  title: string;
  enabled: boolean;
  lastEditor: string | null;
  labels: { sandboxed: string; editor: string; unknownEditor: string; stop: string; download: string; openLink: string; cancel: string };
}

/** ADR 0045: the only module that creates an HTML artifact frame, shared by both builds. */
export function mountArtifactFrame(container: HTMLElement, options: ArtifactFrameOptions): () => void {
  const root = document.createElement('section');
  root.className = 'flex h-full min-h-0 flex-col gap-3 p-4';
  root.dataset.testid = 'html-artifact-viewer';
  const toolbar = document.createElement('div');
  toolbar.className = 'flex flex-wrap items-center gap-3 text-sm';
  const label = document.createElement('strong');
  label.textContent = options.labels.sandboxed;
  const editor = document.createElement('span');
  editor.textContent = `${options.labels.editor}: ${options.lastEditor ?? options.labels.unknownEditor}`;
  const download = document.createElement('a');
  download.href = `/api/pages/${encodeURIComponent(options.pageId)}/file?download=1`;
  download.textContent = options.labels.download;
  download.className = 'underline';
  toolbar.append(label, editor, download);
  root.append(toolbar);
  container.append(root);

  if (!options.enabled) return () => root.remove();

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.setAttribute('allow', '');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.title = options.title;
  iframe.dataset.testid = 'html-artifact-frame';
  iframe.className = 'min-h-0 w-full flex-1 rounded border border-border';
  iframe.style.minHeight = '320px';
  iframe.src = `/a/${encodeURIComponent(options.pageId)}`;
  const stop = document.createElement('button');
  stop.type = 'button';
  stop.textContent = options.labels.stop;
  stop.className = 'rounded border border-border px-3 py-1';
  toolbar.append(stop);

  const linkPrompt = document.createElement('div');
  linkPrompt.className = 'flex flex-wrap items-center gap-3 break-all text-sm';
  linkPrompt.hidden = true;
  root.append(linkPrompt, iframe);
  let stopped = false;
  let calls = 0;

  const finish = () => {
    stopped = true;
    window.removeEventListener('message', onMessage);
    iframe.remove();
    linkPrompt.replaceChildren();
    linkPrompt.hidden = true;
    stop.disabled = true;
  };

  const onMessage = (event: MessageEvent<unknown>) => {
    if (stopped || event.source !== iframe.contentWindow || event.origin !== 'null') return;
    // The lifetime budget bounds all work, including invalid messages and confirmation redraws.
    calls += 1;

    if (calls > 100) return;

    if (typeof event.data !== 'object' || event.data === null) return;
    const parsed = artifactBridgeMessageSchema.safeParse(event.data);

    if (!parsed.success) return;
    const message = parsed.data;

    if (message.method === 'resize') iframe.style.height = `${message.params.height}px`;

    if (message.method !== 'openLink') return;
    let url: URL;

    try { url = new URL(message.params.url); } catch { return; }

    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) return;

    if (linkPrompt.childElementCount) return;
    const address = document.createElement('span');
    address.textContent = url.href;
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = options.labels.openLink;
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = options.labels.cancel;
    const clear = () => { linkPrompt.replaceChildren(); linkPrompt.hidden = true; };

    open.onclick = () => { window.open(url.href, '_blank', 'noopener,noreferrer'); clear(); };

    cancel.onclick = clear;
    linkPrompt.replaceChildren(address, open, cancel);
    linkPrompt.hidden = false;
  };

  stop.onclick = finish;
  window.addEventListener('message', onMessage);

  return () => { finish(); root.remove(); };
}
