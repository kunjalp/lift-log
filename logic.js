// Pure workout rules: no DOM, no storage.
const ex = (id, name, sets, lo, hi, step, extra = {}) => ({ id, name, sets, lo, hi, step, rest: 120, ...extra });

export const WORKOUTS = [
  { id: 'glute1', name: 'Glute 1', exercises: [
    ex('hip-thrust', 'Hip Thrust', 4, 8, 10, 10, { warmupFirst: true }),
    ex('rdl', 'RDL', 3, 8, 10, 5),
    ex('step-up', 'Step-up (per leg)', 3, 8, 10, 5),
  ] },
  { id: 'glute2', name: 'Glute 2', exercises: [
    ex('split-squat', 'Bulgarian Split Squat (per leg)', 3, 8, 10, 5, { swaps: ['leg-press', 'goblet-squat'] }),
    ex('sumo-squat', 'Sumo Squat', 3, 8, 12, 5, { swaps: ['leg-press', 'goblet-squat'] }),
    ex('abduction', 'Hip Abduction Machine', 3, 12, 15, 5, { rest: 90 }),
    ex('kickback', 'Cable Glute Kickback (per leg)', 3, 10, 12, 5, { rest: 90 }),
  ] },
  { id: 'upper', name: 'Upper Body', exercises: [
    ex('lat-pulldown', 'Lat Pull-Down', 3, 12, 15, 5, { rest: 90 }),
    ex('cable-row', 'Seated Cable Row', 3, 12, 15, 5, { rest: 90 }),
    ex('shoulder-press', 'Shoulder Press', 3, 12, 15, 5, { rest: 90, swaps: ['lateral-raise'] }),
    ex('tricep-kickback', 'Tricep Kickback', 3, 12, 15, 2.5, { rest: 90 }),
    ex('bicep-curl', 'Bicep Curl', 3, 12, 15, 2.5, { rest: 90 }),
  ] },
];

export const SWAPS = [
  ex('leg-press', 'Leg Press', 3, 8, 12, 10),
  ex('goblet-squat', 'Goblet Squat', 3, 8, 12, 5),
  ex('lateral-raise', 'Lateral Raise', 3, 12, 15, 2.5, { rest: 90 }),
];

export const ALL_EXERCISES = [...WORKOUTS.flatMap(w => w.exercises), ...SWAPS];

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
  if (!prev) return { weight: '', reps: cfg.lo, warmup: false, kind: 'new' };
  const { weight, reps, left, warmup } = prev;
  const out = (w, r, kind) => ({ weight: Math.max(0, w), reps: r, warmup, kind });
  if (gapDays >= 14) {
    const factor = gapDays >= 42 ? 0.8 : 0.9;
    return out(roundTo(weight * factor, cfg.step), warmup ? reps : cfg.lo, 'break');
  }
  if (warmup) return out(weight, reps, 'warmup');
  if (left === null || left === undefined) return out(weight, reps, 'hold');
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
  if (which('new').length) return 'First time here. Enter the weights you use.';
  if (which('break').length) return 'Lighter today because you have had time off.';
  const parts = [];
  if (which('up').length) parts.push(`More weight on ${list(which('up'))}.`);
  if (which('rep').length) parts.push(`More reps on ${list(which('rep'))}.`);
  if (which('down').length) parts.push(`Less weight on ${list(which('down'))}.`);
  return parts.join(' ') || 'Match last time.';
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
    const s = suggestSet(prev, cfg, gap);
    if (!last) s.warmup = Boolean(cfg.warmupFirst && i === 0);
    return { ...s, last: same };
  });
}

// The workout you have gone longest without, so a changed order sorts itself out.
export function nextWorkout(sessions) {
  const lastDone = id => sessions
    .filter(s => s.type === 'gym' && s.workoutId === id)
    .reduce((max, s) => Math.max(max, Date.parse(s.date) + s.savedAt / 1e13), 0);
  return WORKOUTS.reduce((best, w) => (lastDone(w.id) < lastDone(best.id) ? w : best));
}
