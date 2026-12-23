import { planExercise, progressOf } from './logic.js';
import { drawChart } from './chart.js';
import * as db from './db.js';
import * as ui from './screens.js';
import { GOALS, GROUP_NAMES, STARTER, setCustom, offered } from './catalog.js';
import { openSheet, closeSheet } from './sheet.js';
import { startDrag } from './reorder.js';
import { isApp, tapFeedback, shareFile } from './native.js';

const $ = selector => document.querySelector(selector);
const view = $('#view');
const state = { custom: [], routine: [], goal: null, setup: null, page: null, editing: null, tab: 'train', view: 'overview', lift: null, inWorkout: false, asking: null, sessions: [], photos: [], overrides: {}, focus: {}, draft: null, pose: 'Back', compare: [], popped: null, fresh: false, done: null, textSize: 'default' };
try { if (ui.TEXT_SIZES[localStorage.getItem('text-size')]) state.textSize = localStorage.getItem('text-size'); } catch { /* storage blocked: default size */ }

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const number = v => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
const saveDraft = () => db.setKV('draft', state.draft);
const saveRoutine = () => db.setKV('routine', state.routine);
function useCustom(list) { state.custom = list; setCustom(list.map(c => ({ ...c, name: ui.esc(c.name) }))); }
const saveCustom = list => { useCustom(list); return db.setKV('custom', list); };
const plain = text => text.trim().replace(/\s+/g, ' ');
const nameTaken = (name, except) => offered().some(e => e.id !== except && e.name.toLowerCase() === ui.esc(name).toLowerCase());
const editing = () => ui.workoutById(state, state.editing);

let toastTimer;
let undo = null;
function toast(message, { error = false, onUndo = null } = {}) {
  const el = $('#toast');
  ($('#sheet').open ? $('#sheet') : document.body).append(el); // an open sheet covers everything outside it
  undo = onUndo;
  el.textContent = message;
  if (onUndo) el.insertAdjacentHTML('beforeend', '<button data-act="undo">Undo</button>');
  el.classList.toggle('error', error);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 4000);
}
$('#sheet').addEventListener('close', () => document.body.append($('#toast')));
function hideToast() { undo = null; $('#toast').classList.remove('show'); }
const fail = message => { toast(message, { error: true }); };

function render() {
  const focused = state.setup || state.page || state.editing;
  const lifting = !focused && state.tab === 'train' && state.inWorkout && state.draft;
  document.body.classList.toggle('focused', Boolean(focused));
  document.body.classList.toggle('workout', Boolean(lifting));
  $('#header').innerHTML = ui.header(state, lifting);
  view.innerHTML = state.editing ? ui.editWorkout(state)
    : state.page === 'routine' || state.setup === 'routine' ? ui.routine(state)
    : state.setup ? ui.setup[state.setup](state)
    : state.page === 'finished' ? ui.finished(state)
    : lifting ? ui.workout(state) : { train: ui.home, history: ui.history, progress: ui.progressTab, settings: ui.settings }[state.tab](state);
  $('#dock').innerHTML = lifting ? ui.dock(state) : '';
  document.querySelectorAll('nav button').forEach((b, i) => {
    const on = b.dataset.tab === state.tab;
    b.classList.toggle('on', on);
    b.toggleAttribute('aria-current', on);
    if (on) b.parentElement.style.setProperty('--tab', i);
  });
  // Toasts sit just above whatever is docked at the bottom.
  if (lifting) document.body.style.setProperty('--clear', `${$('#dock').offsetHeight + 12}px`);
  else document.body.style.removeProperty('--clear');
  state.popped = null;
  state.fresh = false;
  showChart();
  tick();
}

function showChart() {
  if (!$('#reading')) return;
  const cfg = ui.config(state, ui.shownLift(state));
  const { points, inReps } = progressOf(state.sessions, cfg);
  const onPick = p => { $('#reading').textContent = p.value; $('#reading-set').textContent = ui.readingSet(p); };
  if (!$('#chart')) return onPick(points[0]);
  drawChart($('#chart'), points, { label: `${cfg.name}, ${inReps ? 'best reps' : 'estimated strength'} over ${points.length} days. The table below has every value.`, format: ui.short, onPick });
}
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; showChart(); } });

