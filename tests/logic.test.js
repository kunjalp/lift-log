import test from 'node:test';
import assert from 'node:assert/strict';
import { goalLine, suggestSet, planExercise, nextWorkout, WORKOUTS } from '../logic.js';

const hip = WORKOUTS[0].exercises[0];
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
  assert.equal(nextWorkout([]).id, 'glute1');
  assert.equal(nextWorkout([gym('2026-12-01', 'glute1'), gym('2026-12-03', 'upper')]).id, 'glute2');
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
