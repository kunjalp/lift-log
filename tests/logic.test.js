import test from 'node:test';
import assert from 'node:assert/strict';
import { goalLine, suggestSet, planExercise, nextWorkout, estimatedMax, progressOf, newBests, grow, gainSince } from '../logic.js';
import { niceTicks } from '../chart.js';
import { readFileSync } from 'node:fs';
import { GOALS, STARTER, allExercises, offered, setCustom, exerciseConfig } from '../catalog.js';
import { VERSION } from '../screens.js';

const EXERCISES = allExercises();

const hip = exerciseConfig('hip-thrust', 'muscle', STARTER.overrides['hip-thrust']);
const set = (weight, reps, left, warmup = false) => ({ weight, reps, left, warmup });
const gym = (date, workoutId, entries = [], savedAt = 1) => ({ type: 'gym', date, workoutId, entries, savedAt });

test('adds weight at top of range with reps left', () => {
  assert.deepEqual([suggestSet(set(185, 10, 2), hip).weight, suggestSet(set(185, 10, 2), hip).reps], [195, 8]);
});
test('repeats at the limit, adds a rep otherwise, drops on a miss', () => {
  assert.equal(suggestSet(set(185, 10, 0), hip).weight, 185);
  assert.equal(suggestSet(set(185, 8, 2), hip).reps, 9);
  assert.equal(suggestSet(set(185, 6, 0), hip).weight, 175);
});
test('warm-up holds steady', () => assert.equal(suggestSet(set(75, 10, 4, true), hip).weight, 75));
test('breaks reduce weight', () => {
  assert.equal(suggestSet(set(100, 9, 1), hip, 14).weight, 90);
  assert.equal(suggestSet(set(100, 9, 1), hip, 50).weight, 80);
});
test('each set progresses separately', () => {
  const sets = [set(75, 10, 4, true), set(115, 10, 2), set(155, 9, 1), set(185, 8, 0)].map((s, n) => ({ ...s, n }));
  const plan = planExercise(hip, [gym('2026-12-01', 'glute1', [{ exerciseId: 'hip-thrust', sets }])], '2026-12-05');
  assert.deepEqual(plan.map(p => [p.weight, p.reps]), [[75, 10], [125, 8], [155, 10], [185, 8]]);
});
test('first time: first hip thrust set is a warm-up', () => {
  assert.deepEqual(planExercise(hip, [], '2026-12-05').map(p => p.warmup), [true, false, false, false]);
});
test('suggests the least recent workout', () => {
  assert.equal(nextWorkout([], STARTER.routine).id, 'glute1');
  assert.equal(nextWorkout([gym('2026-12-01', 'glute1'), gym('2026-12-03', 'upper')], STARTER.routine).id, 'glute2');
});
test('a skipped set does not shift the others', () => {
  const full = [set(75, 10, 4, true), set(115, 9, 2), set(155, 9, 1), set(185, 8, 0)].map((s, n) => ({ ...s, n }));
  const sessions = [
    gym('2026-12-01', 'glute1', [{ exerciseId: 'hip-thrust', sets: full }]),
    gym('2026-12-05', 'glute1', [{ exerciseId: 'hip-thrust', sets: full.slice(1) }]),
  ];
  const plan = planExercise(hip, sessions, '2026-12-08');
  assert.deepEqual([plan[0].weight, plan[0].warmup, plan[3].weight], [75, true, 185]);
});
test('one goal line covers the exercise', () => {
  assert.equal(goalLine([{ kind: 'warmup', warmup: true }, { kind: 'up' }, { kind: 'up' }, { kind: 'rep' }]), 'More weight on sets 1 and 2. More reps on set 3.');
  assert.equal(goalLine([{ kind: 'warmup', warmup: true }, { kind: 'hold' }]), 'Match last time.');
});
test('the original routine keeps its numbers', () => {
  assert.deepEqual([hip.sets, hip.lo, hip.hi, hip.step, hip.rest], [4, 8, 10, 10, 120]);
  const row = exerciseConfig('cable-row', 'muscle');
  assert.deepEqual([row.sets, row.lo, row.hi, row.step, row.rest], [3, 12, 15, 5, 90]);
});
test('goal sets reps and rest, own edits win', () => {
  const squat = exerciseConfig('back-squat', 'strength');
  assert.deepEqual([squat.lo, squat.hi, squat.rest], [4, 6, 180]);
  assert.equal(exerciseConfig('back-squat', 'strength', { hi: 5 }).hi, 5);
});
test('focus changes one muscle group and leaves the rest', () => {
  const focus = { Glutes: 'grow', Back: 'strong', Arms: 'strong', Legs: 'maintain', Shoulders: 'maintain' };
  const nums = (id, own) => { const c = exerciseConfig(id, 'muscle', own, focus); return [c.sets, c.lo, c.hi, c.rest]; };
  assert.deepEqual(nums('hip-thrust', STARTER.overrides['hip-thrust']), [4, 8, 10, 120]);
  for (const id of ['rdl', 'step-up', 'split-squat']) assert.deepEqual(nums(id), [3, 8, 10, 120], id); // glute lifts are not cut
  assert.deepEqual(nums('leg-extension'), [2, 12, 15, 90]);
  assert.deepEqual(nums('cable-row'), [3, 4, 6, 180]);
  assert.deepEqual(nums('bicep-curl'), [3, 8, 12, 90]);
  assert.deepEqual(nums('shoulder-press'), [2, 12, 15, 90]);
  assert.deepEqual(nums('cable-fly'), [3, 12, 15, 90]);
  assert.equal(exerciseConfig('rdl', 'muscle', undefined, { Glutes: 'maintain' }).sets, 3);
  assert.equal(exerciseConfig('rdl', 'strength', undefined, { Glutes: 'grow', Legs: 'strong' }).lo, 8);
});
test('editing one end of the rep range survives a focus change', () => {
  const at = own => { const c = exerciseConfig('cable-row', 'muscle', own, { Back: 'strong' }); return [c.lo, c.hi]; };
  assert.deepEqual(at({ lo: 10 }), [10, 12]);
  assert.deepEqual(at({ hi: 3 }), [1, 3]);
});
test('switching to a low-rep focus raises the weight to match', () => {
  const row = exerciseConfig('cable-row', 'strength');
  const pick = (...a) => { const s = suggestSet(set(...a), row); return [s.weight, s.reps, s.kind]; };
  assert.deepEqual(pick(70, 13, 1), [80, 6, 'up']);
  assert.deepEqual(pick(70, 13, 0), [75, 6, 'up']);
  assert.deepEqual(pick(10, 9, 0), [10, 6, 'hold']);
});
test('exercise list is sound', () => {
  assert.equal(new Set(EXERCISES.map(e => e.id)).size, EXERCISES.length);
  const ids = EXERCISES.map(e => e.id);
  assert.ok(STARTER.routine.flatMap(w => w.exercises).every(id => ids.includes(id)));
  for (const e of EXERCISES) for (const goal of Object.keys(GOALS)) {
    const c = exerciseConfig(e.id, goal);
    assert.ok(c.lo < c.hi && c.step > 0 && c.rest > 0 && c.sets > 0, `${e.id} ${goal}`);
  }
});
test('switching to a high-rep goal lowers the weight', () => {
  const s = suggestSet(set(100, 9, 1), exerciseConfig('back-squat', 'endurance'));
  assert.deepEqual([s.weight, s.reps, s.kind], [85, 15, 'down']);
});
test('bodyweight lifts progress by reps', () => {
  const push = exerciseConfig('push-up', 'muscle');
  assert.equal(suggestSet(null, push).weight, 0);
  assert.deepEqual([suggestSet(set(0, 15, 2), push).weight, suggestSet(set(0, 15, 2), push).reps], [0, 16]);
  assert.deepEqual([suggestSet(set(0, 4, 0), push).weight, suggestSet(set(0, 4, 0), push).kind], [0, 'hold']);
});
test('no workouts yet', () => assert.equal(nextWorkout([], []), null));
test('strength graph: best working set per day, warm-ups left out', () => {
  assert.ok(estimatedMax(185, 10) > estimatedMax(185, 8));
  assert.equal(estimatedMax(185, 1), 185);
  const log = (date, sets, at) => gym(date, 'glute1', [{ exerciseId: 'hip-thrust', sets }], at);
  const { inReps, points } = progressOf([
    log('2026-12-08', [set(75, 10, 4, true), set(185, 10, 1)]),
    log('2026-12-01', [set(300, 10, 4, true), set(155, 10, 1), set(185, 8, 0)]),
    log('2026-12-08', [set(100, 5, 1)], 2),
  ], hip);
  assert.equal(inReps, false);
  assert.deepEqual(points, [{ date: '2026-12-01', value: 234, weight: 185, reps: 8 }, { date: '2026-12-08', value: 247, weight: 185, reps: 10 }]);
});
test('strength graph: bodyweight lifts count reps', () => {
  const { inReps, points } = progressOf([gym('2026-12-01', 'x', [{ exerciseId: 'push-up', sets: [set(0, 12, 1), set(0, 9, 0)] }])], exerciseConfig('push-up', 'muscle'));
  assert.deepEqual([inReps, points[0].value], [true, 12]);
});
test('axis ticks cover the data', () => {
  for (const [a, b] of [[234, 247], [10, 10], [5, 400], [12, 13]]) { const t = niceTicks(a, b); assert.ok(t[0] <= a && t.at(-1) >= b && t.length >= 2 && t.length <= 6, `${a} ${b} ${t}`); }
});
test('own exercises get sensible numbers, and deleted ones keep their name', () => {
  setCustom([{ id: 'own-1', name: 'Belt Squat', group: 'Legs', kind: 'big' }, { id: 'own-2', name: 'Old One', group: 'Arms', kind: 'body', gone: true }]);
  const own = exerciseConfig('own-1', 'strength');
  assert.deepEqual([own.name, own.lo, own.hi, own.rest, own.step], ['Belt Squat', 4, 6, 180, 5]);
  assert.ok(offered().some(e => e.id === 'own-1') && !offered().some(e => e.id === 'own-2'));
  assert.equal(exerciseConfig('own-2', 'muscle').name, 'Old One');
  assert.equal(exerciseConfig('pallof-press', 'muscle').name, 'Pallof Press (per side)');
  assert.ok(!offered().some(e => e.id === 'pallof-press'));
  assert.ok(exerciseConfig('not-a-thing', 'muscle').sets > 0);
  setCustom([]);
});
test('version in Settings matches the cached version', () => {
  assert.match(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), new RegExp(`rung-v${VERSION}'`));
});
test('three stuck sessions at the limit ease off once, then build again', () => {
  const press = exerciseConfig('shoulder-press', 'muscle');
  const day = (d, ...sets) => gym(d, 'upper', [{ exerciseId: 'shoulder-press', sets: sets.map((s, n) => ({ ...s, n })) }]);
  const plan = (...days) => planExercise(press, days, '2026-12-20').map(s => [s.weight, s.reps, s.kind]);
  const same = ['2026-12-05', '2026-12-10', '2026-12-15'].map(d => day(d, set(40, 12, 0)));
  assert.deepEqual(plan(...same)[0], [35, 12, 'reset']);
  assert.deepEqual(plan(...same.slice(1))[0], [40, 12, 'hold']); // only twice
  assert.equal(plan(same[0], same[1], day('2026-12-15', set(40, 12, 2)))[0][2], 'rep'); // had more in the tank
  assert.equal(plan(same[0], same[1], day('2026-12-15', set(40, 13, 0)))[0][2], 'hold'); // still moving
  assert.deepEqual(plan(...same, day('2026-12-18', set(35, 12, 2)))[0], [35, 13, 'rep']); // no second drop
  assert.equal(goalLine([{ kind: 'up' }, { kind: 'reset' }]), 'More weight on set 1. Stuck on set 2, so go lighter and build back up.');
});
test('the plant: a leaf per workout, new plant after a full one, one flower per rung', () => {
  const size = { full: 40, perRung: 4 };
  assert.deepEqual(grow([], new Map(), size), [{ n: 0, flowers: [] }]);
  const lift = (i, w) => ({ ...gym(`2026-01-${String(i).padStart(2, '0')}`, 'x', [{ exerciseId: 'rdl', sets: [set(w, 8, 1)] }], i), id: `s${i}` });
  const some = [lift(1, 50), lift(2, 55), { id: 'h', type: 'home', date: '2026-01-03', savedAt: 3 }, lift(4, 60), lift(5, 60), lift(6, 65)];
  const bests = newBests(some);
  assert.deepEqual([...bests.keys()], ['s2', 's4', 's6']);
  assert.deepEqual(grow(some, bests, size), [{ n: 6, flowers: [2, 6] }]);
  const many = n => Array.from({ length: n }, (_, i) => ({ id: i, type: 'home', date: '2026-01-01', savedAt: i }));
  assert.deepEqual(grow(many(40), new Map(), size).map(p => p.n), [40]);
  assert.deepEqual(grow(many(41), new Map(), size).map(p => p.n), [40, 1]);
});
test('going up compares the first and latest day in the window', () => {
  const p = (date, value) => ({ date, value });
  assert.deepEqual(gainSince([p('2026-10-01', 50), p('2026-12-01', 90), p('2026-12-10', 100)], '2026-11-25'), { from: p('2026-12-01', 90), to: p('2026-12-10', 100) });
  assert.equal(gainSince([p('2026-10-01', 50), p('2026-12-10', 100)], '2026-11-25'), null);
});