// Times come from saved timestamps, so they stay right after the phone sleeps.
function tick() {
  if (!state.draft) return;
  const elapsed = $('#elapsed');
  if (elapsed && state.draft.startedAt) elapsed.textContent = `${Math.floor((Date.now() - state.draft.startedAt) / 60000)} min, `;
  const rest = $('#rest');
  if (rest) {
    const ms = state.draft.restEnd - Date.now();
    rest.textContent = ui.clock(ms);
    $('#rest-label').textContent = ms > 0 ? 'rest' : 'Start your next set';
  }
}
setInterval(tick, 500);
document.addEventListener('visibilitychange', tick);

function buildEntry(baseId, exerciseId = baseId) {
  const sets = planExercise(ui.config(state, exerciseId), state.sessions, ui.today()).map(p => ({ ...p, left: null, done: false }));
  return { baseId, exerciseId, sets };
}
const showOpen = () => $('#open')?.scrollIntoView({ block: 'start', behavior: 'smooth' });

// Once an exercise is finished, open the next unfinished one.
function advance() {
  const { entries, open } = state.draft;
  if (!entries[open]?.sets.every(s => s.done)) return false;
  const order = [...entries.keys()].map(k => (open + 1 + k) % entries.length);
  const next = order.find(k => entries[k].sets.some(s => !s.done));
  if (next === undefined) return false;
  state.draft.open = next;
  return true;
}

async function saveWorkout() {
  const entries = state.draft.entries.map(e => ({
    exerciseId: e.exerciseId,
    // Only ticked sets are saved, so untouched suggestions never count as lifted.
    sets: e.sets.map((s, n) => ({ ...s, n })).filter(s => s.done)
      .map(s => ({ n: s.n, weight: number(s.weight), reps: number(s.reps), left: number(s.left), warmup: s.warmup })),
  })).filter(e => e.sets.length);
  const session = { id: uid(), type: 'gym', workoutId: state.draft.workoutId, name: ui.workoutById(state, state.draft.workoutId)?.name || state.draft.name, date: state.draft.date, savedAt: Date.now(), entries };
  await db.put('sessions', session);
  state.sessions.push(session);
  const minutes = Math.round((Date.now() - state.draft.startedAt) / 60000);
  state.done = { name: session.name, sets: entries.reduce((n, e) => n + e.sets.length, 0), minutes: minutes < 300 ? minutes : 0, bests: ui.bests(state).get(session.id) || [] };
  Object.assign(state, { page: 'finished', fresh: true });
  await endWorkout();
  tapFeedback('success');
}
async function endWorkout() {
  Object.assign(state, { draft: null, inWorkout: false, asking: null });
  await saveDraft();
  closeSheet();
  render();
  window.scrollTo(0, 0);
}

async function exportBackup() {
  const data = { app: 'lift-log', // the first name; kept so older backups still open
    kv: { custom: state.custom, routine: state.routine, goal: state.goal, overrides: state.overrides, focus: state.focus, draft: state.draft }, sessions: state.sessions, photos: state.photos };
  const name = `rung-backup-${ui.today()}.json`;
  if (isApp) return shareFile(name, JSON.stringify(data)).catch(() => fail('The backup could not be saved'));
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function shrink(file) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: img.width * scale, height: img.height * scale });
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(img.src);
  return canvas.toDataURL('image/jpeg', 0.85);
}

