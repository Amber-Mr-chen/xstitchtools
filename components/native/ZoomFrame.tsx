import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const fit = { scale: 1, x: 0, y: 0 };
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

export function ZoomFrame({ label, children }: { label: string; children: ReactNode }) {
  const surface = useRef<HTMLDivElement>(null);
  const view = useRef(fit);
  const [scale, setScale] = useState(1);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  // Transform only the rendered pixels. Keep the chart and export resolution intact.
  function move(next: number, dx = 0, dy = 0, anchorX = 0, anchorY = 0) {
    const el = surface.current!;
    const media = el.querySelector('canvas,img');
    if (!(media instanceof HTMLCanvasElement || media instanceof HTMLImageElement)) return;
    const ratio = media instanceof HTMLImageElement ? media.naturalWidth / media.naturalHeight : media.width / media.height;
    if (!Number.isFinite(ratio) || ratio <= 0) return;
    const s = Math.min(8, Math.max(1, next));
    const { clientWidth: w, clientHeight: h } = el;
    const k = s / view.current.scale;
    const x = clamp(view.current.x * k + dx + anchorX * (1 - k), Math.max(0, (Math.min(w, h * ratio) * s - w) / 2));
    const y = clamp(view.current.y * k + dy + anchorY * (1 - k), Math.max(0, (Math.min(h, w / ratio) * s - h) / 2));
    media.style.transform = s === 1 ? '' : `translate(${x}px,${y}px) scale(${s})`;
    if (s !== view.current.scale) setScale(s);
    view.current = { scale: s, x, y };
  }

  useLayoutEffect(() => {
    const el = surface.current!;
    const resize = new ResizeObserver(() => move(view.current.scale));
    resize.observe(el);
    let pinch: { distance: number; x: number; y: number } | undefined;
    function touch(event: TouchEvent) {
      if (event.touches.length !== 2) { pinch = undefined; return; }
      drag.current = null;
      if (event.cancelable) event.preventDefault();
      const [a, b] = Array.from(event.touches);
      const rect = el.getBoundingClientRect();
      const x = (a.clientX + b.clientX - rect.width) / 2 - rect.left;
      const y = (a.clientY + b.clientY - rect.height) / 2 - rect.top;
      const distance = Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
      if (pinch) move(view.current.scale * distance / pinch.distance, x - pinch.x, y - pinch.y, pinch.x, pinch.y);
      pinch = { distance, x, y };
    }
    const events = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;
    for (const name of events) el.addEventListener(name, touch, { passive: false });
    return () => {
      resize.disconnect();
      for (const name of events) el.removeEventListener(name, touch);
    };
  }, []);

  return <div className="firstCanvas" role="group" aria-label="Image preview">
    <div ref={surface} className="zoomSurface" role="img" aria-label={label} tabIndex={0}
      style={{ touchAction: scale > 1 ? 'none' : 'pan-y', cursor: scale > 1 ? 'grab' : 'auto' }}
      onKeyDown={e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const offsets: Record<string, [number, number]> = { ArrowLeft: [40,0], ArrowRight: [-40,0], ArrowUp: [0,40], ArrowDown: [0,-40] };
        if (e.key === '+' || e.key === '=') move(scale * 2);
        else if (e.key === '-') move(scale / 2);
        else if (e.key === '0') move(1);
        else if (scale > 1 && offsets[e.key]) move(scale, ...offsets[e.key]);
        else return;
        e.preventDefault();
      }}
      onPointerDown={e => {
        if (scale <= 1 || !e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={e => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        move(view.current.scale, e.clientX - d.x, e.clientY - d.y);
        d.x = e.clientX; d.y = e.clientY;
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      {children}
    </div>
    <div className="zoomControls">
      <button type="button" aria-label="Zoom out" disabled={scale <= 1} onClick={() => move(scale / 2)}>−</button>
      <button type="button" title="Fit to frame" aria-label="Reset zoom" onClick={() => move(1)}><span aria-live="polite">{Math.round(scale * 100)}%</span></button>
      <button type="button" aria-label="Zoom in" disabled={scale >= 8} onClick={() => move(scale * 2)}>+</button>
    </div>
  </div>;
}
