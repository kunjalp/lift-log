// One line over time. Touch, drag or arrow keys pick a workout; the readout above follows.
const DAY = 86400000;
const time = p => Date.parse(p.date + 'T12:00:00Z');

export function niceTicks(min, max) {
  const rough = Math.max(max - min, 1) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map(m => m * power).find(s => s >= rough));
  const ticks = [];
  for (let t = Math.floor(min / step) * step; ; t += step) { ticks.push(t); if (t >= max && ticks.length > 1) return ticks; }
}

export function drawChart(host, points, { label, format, onPick }) {
  const w = host.clientWidth, h = Math.round(Math.min(240, w * 0.6));
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const values = points.map(p => p.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const pad = { top: 10, right: 10, bottom: 1.7 * rem, left: (String(ticks.at(-1)).length * 0.55 + 0.7) * rem };
  const [t0, t1] = [time(points[0]), time(points.at(-1))];
  const x = p => pad.left + (w - pad.left - pad.right) * (time(p) - t0) / Math.max(t1 - t0, DAY);
  const y = v => h - pad.bottom - (h - pad.top - pad.bottom) * (v - ticks[0]) / (ticks.at(-1) - ticks[0]);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');
  // Dots only while they stay apart; a long history reads better as a plain line.
  const dots = points.length <= 16 ? points.map(p => `<circle class="dot" cx="${x(p)}" cy="${y(p.value)}" r="4"/>`).join('') : '';
  host.innerHTML = `<svg class="chart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" tabindex="0" role="img" aria-label="${label}">
    ${ticks.map(t => `<line class="grid" x1="${pad.left}" x2="${w - pad.right}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.left - 0.5 * rem}" y="${y(t)}" text-anchor="end" dominant-baseline="middle">${t}</text>`).join('')}
    <text x="${pad.left}" y="${h - 2}">${format(points[0].date)}</text><text x="${w - pad.right}" y="${h - 2}" text-anchor="end">${format(points.at(-1).date)}</text>
    <line class="cross" y1="${pad.top}" y2="${h - pad.bottom}"/><path class="line" d="${line}"/>${dots}<circle class="picked" r="6"/></svg>`;

  const svg = host.firstElementChild, cross = svg.querySelector('.cross'), picked = svg.querySelector('.picked');
  let at = points.length - 1;
  const pick = i => {
    at = Math.min(Math.max(i, 0), points.length - 1);
    const p = points[at];
    cross.setAttribute('x1', x(p)); cross.setAttribute('x2', x(p));
    picked.setAttribute('cx', x(p)); picked.setAttribute('cy', y(p.value));
    onPick(p);
  };
  const nearest = e => {
    const px = e.clientX - svg.getBoundingClientRect().left;
    pick(points.reduce((best, p, i) => (Math.abs(x(p) - px) < Math.abs(x(points[best]) - px) ? i : best), 0));
  };
  svg.addEventListener('pointerdown', nearest);
  svg.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) nearest(e); });
  svg.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); pick(at + step); }
  });
  pick(at);
}
