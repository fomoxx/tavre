// Backdrop filters, transforms and hover controls must not be part of Chromium's
// native snapshot. Keep the hotspot relative to the actual source, even at zoom.
export function setRoundedDragImage(event, content = event.currentTarget, { stack = false, radius = 14 } = {}) {
  const source = event.currentTarget.getBoundingClientRect();
  const rect = stack ? content.getBoundingClientRect() : source;
  const preview = content.cloneNode(true);
  preview.classList.add('source-drag-preview');
  preview.inert = true;
  preview.removeAttribute('id');
  preview.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  const clip = 'inset(0 round ' + radius + 'px)';
  Object.assign(preview.style, {
    position: 'fixed',
    top: '0',
    left: '-200vw',
    pointerEvents: 'none',
    margin: '0',
    transform: 'none',
    scale: '1',
    translate: 'none',
    width: rect.width + 'px',
    height: rect.height + 'px',
    borderRadius: radius + 'px',
    clipPath: clip,
    overflow: 'hidden',
    backdropFilter: 'none',
    boxShadow: 'none',
    transition: 'none',
    animation: 'none',
    color: 'var(--glass-ink)',
    background: stack ? 'transparent' : 'rgb(var(--glass-panel-rgb))',
  });
  document.body.append(preview);
  const x = stack ? 14 : event.clientX - source.left;
  const y = stack ? 14 : event.clientY - source.top;
  try {
    event.dataTransfer.setDragImage(preview, Math.round(x), Math.round(y));
  } finally {
    requestAnimationFrame(() => preview.remove());
  }
}