// Each action gets the button's data. Returning true means: save the workout and redraw.
const actions = {
  close: () => closeSheet(),
  async start({ id }) {
    const workout = ui.workoutById(state, id);
    closeSheet();
    state.draft = { workoutId: id, name: workout.name, date: ui.today(), startedAt: Date.now(), restEnd: null, open: 0, entries: workout.exercises.map(e => buildEntry(e)) };
    state.inWorkout = true;
    window.scrollTo(0, 0);
    return true;
  },
  resume() { state.inWorkout = true; return true; },
  minimise() { state.inWorkout = false; state.asking = null; window.scrollTo(0, 0); return true; },
  async home() {
    const marked = state.sessions.find(ui.isHomeToday);
    if (marked) {
      await db.remove('sessions', marked.id);
      state.sessions = state.sessions.filter(s => s !== marked);
    } else {
      const session = { id: uid(), type: 'home', date: ui.today(), savedAt: Date.now() };
      await db.put('sessions', session);
      state.sessions.push(session);
      state.fresh = true;
    }
    tapFeedback();
    closeSheet();
    toast(marked ? 'Home workout removed' : 'Home workout marked');
    render();
  },
  async open({ i }) { state.draft.open = Number(i); state.asking = null; await saveDraft(); render(); showOpen(); },
  // Changes the number in place, so quick taps never wait for a redraw.
  'step-reps'({ i, j, n }) {
    const s = state.draft.entries[i].sets[j];
    s.reps = Math.min(Math.max((number(s.reps) ?? 0) + Number(n), 0), 99);
    view.querySelector(`input[data-i="${i}"][data-j="${j}"][data-f="reps"]`).value = s.reps;
    tapFeedback();
    saveDraft();
  },
  async done({ i, j }) {
    const entry = state.draft.entries[i];
    const s = entry.sets[j];
    if (s.done) { s.done = false; s.left = null; state.asking = null; return true; }
    if (number(s.weight) === null && j > 0) s.weight = entry.sets[j - 1].weight; // the greyed-in hint
    if (number(s.weight) === null || number(s.reps) === null) {
      fail(number(s.weight) === null ? 'Enter the weight first' : 'Enter the reps first');
      return view.querySelector(`input[data-i="${i}"][data-j="${j}"][data-f="${number(s.weight) === null ? 'weight' : 'reps'}"]`)?.focus();
    }
    s.done = true;
    tapFeedback();
    state.popped = `${i}-${j}`;
    const { done, total } = ui.progress(state.draft);
    state.draft.restEnd = done < total ? Date.now() + ui.config(state, entry.exerciseId).rest * 1000 : null;
    state.asking = s.warmup ? null : { i: Number(i), j: Number(j) };
    const moved = s.warmup && advance();
    await saveDraft();
    render();
    if (moved) showOpen();
  },
  ask({ i, j }) { state.asking = { i: Number(i), j: Number(j) }; return true; },
  async effort({ n }) {
    const { i, j } = state.asking;
    state.draft.entries[i].sets[j].left = Number(n);
    tapFeedback();
    state.asking = null;
    const moved = i === state.draft.open && advance();
    await saveDraft();
    render();
    if (moved) showOpen();
  },
  rest({ n }) { state.draft.restEnd = Number(n) ? Math.max(Date.now(), state.draft.restEnd) + Number(n) * 1000 : null; return true; },
  'set-menu': ({ i, j }) => openSheet(ui.sheets.set(i, j, state.draft.entries[i].sets[j])),
  'set-kind'({ i, j, warmup }) {
    const s = state.draft.entries[i].sets[j];
    s.warmup = Boolean(warmup);
    openSheet(ui.sheets.set(i, j, s));
    return true;
  },
  'remove-set'({ i, j }) {
    const { sets } = state.draft.entries[i];
    if (sets.length === 1) return fail('Keep at least one set');
    const [removed] = sets.splice(j, 1);
    state.asking = null;
    closeSheet();
    toast('Set removed', { onUndo: async () => { if (!state.draft) return; sets.splice(j, 0, removed); await saveDraft(); render(); } });
    return true;
  },
  'add-set'({ i }) { const { sets } = state.draft.entries[i]; sets.push({ ...sets.at(-1), warmup: false, done: false, left: null, last: null, kind: 'extra' }); return true; },
  'ex-menu': ({ i }) => openSheet(ui.sheets.exercise(state, i)),
  'swap-menu': ({ i }) => openSheet(ui.sheets.swap(state, i)),
  'ex-settings': ({ id }) => openSheet(ui.sheets.settings(state, id)),
  swap({ i, id }) {
    const entry = state.draft.entries[i];
    if (id === entry.exerciseId) return closeSheet();
    if (entry.sets.some(s => s.done)) return fail('Untick the finished sets first');
    state.draft.entries[i] = buildEntry(entry.baseId, id);
    closeSheet();
    return true;
  },
  async setup({ step }) {
    if (step === 'routine' && !state.goal) return fail('Pick a goal first');
    state.setup = step;
    render();
    window.scrollTo(0, 0);
  },
  goal: () => openSheet(ui.sheets.goal(state)),
  async 'set-goal'({ id }) {
    state.goal = id;
    tapFeedback();
    hideToast();
    await db.setKV('goal', id);
    if (!state.setup) openSheet(ui.sheets.goal(state));
    render();
  },
  focus: () => openSheet(ui.sheets.focus(state)),
  'focus-group': ({ group }) => openSheet(ui.sheets.focusGroup(state, group)),
  async 'set-focus'({ group, id }) {
    const { [group]: _, ...rest } = state.focus;
    state.focus = id ? { ...rest, [group]: id } : rest;
    tapFeedback();
    await db.setKV('focus', state.focus);
    openSheet(ui.sheets.focus(state));
    render();
  },
  async 'use-starter'() { useStarter(); await saveSetup(); render(); },
  'finish-setup'() { state.setup = null; state.tab = 'train'; render(); window.scrollTo(0, 0); },
  others: () => openSheet(ui.sheets.others(state)),
  garden: () => openSheet(ui.sheets.garden(state)),
  'leave-finished'() { Object.assign(state, { page: null, done: null, tab: 'train' }); render(); window.scrollTo(0, 0); },
  'show-lift'({ id }) { Object.assign(state, { lift: id, view: 'lifts' }); render(); window.scrollTo(0, 0); },
  'edit-routine'() { closeSheet(); state.page = 'routine'; render(); window.scrollTo(0, 0); },
  'leave-routine'() { state.page = null; render(); window.scrollTo(0, 0); },
  'add-workout'() {
    const workout = { id: uid(), name: '', exercises: [] };
    state.routine.push(workout);
    state.editing = workout.id;
    render();
    window.scrollTo(0, 0);
  },
  'edit-workout'({ id }) { state.editing = id; render(); window.scrollTo(0, 0); },
  async 'leave-workout'() {
    const workout = editing();
    // Backing out of an untouched new workout leaves nothing behind.
    if (!workout.name.trim() && !workout.exercises.length) state.routine = state.routine.filter(w => w !== workout);
    else workout.name = workout.name.trim() || `Workout ${state.routine.indexOf(workout) + 1}`;
    state.editing = null;
    await saveRoutine();
    render();
    window.scrollTo(0, 0);
  },
  async 'delete-workout'() {
    state.routine = state.routine.filter(w => w.id !== state.editing);
    state.editing = null;
    await saveRoutine();
    render();
  },
  pick: () => openSheet(ui.sheets.pick(state, editing())),
  async 'toggle-exercise'({ id }, button) {
    const workout = editing();
    const on = !workout.exercises.includes(id);
    workout.exercises = on ? [...workout.exercises, id] : workout.exercises.filter(x => x !== id);
    button.setAttribute('aria-checked', on); // in place, so the list keeps its scroll position
    await saveRoutine();
    render();
  },
  'new-exercise': () => openSheet(ui.sheets.newExercise(plain($('#search')?.value || ''))),
  'own-kind'(_, button) { button.parentElement.querySelectorAll('[role=radio]').forEach(b => b.setAttribute('aria-checked', b === button)); tapFeedback(); },
  async 'save-exercise'() {
    const name = plain($('#own-name').value), group = $('#own-group').value;
    if (!name) { fail('Give it a name first'); return $('#own-name').focus(); }
    if (nameTaken(name)) return fail('That one is already on the list');
    if (!GROUP_NAMES.includes(group)) return fail('Choose a muscle group');
    const exercise = { id: `own-${uid()}`, name, group, kind: $('#sheet [role=radio][aria-checked=true]').dataset.id };
    await saveCustom([...state.custom, exercise]);
    editing().exercises.push(exercise.id);
    await saveRoutine();
    tapFeedback();
    render();
    openSheet(ui.sheets.pick(state, editing()));
    toast(`${name} added`);
  },
  async 'delete-exercise'({ id }) {
    await saveCustom(state.custom.map(c => (c.id === id ? { ...c, gone: true } : c)));
    state.routine.forEach(w => { w.exercises = w.exercises.filter(x => x !== id); });
    await saveRoutine();
    closeSheet();
    render();
    toast('Exercise deleted. Past workouts are kept.');
  },
  async 'remove-exercise'({ i }) {
    const { exercises } = editing();
    const [removed] = exercises.splice(i, 1);
    await saveRoutine();
    render();
    toast('Exercise removed', { onUndo: async () => { exercises.splice(i, 0, removed); await saveRoutine(); render(); } });
  },
  finish() {
    const { done, total } = ui.progress(state.draft);
    if (!done) return fail('Tick at least one set first');
    if (done === total) return saveWorkout();
    openSheet(ui.sheets.finish(total - done));
  },
  save: saveWorkout,
  discard: endWorkout,
  async undo() { const run = undo; hideToast(); await run?.(); },
  async delete({ store, id }) { await db.remove(store, id); state[store] = state[store].filter(x => x.id !== id); state.compare = []; render(); },
  view({ id }) { state.view = id; render(); },
  'pick-lift': () => openSheet(ui.sheets.lift(state)),
  'set-lift'({ id }) { state.lift = id; closeSheet(); render(); },
  'pick-pose': () => openSheet(ui.sheets.pose(state)),
  pose({ pose }) { state.pose = pose; state.compare = []; closeSheet(); render(); },
  'add-photo': () => openSheet(ui.sheets.photo(state.pose)),
  export: exportBackup,
  'ask-restore': () => openSheet(ui.sheets.restore()),
  'text-size': () => openSheet(ui.sheets.textSize(state.textSize)),
  'set-text-size'({ id }) {
    state.textSize = id;
    document.documentElement.style.fontSize = ui.TEXT_SIZES[id][1];
    try { localStorage.setItem('text-size', id); } catch { /* applies for this visit only */ }
    openSheet(ui.sheets.textSize(id));
    render();
  },
};

