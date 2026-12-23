// Drag a row by its grip. Rows slide out of the way, and long lists scroll near the edges.
const EDGE = 90, SPEED = 12;

export function startDrag(event, { rows, onSwap, onDrop }) {
  const grip = event.target.closest('.grip');
  const row = grip.closest('.row');
  const from = rows.indexOf(row);
  const height = row.offsetHeight;
  const base = row.offsetTop;
  const startY = event.clientY, startScroll = scrollY;
  let to = from, y = startY, frame;

  grip.setPointerCapture(event.pointerId);
  row.classList.add('dragging');
  document.body.classList.add('reordering');

  const place = () => {
    const low = rows[0].offsetTop - base, high = rows.at(-1).offsetTop - base;
    const moved = Math.min(Math.max(y - startY + scrollY - startScroll, low), high);
    row.style.transform = `translateY(${moved}px)`;
    // The slot whose resting place is nearest. Rows can differ in height when a name wraps.
    const next = rows.reduce((best, r, i) => (Math.abs(r.offsetTop - base - moved) < Math.abs(rows[best].offsetTop - base - moved) ? i : best), from);
    if (next === to) return;
    to = next;
    rows.forEach((r, i) => {
      if (r === row) return;
      const shift = i > from && i <= to ? -height : i < from && i >= to ? height : 0;
      r.style.transform = shift ? `translateY(${shift}px)` : '';
    });
    onSwap();
  };
  const scroll = () => {
    const push = y < EDGE + 40 ? -1 : y > innerHeight - EDGE ? 1 : 0;
    if (push) { scrollBy(0, push * SPEED); place(); }
    frame = requestAnimationFrame(scroll);
  };
  const move = e => { y = e.clientY; place(); };
  const finish = e => {
    cancelAnimationFrame(frame);
    grip.removeEventListener('pointermove', move);
    grip.removeEventListener('pointerup', finish);
    grip.removeEventListener('pointercancel', finish);
    document.body.classList.remove('reordering');
    row.classList.remove('dragging');
    rows.forEach(r => { r.style.transform = ''; });
    onDrop(from, e.type === 'pointerup' ? to : from);
  };
  grip.addEventListener('pointermove', move);
  grip.addEventListener('pointerup', finish);
  grip.addEventListener('pointercancel', finish);
  frame = requestAnimationFrame(scroll);
}
