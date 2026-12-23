// Pure workout rules: no DOM, no storage.
export const daysBetween = (a, b) =>
  Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

const roundTo = (value, step) => Math.round(value / step) * step;

export function entriesFor(sessions, exerciseId) {
  return sessions
    .filter(s => s.type === 'gym' && s.entries.some(e => e.exerciseId === exerciseId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.savedAt - b.savedAt)
    .map(s => ({ date: s.date, sets: s.entries.find(e => e.exerciseId === exerciseId).sets }))
    .reverse();
}

// One set, judged only against the same set last time.
// kind: new | break | warmup | up | rep | hold | down
export function suggestSet(prev, cfg, gapDays = 0) {
  if (!prev) return { weight: cfg.bodyweight ? 0 : '', reps: cfg.lo, warmup: false, kind: 'new' };
  const { weight, reps, left, warmup } = prev;
  const out = (w, r, kind) => ({ weight: Math.max(0, w), reps: r, warmup, kind });
  if (gapDays >= 14) {
    const factor = gapDays >= 42 ? 0.8 : 0.9;
    return out(roundTo(weight * factor, cfg.step), warmup ? reps : cfg.lo, 'break');
  }
  if (warmup) return out(weight, reps, 'warmup');
  if (left === null || left === undefined) return out(weight, reps, 'hold');
  // Nothing to add or take off yet: progress by reps instead.
  if (weight === 0 && cfg.bodyweight && reps >= cfg.hi) return left >= 1 && reps < 30 ? out(0, reps + 1, 'rep') : out(0, reps, 'hold');
  if (weight === 0 && reps < cfg.lo) return left >= 1 ? out(0, Math.min(reps + left, cfg.lo), 'rep') : out(0, reps, 'hold');
  // Far below the range, as after switching goal: estimate a weight that fits (Epley, two reps spare, rounded down).
  if (cfg.lo - (reps + left) >= 3) {
    const max = weight * (1 + (reps + left) / 30);
    return out(Math.floor(max / (1 + (cfg.lo + 2) / 30) / cfg.step) * cfg.step, cfg.lo, 'down');
  }
  // Far above it, as after switching to strength: the same estimate, aimed at the top of the range.
  if (weight > 0 && reps - cfg.hi >= 3) {
    const max = weight * (1 + (reps + left) / 30);
    const fits = Math.floor(max / (1 + (cfg.hi + 2) / 30) / cfg.step) * cfg.step;
    return fits > weight ? out(fits, cfg.hi, 'up') : out(weight, cfg.hi, 'hold');
  }
  if (reps >= cfg.hi && left >= 1) return out(weight + cfg.step, cfg.lo, 'up');
  if (reps < cfg.lo && left === 0) return out(weight - cfg.step, cfg.lo, 'down');
  if (reps < cfg.lo) return out(weight, cfg.lo, 'rep');
  if (left === 0) return out(weight, Math.min(reps, cfg.hi), 'hold');
  return out(weight, Math.min(reps + 1, cfg.hi), 'rep');
}

// The whole exercise's plan in one plain line.
export function goalLine(sets) {
  // Same numbering as the table: warm-ups are W, working sets count from 1.
  const working = sets.filter(s => !s.warmup);
  const which = kind => working.flatMap((s, i) => (s.kind === kind ? [i + 1] : []));
  const list = nums => (nums.length === 1 ? `set ${nums[0]}` : `sets ${nums.slice(0, -1).join(', ')} and ${nums.at(-1)}`);
  if (which('new').length) return sets.every(s => s.weight === 0) ? 'First time here. Leave lb at 0 unless you add weight.' : 'First time here. Enter the weights you use.';
  if (which('break').length) return 'Lighter today because you have had time off.';
  const parts = [];
  if (which('up').length) parts.push(`More weight on ${list(which('up'))}.`);
  if (which('rep').length) parts.push(`More reps on ${list(which('rep'))}.`);
  if (which('down').length) parts.push(`Less weight on ${list(which('down'))}.`);
  if (which('reset').length) parts.push(`Stuck on ${list(which('reset'))}, so go lighter and build back up.`);
  return parts.join(' ') || 'Match last time.';
}

// The same set, at the limit, three times running: repeating it again will not help.
function easeOff(s, past, cfg) {
  const [a, b, c] = past;
  const lighter = s.weight - Math.max(cfg.step, roundTo(s.weight * 0.1, cfg.step));
  const stuck = c && a.left === 0 && a.weight === b.weight && b.weight === c.weight && a.reps <= c.reps && !b.warmup && !c.warmup;
  return stuck && lighter > 0 ? { ...s, weight: lighter, kind: 'reset' } : s;
}

export function planExercise(cfg, sessions, today) {
  const history = entriesFor(sessions, cfg.id); // newest first
  const last = history[0] || null;
  const gap = last ? daysBetween(last.date, today) : 0;
  const count = cfg.sets;
  return Array.from({ length: count }, (_, i) => {
    const at = h => h.sets.find(x => x.n === i);
    const same = history.map(at).find(Boolean) ?? null;
    const prev = same ?? last?.sets.at(-1) ?? null;
    let s = suggestSet(prev, cfg, gap);
    if (s.kind === 'hold') s = easeOff(s, history.map(at).filter(Boolean), cfg);
    if (!last) s.warmup = Boolean(cfg.warmupFirst && i === 0);
    return { ...s, last: same };
  });
}

// The workout you have gone longest without, so a changed order sorts itself out.
export function nextWorkout(sessions, routine) {
  const lastDone = id => sessions
    .filter(s => s.type === 'gym' && s.workoutId === id)
    .reduce((max, s) => Math.max(max, Date.parse(s.date) + s.savedAt / 1e13), 0);
  const ready = routine.filter(w => w.exercises.length);
  return ready.length ? ready.reduce((best, w) => (lastDone(w.id) < lastDone(best.id) ? w : best)) : null;
}

// Most you could lift once, estimated from one set (Epley). Rough above about 12 reps.
export const estimatedMax = (weight, reps) => (reps <= 1 ? weight : weight * (1 + reps / 30));

// Best working set of each day, oldest first. Lifts without weight are measured in reps.
export function progressOf(sessions, cfg) {
  const days = new Map();
  for (const { date, sets } of entriesFor(sessions, cfg.id).reverse()) {
    const working = sets.filter(s => !s.warmup && s.reps > 0);
    if (working.length) days.set(date, [...(days.get(date) || []), ...working]);
  }
  const all = [...days.values()].flat();
  const inReps = Boolean(cfg.bodyweight) || all.every(s => !s.weight);
  const score = s => (inReps ? s.reps : estimatedMax(s.weight, s.reps));
  const points = [...days].map(([date, sets]) => {
    const best = sets.reduce((a, b) => (score(b) > score(a) ? b : a));
    return { date, value: Math.round(score(best)), weight: best.weight, reps: best.reps };
  });
  return { inReps, points };
}

const inOrder = sessions => [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.savedAt - b.savedAt);

// Lifts that beat every earlier day, by session id. The first time a lift is done does not count.
export function newBests(sessions, isBodyweight = () => false) {
  const best = new Map(), found = new Map();
  for (const session of inOrder(sessions)) {
    for (const { exerciseId: id, sets } of session.entries || []) {
      const score = s => (isBodyweight(id) || !s.weight ? s.reps : estimatedMax(s.weight, s.reps));
      const working = sets.filter(s => !s.warmup && s.reps > 0);
      if (!working.length) continue;
      const top = working.reduce((a, b) => (score(b) > score(a) ? b : a));
      if (best.has(id) && score(top) > best.get(id)) found.set(session.id, [...(found.get(session.id) || []), { id, weight: top.weight, reps: top.reps }]);
      best.set(id, Math.max(score(top), best.get(id) || 0));
    }
  }
  return found;
}

// Every finished workout is a leaf. A full plant is kept and the next workout starts another.
// At most one flower per rung, on the first workout there with a new best.
export function grow(sessions, bests, { full, perRung }) {
  const all = inOrder(sessions), plants = [];
  all.forEach((s, k) => {
    if (k % full === 0) plants.push({ n: 0, flowers: [] });
    const p = plants.at(-1);
    p.n += 1;
    const rung = Math.ceil(p.n / perRung);
    if (bests.has(s.id) && !p.flowers.some(i => Math.ceil(i / perRung) === rung)) p.flowers.push(p.n);
  });
  return plants.length ? plants : [{ n: 0, flowers: [] }];
}

// First and latest day since a date, if the lift is stronger now.
export function gainSince(points, since) {
  const recent = points.filter(p => p.date >= since);
  const [from, to] = [recent[0], recent.at(-1)];
  return recent.length > 1 && to.value > from.value ? { from, to } : null;
}