// Destructive buttons ask for a second tap within 3 seconds.
function needsSecondTap(button) {
  if (!button.dataset.confirm || button.classList.contains('armed')) return false;
  const label = button.textContent;
  button.textContent = button.dataset.confirm;
  button.classList.add('armed');
  setTimeout(() => { button.textContent = label; button.classList.remove('armed'); }, 3000);
  return true;
}

// An accidental double tap counts once, even if the first tap changed what is under the finger.
const REPEATS = ['step-reps', 'rest']; // buttons meant to be tapped quickly
let lastTap = { at: -1000 };
function isDoubleTap(e, button) {
  const { timeStamp: at, clientX: x, clientY: y } = e;
  const close = e.detail > 0 && at - lastTap.at < 350 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30;
  if (!close) lastTap = { at, x, y };
  return close && !REPEATS.includes(button.dataset.act);
}

document.addEventListener('click', async e => {
  const button = e.target.closest('[data-act], [data-tab]');
  if (!button || isDoubleTap(e, button) || needsSecondTap(button)) return;
  if (button.dataset.tab) { tapFeedback(); hideToast(); state.tab = button.dataset.tab; render(); return window.scrollTo(0, 0); }
  if (await actions[button.dataset.act](button.dataset, button) === true) { await saveDraft(); render(); }
});

