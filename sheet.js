// Bottom sheet with the Sammy's Palate feel: drag down from the handle, or from the
// content while it is scrolled to the top. Springs write straight to the DOM.
const root = document.querySelector('#sheet');
root.innerHTML = '<div class="scrim"></div><div class="slide"><div class="panel" tabindex="-1" autofocus><div class="handle"><i></i></div><div class="content"></div></div></div>';
const [scrim, slide, panel, handle, content] = ['.scrim', '.slide', '.panel', '.handle', '.content'].map(s => root.querySelector(s));
const still = matchMedia('(prefers-reduced-motion: reduce)');

const DISMISS_FRACTION = 0.4, DISMISS_MAX = 160, DISMISS_MIN = 20, SLOP = 6, MOMENTUM = 300;
let offset = 0, stop = () => {}, closing = false, drag = null;

// The keyboard covers the page without resizing it, and iPhones slide the page up behind it.
// Keep the sheet inside the part that is still visible.
const visible = window.visualViewport;
function fitKeyboard() {
  const covered = root.open && document.documentElement.clientHeight - visible.height > 120;
  root.style.top = covered ? `${visible.offsetTop}px` : '';
  root.style.height = covered ? `${visible.height}px` : '';
  root.style.setProperty('--room', covered ? `${visible.height}px` : '100dvh');
  root.classList.toggle('typing', covered);
}
visible?.addEventListener('resize', fitKeyboard);
visible?.addEventListener('scroll', fitKeyboard);

function setOffset(y) {
  offset = y;
  panel.style.transform = y ? `translateY(${y}px)` : '';
  scrim.style.opacity = y > 0 ? Math.max(0, 1 - y / panel.offsetHeight) : '';
}

function spring(to, velocity, damping, done) {
  stop();
  if (still.matches) { setOffset(to); return done?.(); }
  const stiffness = (2 * Math.PI / 0.3) ** 2, friction = (4 * Math.PI * damping) / 0.3;
  let x = offset, v = velocity, last = performance.now(), frame;
  const step = now => {
    let dt = Math.min(Math.max(0, (now - last) / 1000), 0.064);
    last = now;
    while (dt > 0) { const h = Math.min(dt, 1 / 240); v += (-stiffness * (x - to) - friction * v) * h; x += v * h; dt -= h; }
    if (Math.abs(x - to) < 0.5 && Math.abs(v) < 20) { setOffset(to); return done?.(); }
    setOffset(x);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  stop = () => cancelAnimationFrame(frame);
}

export function openSheet(html) {
  stop();
  closing = false;
  setOffset(0);
  content.innerHTML = html;
  content.scrollTop = 0;
  const title = content.querySelector('h2');
  if (title) root.setAttribute('aria-label', title.textContent);
  if (!root.open) {
    document.body.classList.add('locked');
    // Opening a dialog jumps to its first text box, which would pop up the keyboard.
    content.inert = true;
    root.showModal();
    panel.focus({ preventScroll: true });
    content.inert = false;
  }
}

export function closeSheet(velocity = 0) {
  if (!root.open || closing) return;
  closing = true;
  if (root.contains(document.activeElement)) document.activeElement.blur(); // puts the keyboard away
  spring(panel.offsetHeight, velocity, 1, () => { root.close(); if (visible) fitKeyboard(); document.body.classList.remove('locked'); setOffset(0); closing = false; });
}

function begin(y) { stop(); closing = false; drag = { y, from: offset, samples: [[y, performance.now()]] }; }
function move(y) {
  if (!drag) return;
  const now = performance.now();
  drag.samples.push([y, now]);
  while (drag.samples.length > 2 && now - drag.samples[0][1] > 100) drag.samples.shift();
  const raw = drag.from + y - drag.y, h = panel.offsetHeight;
  setOffset(raw < 0 ? (raw * h * 0.55) / (h + 0.55 * -raw) : raw); // rubber band above the top
}
function end() {
  if (!drag) return;
  const first = drag.samples[0], last = drag.samples.at(-1);
  drag = null;
  const dt = last[1] - first[1];
  const velocity = performance.now() - last[1] > 60 || dt <= 0 ? 0 : ((last[0] - first[0]) / dt) * 1000;
  const heading = offset + (velocity / 1000) * 0.998 / 0.002;
  if (offset > DISMISS_MIN && heading > Math.min(panel.offsetHeight * DISMISS_FRACTION, DISMISS_MAX)) closeSheet(velocity);
  else spring(0, velocity, Math.abs(velocity) > MOMENTUM ? 0.8 : 1);
}

handle.addEventListener('pointerdown', e => { handle.setPointerCapture(e.pointerId); begin(e.clientY); });
handle.addEventListener('pointermove', e => move(e.clientY));
handle.addEventListener('pointerup', end);
handle.addEventListener('pointercancel', end);

let touch = null;
content.addEventListener('touchstart', e => { touch = e.touches.length === 1 && content.scrollTop <= 0 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, sheet: false } : null; }, { passive: true });
content.addEventListener('touchmove', e => {
  if (!touch) return;
  const t = e.touches[0], dy = t.clientY - touch.y;
  if (!touch.sheet) {
    if (dy <= 0 || Math.abs(t.clientX - touch.x) > dy) { touch = null; return; }
    touch.sheet = true;
  }
  if (e.cancelable) e.preventDefault();
  if (!drag) { if (dy < SLOP) return; begin(touch.y); }
  move(t.clientY);
}, { passive: false });
['touchend', 'touchcancel'].forEach(name => content.addEventListener(name, () => { touch = null; end(); }));

scrim.addEventListener('click', () => closeSheet());
root.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
