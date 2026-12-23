// The exercise list and the goals. Numbers here are the "build muscle" defaults;
// other goals change reps and rest, and a person's own edits win over both.
const big = { sets: 3, lo: 8, hi: 12, step: 5, rest: 120, size: 'big' };
const small = { sets: 3, lo: 12, hi: 15, step: 5, rest: 90, size: 'small' };
const light = { ...small, step: 2.5 };
const body = { bodyweight: true };

const LIST = {
  Glutes: [
    ['hip-thrust', 'Hip Thrust', big, { hi: 10, step: 10 }],
    ['glute-bridge', 'Glute Bridge', big, { step: 10 }],
    ['kickback', 'Cable Glute Kickback (per leg)', small, { lo: 10, hi: 12 }],
    ['abduction', 'Hip Abduction Machine', small],
    ['cable-abduction', 'Cable Hip Abduction (per leg)', light],
    ['back-extension', 'Back Extension', small, body],
    ['pull-through', 'Cable Pull-Through', small],
  ],
  Legs: [
    ['back-squat', 'Barbell Back Squat', big],
    ['front-squat', 'Front Squat', big],
    ['goblet-squat', 'Goblet Squat', big],
    ['sumo-squat', 'Sumo Squat', big],
    ['hack-squat', 'Hack Squat', big, { step: 10 }],
    ['smith-squat', 'Smith Machine Squat', big],
    ['leg-press', 'Leg Press', big, { step: 10 }],
    ['split-squat', 'Bulgarian Split Squat (per leg)', big, { hi: 10 }],
    ['walking-lunge', 'Walking Lunge (per leg)', big],
    ['reverse-lunge', 'Reverse Lunge (per leg)', big],
    ['step-up', 'Step-up (per leg)', big, { hi: 10 }],
    ['deadlift', 'Deadlift', big, { lo: 5, hi: 8, step: 10, rest: 180 }],
    ['sumo-deadlift', 'Sumo Deadlift', big, { lo: 5, hi: 8, step: 10, rest: 180 }],
    ['rdl', 'RDL', big, { hi: 10 }],
    ['single-leg-rdl', 'Single-leg RDL (per leg)', big],
    ['leg-extension', 'Leg Extension', small],
    ['lying-leg-curl', 'Lying Leg Curl', small],
    ['seated-leg-curl', 'Seated Leg Curl', small],
    ['adduction', 'Hip Adduction Machine', small],
    ['standing-calf', 'Standing Calf Raise', small],
    ['seated-calf', 'Seated Calf Raise', small],
  ],
  Back: [
    ['lat-pulldown', 'Lat Pull-Down', small],
    ['cable-row', 'Seated Cable Row', small],
    ['barbell-row', 'Barbell Row', big],
    ['dumbbell-row', 'Dumbbell Row (per arm)', big],
    ['chest-supported-row', 'Chest-supported Row', big],
    ['machine-row', 'Machine Row', big],
    ['tbar-row', 'T-bar Row', big],
    ['pull-up', 'Pull-up', big, { lo: 5, hi: 10, ...body }],
    ['chin-up', 'Chin-up', big, { lo: 5, hi: 10, ...body }],
    ['straight-arm-pulldown', 'Straight-arm Pull-Down', light],
    ['shrug', 'Shrug', small],
  ],
  Chest: [
    ['bench-press', 'Barbell Bench Press', big],
    ['incline-bench', 'Incline Bench Press', big],
    ['dumbbell-bench', 'Dumbbell Bench Press', big],
    ['incline-dumbbell', 'Incline Dumbbell Press', big],
    ['machine-chest-press', 'Machine Chest Press', big],
    ['push-up', 'Push-up', big, { hi: 15, size: 'small', ...body }],
    ['dip', 'Dip', big, { lo: 5, hi: 10, ...body }],
    ['cable-fly', 'Cable Fly', light],
    ['pec-deck', 'Pec Deck', small],
  ],
  Shoulders: [
    ['shoulder-press', 'Shoulder Press', small],
    ['overhead-press', 'Barbell Overhead Press', big],
    ['arnold-press', 'Arnold Press', big],
    ['lateral-raise', 'Lateral Raise', light],
    ['cable-lateral-raise', 'Cable Lateral Raise (per arm)', light],
    ['rear-delt-fly', 'Rear Delt Fly', light],
    ['face-pull', 'Face Pull', light],
    ['front-raise', 'Front Raise', light],
  ],
  Arms: [
    ['bicep-curl', 'Bicep Curl', light],
    ['hammer-curl', 'Hammer Curl', light],
    ['preacher-curl', 'Preacher Curl', light],
    ['cable-curl', 'Cable Curl', light],
    ['tricep-pushdown', 'Tricep Pushdown', light],
    ['tricep-kickback', 'Tricep Kickback', light],
    ['overhead-extension', 'Overhead Tricep Extension', light],
    ['skull-crusher', 'Skull Crusher', light],
    ['close-grip-bench', 'Close-grip Bench Press', big],
  ],
  Core: [
    ['cable-crunch', 'Cable Crunch', small],
    ['crunch', 'Crunch', small, body],
    ['reverse-crunch', 'Reverse Crunch', small, body],
    ['hanging-knee-raise', 'Hanging Knee Raise', small, { lo: 8, hi: 12, ...body }],
    ['hanging-leg-raise', 'Hanging Leg Raise', small, { lo: 6, hi: 12, ...body }],
    ['russian-twist', 'Russian Twist', small],
    ['pallof-press', 'Pallof Press (per side)', light],
  ],
};

export const GROUPS = Object.entries(LIST).map(([name, items]) =>
  ({ name, exercises: items.map(([id, label, kind, extra]) => ({ id, name: label, group: name, ...kind, ...extra })) }));
export const EXERCISES = GROUPS.flatMap(g => g.exercises);
const byId = new Map(EXERCISES.map(e => [e.id, e]));

export const GOALS = {
  muscle: { name: 'Build muscle', note: 'Around 8–12 reps on big lifts, 2 min rest' },
  strength: { name: 'Get stronger', note: '4–6 reps on big lifts, 3 min rest', big: { lo: 4, hi: 6, rest: 180 }, small: { lo: 8, hi: 12, rest: 90 } },
  endurance: { name: 'Build endurance', note: '15–20 reps, 1 min rest', big: { lo: 15, hi: 20, rest: 60 }, small: { lo: 15, hi: 20, rest: 60 } },
  general: { name: 'General fitness', note: '10–15 reps, up to 90 sec rest', big: { lo: 10, hi: 15, rest: 90 }, small: { lo: 10, hi: 15, rest: 60 } },
};

export function exerciseConfig(id, goal, own) {
  const base = byId.get(id);
  return { ...base, ...GOALS[goal]?.[base.size], ...own };
}

// The routine this app was first built around.
export const STARTER = {
  routine: [
    { id: 'glute1', name: 'Glute 1', exercises: ['hip-thrust', 'rdl', 'step-up'] },
    { id: 'glute2', name: 'Glute 2', exercises: ['split-squat', 'sumo-squat', 'abduction', 'kickback'] },
    { id: 'upper', name: 'Upper Body', exercises: ['lat-pulldown', 'cable-row', 'shoulder-press', 'tricep-kickback', 'bicep-curl'] },
  ],
  overrides: { 'hip-thrust': { sets: 4, warmupFirst: true } },
};
