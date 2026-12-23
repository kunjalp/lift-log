// The plant that grows with finished workouts: one leaf each, one rung every four, 40 to the top.
export const FULL = 40;
export const PER_RUNG = 4;

const TOP = 272, START = 16, STEP = 5.9, TURN = (Math.PI * 2 * 3.4) / 252;
const at = d => ({ x: 100 + 37 * Math.sin(d * TURN), y: TOP - d, front: Math.cos(d * TURN) >= 0 });
const n1 = v => v.toFixed(1);
const LEAF = 'M0 0C5-9 17-12 27-3C18 6 7 7 0 0Z';
const VEIN = '<path class="vein" d="M2-.5C9-3 16-4 23-3"/>';

// The vine winds around the ladder, so it is drawn in two halves with the ladder between them.
function vine(length) {
  let front = '', back = '', was = null;
  for (let d = 0; d <= length; d += 1.5) {
    const p = at(d), xy = `${n1(p.x)} ${n1(p.y)}`;
    if (was !== null && was !== p.front) was ? (front += `L${xy}`) : (back += `L${xy}`);
    if (p.front) front += (was === true ? 'L' : 'M') + xy; else back += (was === false ? 'L' : 'M') + xy;
    was = p.front;
  }
  return { front, back };
}

const FACE = happy => `<g class="face ${happy ? 'happy' : ''}">
  <ellipse class="cheek" cx="70" cy="313" rx="6.5" ry="4"/><ellipse class="cheek" cx="130" cy="313" rx="6.5" ry="4"/>
  ${happy ? '<path class="ink" d="M74 304Q82 293 90 304M110 304Q118 293 126 304"/><path class="mouth" d="M91 309Q100 311 109 309Q107 321 100 321Q93 321 91 309Z"/>'
    : `<g class="eyes">${[82, 118].map(x => `<g class="eye"><ellipse class="ball" cx="${x}" cy="302" rx="8" ry="9"/><circle class="shine" cx="${x + 2.8}" cy="298" r="3"/><circle class="shine" cx="${x - 3}" cy="305.5" r="1.5"/></g>`).join('')}</g>
  <path class="ink" d="M94.5 311Q97.5 315 100 311.5Q102.5 315 105.5 311"/>`}</g>`;

// n: leaves on this plant. flowers: which leaves carry one. fresh: the last leaf just grew.
export function plant({ n = 0, flowers = [], face = true, happy = false, fresh = false, label = '' }) {
  const { front, back } = vine(n ? START + n * STEP + 3 : 0);
  const leaves = Array.from({ length: n }, (_, k) => {
    const i = k + 1, p = at(START + i * STEP), left = i % 2 === 0, last = i === n;
    const size = last && n > 1 ? 0.86 : 0.92 + (i % 3) * 0.12;
    const angle = (left ? 180 : 0) + (left ? 1 : -1) * (18 + ((i * 37) % 30));
    return { ...p, left, i, svg: `<g transform="translate(${n1(p.x)} ${n1(p.y)}) rotate(${angle}) scale(${n1(size * 10) / 10} ${(left ? -1 : 1) * n1(size * 10) / 10})"><g class="${last && fresh ? 'grow' : ''}"><path class="leaf ${last ? 'new' : `l${i % 3}`}" d="${LEAF}"/>${VEIN}</g></g>` };
  });
  const rungs = Array.from({ length: FULL / PER_RUNG }, (_, k) => {
    const y = TOP - (k + 1) * 25.2, inset = ((282 - y) * 5) / 268;
    return `<path class="${n >= (k + 1) * PER_RUNG ? 'reached' : ''}" d="M${n1(74 + inset)} ${n1(y)}H${n1(126 - inset)}"/>`;
  }).join('');
  const blooms = leaves.filter(l => flowers.includes(l.i)).map(l => `<g transform="translate(${n1(l.x + (l.left ? 9 : -9))} ${n1(l.y - 3)}) scale(.82)"><path class="petals" d="M0-3C-5-13 5-13 0-3M3-1C11-8 14 1 3-1M2 3C10 9 1 14 2 3M-2 3C-1 14-10 9-2 3M-3-1C-14 1-11-8-3-1"/><circle class="heart" r="2.8"/></g>`).join('');
  return `<svg class="plant" viewBox="0 0 200 342" role="img" aria-label="${label}">
    <path class="vine back" d="${back || 'M0 0'}"/>${leaves.filter(l => !l.front).map(l => l.svg).join('')}
    <g class="ladder"><path class="rails" d="M74 282L79 14M126 282L121 14"/>${rungs}</g>
    <path class="vine" d="${front || 'M0 0'}"/>${leaves.filter(l => l.front).map(l => l.svg).join('')}${blooms}
    <g class="pot"><path class="body" d="M48 276H152L143 326Q141 337 130 337H70Q59 337 57 326Z"/><rect class="rim" x="42" y="264" width="116" height="20" rx="7"/>${face ? FACE(happy) : ''}</g></svg>`;
}
