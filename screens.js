// Markup only. Everything here returns a string and changes nothing.
import { planExercise, nextWorkout, goalLine, progressOf } from './logic.js';
import { GROUP_NAMES, KINDS, GOALS, FOCUS, allExercises, offered, exerciseConfig } from './catalog.js';

export const VERSION = 13; // shown in Settings; bump together with CACHE in sw.js

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const localDay = date => date.toLocaleDateString('en-CA');
export const today = () => localDay(new Date());
const shown = (d, extra) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...extra });
const thisYear = d => d.slice(0, 4) === today().slice(0, 4);
// The year appears only when it is not this one.
export const nice = d => shown(d, thisYear(d) ? { weekday: 'short' } : { year: 'numeric' });
export const short = d => shown(d, thisYear(d) ? {} : { year: 'numeric' });
export const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const workoutById = (state, id) => state.routine.find(w => w.id === id);
export const config = (state, id) => exerciseConfig(id, state.goal, state.overrides[id], state.focus);
// Sessions and drafts carry the name, so history survives a deleted workout.
const nameOf = (state, item) => esc(workoutById(state, item.workoutId)?.name || item.name || 'Workout');
const lifted = x => (Number(x.weight) ? `${esc(x.weight)} × ${esc(x.reps)}` : `${esc(x.reps)} reps`);
export const progress = draft => {
  const sets = draft.entries.flatMap(e => e.sets);
  return { done: sets.filter(s => s.done).length, total: sets.length };
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const TICK = icon('M5 13l4 4L19 7');
const CHEVRON = icon('M9 6l6 6-6 6');
const section = (title, note = '') => `<div class="section"><h2>${title}</h2><span>${note}</span></div>`;
const row = (attrs, label, note = '') => `<button class="row" ${attrs}><span>${label}</span><span>${note}${CHEVRON}</span></button>`;

export const TITLES = { train: 'Rung', history: 'History', progress: 'Progress', settings: 'Settings' };
const BACK = icon('M15 6l-6 6 6 6');
export function header(state, lifting) {
  if (state.editing) return `<div><button class="back" data-act="leave-workout" aria-label="Back to workouts">${BACK}</button><h1>Edit workout</h1></div>`;
  if (state.setup) return `<div>${state.setup === 'routine' ? `<button class="back" data-act="setup" data-step="goal" aria-label="Back to goal">${BACK}</button>` : ''}<h1>Rung</h1></div>`;
  if (state.page === 'routine') return `<div><button class="back" data-act="leave-routine" aria-label="Back">${BACK}</button><h1>My workouts</h1></div>`;
  if (!lifting) return `<div><h1>${TITLES[state.tab]}</h1></div>`;
  const p = progress(state.draft);
  return `<div><button class="back" data-act="minimise" aria-label="Back to home">${BACK}</button>
    <div class="grow"><h1>${nameOf(state, state.draft)}</h1><p class="xs muted num"><span id="elapsed"></span>${p.done} of ${p.total} sets</p></div>
    <button class="finish ${p.done === p.total ? 'ready' : ''}" data-act="finish">Finish</button></div>
    <div class="track"><i style="width:${(100 * p.done) / p.total}%"></i></div>`;
}

function week(state) {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return `<div class="week">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, i) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const day = localDay(date);
    const types = state.sessions.filter(s => s.date === day).map(s => s.type);
    const mark = types.includes('gym') ? 'gym' : types.includes('home') ? 'home' : '';
    return `<div class="${mark} ${day === today() ? 'today' : ''}"><small>${letter}</small><span class="num">${date.getDate()}</span><i></i></div>`;
  }).join('')}</div>`;
}

function target(state, id) {
  const cfg = config(state, id);
  const weights = planExercise(cfg, state.sessions, today()).map(p => Number(p.weight)).filter(Boolean);
  return weights.length ? `${plural(cfg.sets, 'set')}, up to ${Math.max(...weights)} lb` : plural(cfg.sets, 'set');
}

function lastDone(state, id) {
  const dates = state.sessions.filter(s => s.workoutId === id).map(s => s.date).sort();
  return dates.length ? `Last done ${nice(dates.at(-1))}` : 'Not done yet';
}

export const isHomeToday = s => s.type === 'home' && s.date === today();
export function home(state) {
  const open = state.draft;
  const main = open || nextWorkout(state.sessions, state.routine);
  if (!main) return `${week(state)}${empty('You have no workouts yet. Add one to get your first plan.')}<button class="primary" data-act="edit-routine">Add a workout</button>`;
  const others = state.routine.filter(w => w !== main && w.exercises.length);
  const p = open && progress(open);
  const names = open ? open.entries.map(e => e.exerciseId) : main.exercises;
  return `${week(state)}
    <section class="next"><p class="small muted">${open ? `In progress, ${p.done} of ${p.total} sets done` : 'Up next'}</p><h2>${open ? nameOf(state, open) : esc(main.name)}</h2>
      <div class="rows">${names.map(id => `<div class="row"><span>${config(state, id).name}</span><span class="num">${target(state, id)}</span></div>`).join('')}</div>
      <button class="primary" ${open ? 'data-act="resume"' : `data-act="start" data-id="${esc(main.id)}"`}>${open ? 'Continue workout' : 'Start workout'}</button></section>
    ${open ? '' : `${section(others.length ? 'Do a different one' : 'Something else')}<div class="rows">
      ${others.map(w => row(`data-act="start" data-id="${esc(w.id)}"`, esc(w.name), lastDone(state, w.id))).join('')}
      <button class="row" role="checkbox" aria-checked="${state.sessions.some(isHomeToday)}" data-act="home"><span><b>I worked out at home today</b><span class="xs muted">Marks the day. No sets or weights.</span></span><span>${TICK}</span></button>
      ${row('data-act="edit-routine"', 'Edit my workouts')}</div>`}`;
}

function setRow(state, entry, i, s, j) {
  const at = `data-i="${i}" data-j="${j}"`;
  const current = j === entry.sets.findIndex(x => !x.done);
  const number = entry.sets.slice(0, j + 1).filter(x => !x.warmup).length;
  const label = s.warmup ? 'warm-up set' : `set ${number}`;
  const asked = !(s.left === null || s.left === undefined || s.left === '');
  const hint = j ? esc(entry.sets[j - 1].weight) : '';
  const reps = `<label class="cell"><input type="number" inputmode="numeric" min="0" step="1" ${at} data-f="reps" value="${esc(s.reps)}" aria-label="Reps, ${label}"><small>reps</small></label>`;
  return `<div class="set ${s.done ? 'done' : current ? 'current' : ''}">
    <button class="no ${s.warmup ? 'w' : ''}" data-act="set-menu" ${at} aria-label="Options for ${label}">${s.warmup ? 'W' : number}</button>
    <div class="field"><label class="cell"><input class="${s.kind === 'up' && !s.done ? 'up' : ''}" type="number" inputmode="decimal" min="0" step="any" ${at} data-f="weight" value="${esc(s.weight)}" placeholder="${hint || 'Enter'}" aria-label="Weight in pounds, ${label}"><small>lb</small></label>
      ${current ? `<div class="stepper"><button data-act="step-reps" ${at} data-n="-1" aria-label="One rep fewer">${icon('M6 12h12')}</button>${reps}<button data-act="step-reps" ${at} data-n="1" aria-label="One rep more">${icon('M12 6v12M6 12h12')}</button></div>` : reps}
      ${s.done && !s.warmup ? `<button class="cell left" data-act="ask" ${at} aria-label="Change reps left, ${label}"><b>${asked ? (s.left >= 4 ? '4+' : esc(s.left)) : '?'}</b><small>left</small></button>` : ''}</div>
    <button class="check ${state.popped === `${i}-${j}` ? 'pop' : ''}" data-act="done" ${at} aria-label="${s.done ? 'Undo' : 'Finish'} ${label}" aria-pressed="${s.done}">${TICK}</button>
    ${s.last && !s.done ? `<p class="last xs muted num">Last time ${lifted(s.last)}</p>` : ''}</div>`;
}

export function workout(state) {
  const { draft } = state;
  return `${draft.entries.map((entry, i) => {
      const cfg = config(state, entry.exerciseId);
      const total = entry.sets.length;
      const done = entry.sets.filter(s => s.done).length;
      if (i !== draft.open) {
        const note = done === total ? '<span class="ok">Done</span>' : done ? `${done} of ${total}` : plural(total, 'set');
        return `<section class="lift">${row(`data-act="open" data-i="${i}"`, cfg.name, note)}</section>`;
      }
      return `<section class="lift open" id="open"><div class="band"><h2>${cfg.name}</h2>
          <button data-act="ex-menu" data-i="${i}" aria-label="Swap or edit ${cfg.name}">${icon('M5 12h.01M12 12h.01M19 12h.01')}</button></div>
        <p class="goal">${goalLine(entry.sets)}</p>
        ${entry.sets.map((s, j) => setRow(state, entry, i, s, j)).join('')}
        <button class="add quiet" data-act="add-set" data-i="${i}">Add set</button></section>`;
    }).join('')}
    <button class="quiet center" data-act="discard" data-confirm="Tap again to discard">Discard workout</button>`;
}

export function dock(state) {
  const { draft, asking } = state;
  const s = asking && draft.entries[asking.i]?.sets[asking.j];
  if (!s && !draft.restEnd) return '';
  return `<div>${s ? `<h2 style="font-size:1rem;font-weight:600">How many more reps could you have done?</h2>
      <div class="effort">${[0, 1, 2, 3, 4].map(n => `<button data-act="effort" data-n="${n}" class="${s.left === n ? 'on' : ''}">${n === 4 ? '4+' : n}</button>`).join('')}</div>` : ''}
    ${draft.restEnd ? `<div class="rest"><p><span class="numeral" id="rest"></span><span class="small muted" id="rest-label"></span></p><button data-act="rest" data-n="-15" aria-label="15 seconds less">−15</button><button data-act="rest" data-n="15" aria-label="15 seconds more">+15</button><button data-act="rest" data-n="0">Skip</button></div>` : ''}</div>`;
}

const empty = text => `<div class="empty" role="status"><p>${text}</p></div>`;

export function history(state) {
  const list = [...state.sessions].sort((a, b) => b.date.localeCompare(a.date) || b.savedAt - a.savedAt);
  if (!list.length) return empty('No workouts yet. Finished ones show up here with every set you did.');
  return `<div class="rows">${list.map(s => {
    const entries = s.entries || [];
    const count = entries.reduce((n, e) => n + e.sets.length, 0);
    return `<details><summary class="row"><span><b>${s.type === 'home' ? 'Home workout' : nameOf(state, s)}</b><span class="xs muted">${nice(s.date)}</span></span><span>${count ? plural(count, 'set') : ''}${CHEVRON}</span></summary>
      ${entries.map(e => `<div class="entry"><p>${esc(config(state, e.exerciseId).name)}</p><p class="muted num">${e.sets.map(x => `${lifted(x)}${x.warmup ? ' warm-up' : ''}`).join(', ')}</p></div>`).join('')}
      <button class="quiet" data-act="delete" data-store="sessions" data-id="${esc(s.id)}" data-confirm="Tap again to delete">Delete workout</button></details>`;
  }).join('')}</div>`;
}

// Exercises with at least one working set, most-trained first.
export function trackedLifts(state) {
  return allExercises().map(e => ({ id: e.id, name: e.name, days: progressOf(state.sessions, config(state, e.id)).points.length }))
    .filter(e => e.days).sort((a, b) => b.days - a.days);
}
export const shownLift = state => { const all = trackedLifts(state); return (all.find(e => e.id === state.lift) || all[0])?.id; };
const chooser = (act, label) => `<button class="chooser" data-act="${act}" aria-haspopup="dialog"><h2>${label}</h2>${icon('M6 9l6 6 6-6')}</button>`;

export function progressTab(state) {
  return `<div class="tabs">${[['lifts', 'Lifts'], ['photos', 'Photos']].map(([id, label]) => `<button data-act="view" data-id="${id}" class="${id === state.view ? 'on' : ''}" aria-pressed="${id === state.view}">${label}</button>`).join('')}</div>
    ${state.view === 'lifts' ? lifts(state) : photos(state)}`;
}

function change({ inReps, points }) {
  const [first, last] = [points[0], points.at(-1)];
  const diff = last.value - first.value;
  const unit = inReps ? (Math.abs(diff) === 1 ? 'rep' : 'reps') : 'lb';
  return diff ? `${diff > 0 ? 'Up' : 'Down'} ${Math.abs(diff)} ${unit} since ${nice(first.date)}` : `Same as ${nice(first.date)}`;
}

function lifts(state) {
  const id = shownLift(state);
  if (!id) return empty('No lifts to show yet. Finish a workout and your progress starts here.');
  const data = progressOf(state.sessions, config(state, id));
  const several = data.points.length > 1;
  return `${chooser('pick-lift', config(state, id).name)}
    <p class="reading"><span class="numeral" id="reading">${data.points.at(-1).value}</span> <span class="muted">${data.inReps ? 'reps, best set' : 'lb estimated strength'}</span></p>
    <p class="small muted num" id="reading-set"></p>
    ${several ? `<div id="chart"></div><p class="small">${change(data)}</p>` : '<p class="small note">Do this lift on one more day and your line starts.</p>'}
    ${data.inReps ? '' : '<p class="small muted note">An estimate of the most you could lift once, from your best set that day. It is rough when the set is over 12 reps.</p>'}
    ${section('Every day', data.inReps ? 'Best set' : 'Best set, estimate')}<div class="rows">${[...data.points].reverse().map(p => `<div class="row"><span>${nice(p.date)}</span><span class="num">${lifted(p)}${data.inReps ? '' : `<b class="est">${p.value}</b>`}</span></div>`).join('')}</div>`;
}
export const readingSet = p => `${lifted(p)} on ${nice(p.date)}`;

function photos(state) {
  const list = state.photos.filter(p => p.pose === state.pose).sort((a, b) => a.date.localeCompare(b.date));
  const pick = side => list.find(p => p.id === state.compare[side]) || (side ? list.at(-1) : list[0]);
  return `<div class="photos">${chooser('pick-pose', `${state.pose} photos`)}
    ${list.length ? `<div class="pair ${list.length === 1 ? 'single' : ''}">${(list.length === 1 ? [0] : [0, 1]).map(side => { const p = pick(side); return `<div>
        ${list.length === 1 ? `<p class="small">${nice(p.date)}</p>` : `<select data-compare="${side}" aria-label="${side ? 'After' : 'Before'} photo">${list.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${nice(x.date)}</option>`).join('')}</select>`}
        <img src="${esc(p.data)}" alt="${esc(p.pose)} photo from ${nice(p.date)}"><p class="xs muted num">${p.hips ? `Hips ${esc(p.hips)} in` : ''}</p>
        <button class="quiet" data-act="delete" data-store="photos" data-id="${esc(p.id)}" data-confirm="Tap again to delete">Delete photo</button></div>`; }).join('')}</div>`
      : empty(`No ${state.pose.toLowerCase()} photos yet. Use the same spot, light and distance each time so the change you see is real. Photos stay on this phone.`)}
    <button class="primary" data-act="add-photo">Add ${state.pose.toLowerCase()} photo</button></div>`;
}

export const TEXT_SIZES = { small: ['Small', '87.5%'], default: ['Default', ''], large: ['Large', '106%'], xlarge: ['Extra large', '120%'] };

export function settings(state) {
  return `<div class="rows">${row('data-act="goal"', 'Goal', GOALS[state.goal].name)}
      ${row('data-act="focus"', 'Focus by muscle', Object.keys(state.focus).length ? `${Object.keys(state.focus).length} set` : 'Off')}
      ${row('data-act="edit-routine"', 'My workouts', plural(state.routine.length, 'workout'))}
      ${row('data-act="text-size"', 'Text size', TEXT_SIZES[state.textSize][0])}</div>
    ${section('Backup')}<div class="rows">${row('data-act="export"', 'Save a backup', 'Includes photos')}
      ${row('data-act="ask-restore"', 'Restore a backup')}</div>
    <p class="xs muted version">Version ${VERSION}</p>`;
}

/* First-time setup */
export const setup = {
  install: () => `<div class="lead"><h2>Add it to your Home Screen first</h2><p class="muted">Your workouts are saved on this phone, inside the Home Screen app. Anything you log in the browser will not move over.</p></div>
    <ol class="rows steps"><li>Tap the Share button</li><li>Choose Add to Home Screen</li><li>Open Rung from the new icon</li></ol>
    <button class="quiet center" data-act="setup" data-step="goal">Use it in the browser anyway</button>`,
  goal: state => `<div class="lead"><h2>What are you training for?</h2><p class="muted">This sets your reps and rest. You can change it later.</p></div>
    ${goalRadios(state)}
    <p class="small muted note">Suggestions are simple math from your last workout, not coaching. Skip a jump if your form breaks or something hurts.</p>
    <button class="primary" data-act="setup" data-step="routine">Continue</button>
    <button class="quiet center" data-act="ask-restore">Restore a backup</button>`,
};
const goalRadios = state => radios('Goal', Object.entries(GOALS).map(([id, g]) => [`data-act="set-goal" data-id="${id}"`, `<b>${g.name}</b><span class="xs muted">${g.note}</span>`, id === state.goal]));

export function routine(state) {
  const ready = state.routine.some(w => w.exercises.length);
  const first = state.setup;
  return `${first ? '<div class="lead"><h2>Add your workouts</h2><p class="muted">Make one for each kind of gym day, like Legs or Upper body.</p></div>' : ''}
    ${state.routine.length ? `<div class="rows">${state.routine.map(w => row(`data-act="edit-workout" data-id="${esc(w.id)}"`, esc(w.name), plural(w.exercises.length, 'exercise'))).join('')}</div>` : first ? '' : empty('No workouts yet.')}
    ${first && ready ? '<button class="quiet center" data-act="add-workout">Add another workout</button><button class="primary" data-act="finish-setup">Start using Rung</button>'
      : '<button class="primary" data-act="add-workout">Add workout</button>'}
    ${first && !state.routine.length ? '<button class="quiet center" data-act="use-starter">Start with a 3-day glute and upper routine</button>' : ''}`;
}

export function editWorkout(state) {
  const w = workoutById(state, state.editing);
  return `<label class="small muted" for="workout-name">Name</label><input id="workout-name" class="name" maxlength="40" autocomplete="off" enterkeyhint="done" value="${esc(w.name)}" placeholder="Like Legs or Upper body">
    ${section('Exercises', w.exercises.length > 1 ? 'Drag to reorder, tap to edit' : w.exercises.length ? 'Tap to edit' : '')}
    ${w.exercises.length ? `<div class="rows">${w.exercises.map((id, i) => { const c = config(state, id); return `<div class="row edit">${w.exercises.length > 1 ? `<button class="grip" data-i="${i}" aria-label="Move ${c.name}. Drag, or use the arrow keys.">${icon('M5 9h14M5 15h14')}</button>` : ''}<button class="open" data-act="ex-settings" data-id="${id}"><b>${c.name}</b><span class="xs muted num">${c.sets} × ${c.lo}–${c.hi}</span></button>
        <button class="tap" data-act="remove-exercise" data-i="${i}" aria-label="Remove ${c.name}">${icon('M6 6l12 12M18 6L6 18')}</button></div>`; }).join('')}</div>` : empty('Pick the exercises you do on this day.')}
    ${w.exercises.length ? '<button class="quiet center more" data-act="pick">Add more exercises</button><button class="primary finish-edit" data-act="leave-workout">Done</button>'
      : '<button class="primary" data-act="pick">Add exercises</button>'}
    <button class="quiet center" data-act="delete-workout" data-confirm="Tap again to delete">Delete workout</button>`;
}

const ADD_OWN = 'Add your own exercise';
export const addOwnLabel = typed => (typed ? `Add “${typed}”` : ADD_OWN);
const DONE = '<button class="primary" data-act="close">Done</button>';
const radios = (label, items) => `<div class="rows" role="radiogroup" aria-label="${label}">${items.map(([attrs, text, on]) => `<button class="row" role="radio" aria-checked="${on}" ${attrs}><span>${text}</span><span>${TICK}</span></button>`).join('')}</div>`;
export const sheets = {
  lift: state => `<h2>Choose a lift</h2>${radios('Lift', trackedLifts(state).map(e => [`data-act="set-lift" data-id="${e.id}"`, `<b>${e.name}</b><span class="xs muted">${plural(e.days, 'day')}</span>`, e.id === shownLift(state)]))}<div class="pinned">${DONE}</div>`,
  pose: state => `<h2>Photo angle</h2>${radios('Photo angle', ['Back', 'Side', 'Front'].map(p => [`data-act="pose" data-pose="${p}"`, p, p === state.pose]))}${DONE}`,
  set: (i, j, s) => `<h2>${s.warmup ? 'Warm-up set' : 'Working set'}</h2><p class="small muted">Warm-ups stay the same each time. Working sets are the ones that go up.</p>
    ${radios('Kind of set', [[`data-act="set-kind" data-i="${i}" data-j="${j}" data-warmup=""`, 'Working set', !s.warmup], [`data-act="set-kind" data-i="${i}" data-j="${j}" data-warmup="1"`, 'Warm-up set', s.warmup]])}
    <button class="quiet" data-act="remove-set" data-i="${i}" data-j="${j}">Remove set</button>${DONE}`,
  exercise: (state, i) => {
    const { exerciseId } = state.draft.entries[i];
    return `<h2>${config(state, exerciseId).name}</h2><div class="rows">${row(`data-act="swap-menu" data-i="${i}"`, 'Swap exercise')}
      ${row(`data-act="ex-settings" data-id="${exerciseId}"`, 'Reps, rest and weight jumps')}</div>${DONE}`;
  },
  swap: (state, i) => {
    const { baseId, exerciseId } = state.draft.entries[i];
    const taken = state.draft.entries.map(e => e.exerciseId).filter(id => id !== exerciseId);
    const { group } = config(state, baseId);
    const options = [...new Set([baseId, exerciseId, ...offered().filter(e => e.group === group).map(e => e.id)])].filter(id => !taken.includes(id));
    return `<h2>Swap exercise</h2><p class="small muted">Machine taken? Pick what you are doing instead. Your routine stays the same.</p>
      ${radios('Exercise', options.map(id => [`data-act="swap" data-i="${i}" data-id="${id}"`, config(state, id).name, id === exerciseId]))}<div class="pinned">${DONE}</div>`;
  },
  goal: state => `<h2>Goal</h2><p class="small muted">Changes reps and rest from your next workout. Lifts you have edited yourself stay as they are.</p>${goalRadios(state)}${DONE}`,
  focus: state => `<h2>Focus by muscle</h2><p class="small muted">Train some muscles differently from your goal. Starts with your next workout. Lifts you have edited yourself keep your numbers.</p>
    <div class="rows">${GROUP_NAMES.map(g => row(`data-act="focus-group" data-group="${g}"`, g, FOCUS[state.focus[g]]?.name || 'Same as goal')).join('')}</div>${DONE}`,
  focusGroup: (state, g) => `<h2>${g}</h2>${g === 'Legs' ? '<p class="small muted">Squats, lunges and deadlifts train glutes too, so they also follow Grow or Get strong on Glutes.</p>' : ''}
    ${radios(`Focus for ${g}`, [['', { name: 'Same as goal', note: GOALS[state.goal].name }], ...Object.entries(FOCUS)].map(([id, f]) => [`data-act="set-focus" data-group="${g}" data-id="${id}"`, `<b>${f.name}</b><span class="xs muted">${f.note}</span>`, id === (state.focus[g] || '')]))}
    <button class="quiet center" data-act="focus">Back to all muscles</button>`,
  pick: (state, w) => `<div class="picker"><h2>Add exercises</h2><input id="search" class="name" type="search" placeholder="Search" aria-label="Search exercises" autocomplete="off">
    <button class="row own" id="add-own" data-act="new-exercise"><span>${ADD_OWN}</span><span>${CHEVRON}</span></button>
    ${GROUP_NAMES.map(g => `<section data-group="${g.toLowerCase()}"><div class="section"><h2>${g}</h2></div><div class="rows">${offered().filter(e => e.group === g).map(e =>
      `<button class="row" role="checkbox" aria-checked="${w.exercises.includes(e.id)}" data-act="toggle-exercise" data-id="${esc(e.id)}"><span><span class="label">${e.name}</span>${e.own ? '<span class="xs muted"> Yours</span>' : ''}</span><span>${TICK}</span></button>`).join('')}</div></section>`).join('')}
    <div class="pinned">${DONE}</div></div>`,
  newExercise: name => `<h2>Add your own exercise</h2><label class="small muted" for="own-name">Name</label><input id="own-name" class="name" maxlength="40" autocomplete="off" enterkeyhint="done" value="${esc(name)}" placeholder="Like Belt Squat">
    <label class="row"><span>Muscle group</span><select id="own-group"><option value="">Choose</option>${GROUP_NAMES.map(g => `<option>${g}</option>`).join('')}</select></label>
    <p class="small muted">Sets the starting reps, rest and weight jumps. You can change them later.</p>
    ${radios('Kind of exercise', Object.entries(KINDS).map(([id, k]) => [`data-act="own-kind" data-id="${id}"`, `<b>${k.name}</b><span class="xs muted">${k.note}</span>`, id === 'small'], ))}
    <button class="primary" data-act="save-exercise">Add exercise</button><button class="quiet center" data-act="pick">Back to the list</button>`,
  settings: (state, id) => {
    const c = config(state, id);
    const field = (k, label) => `<label class="row"><span>${label}</span><input type="number" inputmode="decimal" min="0" step="any" data-cfg="${id}" data-k="${k}" value="${c[k]}"></label>`;
    return `<h2>${c.name}</h2><p class="small muted">Changes apply the next time you start this lift.</p><div class="rows">
      ${field('sets', 'Sets, including warm-up')}${field('lo', 'Lowest reps')}${field('hi', 'Highest reps')}${field('step', 'Weight jump, lb')}${field('rest', 'Rest, seconds')}</div>
      ${c.own && !c.gone ? `<label class="small muted" for="rename">Name</label><input id="rename" class="name" maxlength="40" autocomplete="off" enterkeyhint="done" data-id="${esc(id)}" value="${c.name}">
      <button class="quiet center" data-act="delete-exercise" data-id="${esc(id)}" data-confirm="Tap again to delete">Delete exercise</button>` : ''}${DONE}`;
  },
  textSize: current => `<h2>Text size</h2>${radios('Text size', Object.entries(TEXT_SIZES).map(([id, [label]]) => [`data-act="set-text-size" data-id="${id}"`, label, id === current]))}${DONE}`,
  finish: n => `<h2>Finish now?</h2><p class="small muted">${n === 1 ? '1 set is not ticked and will' : `${n} sets are not ticked and will`} not be saved.</p>
    <button class="primary" data-act="save">Finish workout</button><button class="quiet center" data-act="close">Keep going</button>`,
  photo: pose => `<h2>Add ${pose.toLowerCase()} photo</h2><div class="rows"><label class="row"><span>Date taken</span><input id="taken" type="date" value="${today()}" max="${today()}"></label>
    <label class="row"><span>Hips, inches (optional)</span><input id="hips" type="number" inputmode="decimal" step="0.25" min="0" placeholder="Add"></label></div>
    <label class="primary file press">Choose photo<input id="file" type="file" accept="image/*"></label>`,
  restore: () => `<h2>Restore a backup</h2><p class="small muted">This replaces every workout and photo on this phone with what is in the file.</p>
    <label class="primary file press">Choose backup file<input id="restore" type="file" accept="application/json,.json"></label>`,
};
