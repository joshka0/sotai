export function attachBoardLaserInput(canvas: HTMLCanvasElement, active: () => boolean, canceled: () => void) {
  let pointer: number | null = null;

  const cancel = () => {
    const id = pointer;
    pointer = null;

    if (id !== null) {
      try { if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id); } catch { /* The pointer may have ended. */ }
    }
  };

  const down = (event: PointerEvent) => {
    if (!active() || pointer !== null || !event.isPrimary || event.button !== 0) return;

    try { canvas.setPointerCapture(event.pointerId); } catch { return; }

    pointer = event.pointerId;
    canvas.focus({ preventScroll: true });
    event.preventDefault();
  };

  const up = (event: PointerEvent) => { if (event.pointerId === pointer) cancel(); };

  const lost = (event: PointerEvent) => { if (event.pointerId === pointer) { cancel(); canceled(); } };

  const blur = () => { if (pointer !== null) { cancel(); canceled(); } };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', lost);
  canvas.addEventListener('lostpointercapture', lost);
  canvas.ownerDocument.defaultView?.addEventListener('blur', blur);

  return {
    active: () => pointer !== null,
    cancel,
    close() {
      cancel();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', lost);
      canvas.removeEventListener('lostpointercapture', lost);
      canvas.ownerDocument.defaultView?.removeEventListener('blur', blur);
    },
  };
}