async function moveExercise(from, to) {
  const { exercises } = editing();
  if (from === to || to < 0 || to >= exercises.length) return false;
  exercises.splice(to, 0, ...exercises.splice(from, 1));
  render();
  await saveRoutine();
  return true;
}
view.addEventListener('pointerdown', e => {
  if (!e.target.closest('.grip') || !e.isPrimary || e.button) return;
  e.preventDefault();
  tapFeedback();
  startDrag(e, { rows: [...view.querySelectorAll('.row.edit')], onSwap: tapFeedback, onDrop: moveExercise });
});
view.addEventListener('keydown', async e => {
  const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (!step || !e.target.matches('.grip')) return;
  e.preventDefault();
  const from = Number(e.target.dataset.i);
  if (await moveExercise(from, from + step)) view.querySelector(`.grip[data-i="${from + step}"]`).focus();
});

// Tapping a number selects it, so typing replaces it.
view.addEventListener('focusin', e => { if (e.target.dataset.f) e.target.select(); });
document.addEventListener('input', e => {
  if (e.target.id === 'workout-name') { editing().name = e.target.value; saveRoutine(); }
  if (e.target.id === 'search') {
    const typed = plain(e.target.value);
    const words = typed.toLowerCase().split(' ').filter(Boolean);
    document.querySelectorAll('.picker section').forEach(group => {
      let shown = 0;
      group.querySelectorAll('.row').forEach(row => {
        const text = `${row.textContent} ${group.dataset.group}`.toLowerCase();
        row.hidden = !words.every(w => text.includes(w));
        shown += !row.hidden;
      });
      group.hidden = !shown;
    });
    $('#add-own').hidden = nameTaken(typed);
    $('#add-own span').textContent = ui.addOwnLabel(typed);
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList?.contains('name')) e.target.blur(); });
// Typing saves without redrawing, so the keyboard stays open.
view.addEventListener('input', e => {
  const { i, j, f } = e.target.dataset;
  if (!f) return;
  state.draft.entries[i].sets[j][f] = e.target.value;
  const next = f === 'weight' && view.querySelector(`input[data-i="${i}"][data-j="${Number(j) + 1}"][data-f="weight"]`);
  if (next) next.placeholder = e.target.value || 'Enter';
  saveDraft();
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'rename') {
    const { id } = t.dataset, name = plain(t.value);
    if (!name || nameTaken(name, id)) { t.value = state.custom.find(c => c.id === id).name; return fail(name ? 'That name is already on the list' : 'It needs a name'); }
    await saveCustom(state.custom.map(c => (c.id === id ? { ...c, name } : c)));
    $('#sheet h2').textContent = name;
    render();
  } else if (t.dataset.cfg) {
    const { cfg: id, k } = t.dataset;
    const next = { ...ui.config(state, id), [k]: number(t.value) };
    const valid = Number.isInteger(next.sets) && next.sets >= 1 && next.sets <= 12 && next.lo >= 1 && next.hi >= next.lo && next.step > 0 && next.rest > 0;
    if (!valid) { t.value = ui.config(state, id)[k]; return fail('That value will not work'); }
    state.overrides[id] = { ...state.overrides[id], [k]: next[k] };
    await db.setKV('overrides', state.overrides);
    render();
  } else if (t.dataset.compare !== undefined) {
    state.compare[t.dataset.compare] = t.value;
    render();
  } else if (t.id === 'file' && t.files[0]) {
    const date = $('#taken').value;
    if (!date || date > ui.today()) { t.value = ''; return fail('Pick the date the photo was taken'); }
    try {
      const photo = { id: uid(), date, pose: state.pose, hips: number($('#hips').value), data: await shrink(t.files[0]) };
      await db.put('photos', photo);
      state.photos.push(photo);
      state.compare = [];
      closeSheet();
      render();
      toast('Photo added');
    } catch { fail('That photo could not be opened'); }
  } else if (t.id === 'restore' && t.files[0]) {
    try {
      const data = JSON.parse(await t.files[0].text());
      if (data.app !== 'lift-log') throw new Error('wrong file');
      await db.replaceAll(data);
      await load();
      closeSheet();
      toast('Backup restored');
    } catch { fail('That is not a Rung backup'); }
  }
});

function useStarter() {
  state.routine = structuredClone(STARTER.routine);
  for (const [id, own] of Object.entries(STARTER.overrides)) state.overrides[id] = { ...own, ...state.overrides[id] };
  state.goal ||= 'muscle';
}
const saveSetup = () => Promise.all([saveRoutine(), db.setKV('goal', state.goal), db.setKV('overrides', state.overrides)]);

// iPhones keep a Home Screen app's data apart from Safari's.
function onlyInBrowser() {
  const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return iOS && !isApp && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
}

async function load() {
  [state.sessions, state.photos, state.overrides, state.draft] = await Promise.all([
    db.getAll('sessions'), db.getAll('photos'), db.getKV('overrides'), db.getKV('draft')]);
  const [routine, goal, custom, focus] = await Promise.all(['routine', 'goal', 'custom', 'focus'].map(db.getKV));
  Object.assign(state, { routine, goal, focus: focus || {} });
  useCustom(custom || []);
  state.overrides ||= {};
  state.draft ||= null;
  if (state.draft) state.draft.open ??= 0;
  // Data from before routines were editable belongs to the original routine.
  const olderData = !state.routine && (state.sessions.length || state.photos.length || state.draft || Object.keys(state.overrides).length);
  if (olderData) { useStarter(); await saveSetup(); }
  state.routine ||= [];
  state.goal = GOALS[state.goal] ? state.goal : null;
  const ready = state.sessions.length || (state.goal && state.routine.some(w => w.exercises.length));
  if (ready) state.goal ||= 'muscle';
  Object.assign(state, { setup: ready ? null : onlyInBrowser() ? 'install' : 'goal', page: null, editing: null, compare: [], asking: null, inWorkout: Boolean(state.draft) });
  render();
}

navigator.storage?.persist?.();
if (!isApp && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
load();
