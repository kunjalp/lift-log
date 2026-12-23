// Markup only. Everything here returns a string and changes nothing.
import { WORKOUTS, ALL_EXERCISES, SWAPS, planExercise, nextWorkout, goalLine } from './logic.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const localDay = date => date.toLocaleDateString('en-CA');
export const today = () => localDay(new Date());
export const nice = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
export const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const workoutById = id => WORKOUTS.find(w => w.id === id);
export const config = (state, id) => ({ ...ALL_EXERCISES.find(e => e.id === id), ...state.overrides[id] });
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

export const TITLES = { train: 'Lift Log', history: 'History', photos: 'Photos', settings: 'Settings' };
export function header(state, lifting) {
  if (!lifting) return `<div><h1>${TITLES[state.tab]}</h1></div>`;
  const p = progress(state.draft);
  return `<div><button class="back" data-act="minimise" aria-label="Back to home">${icon('M15 6l-6 6 6 6')}</button>
    <div class="grow"><h1>${workoutById(state.draft.workoutId).name}</h1><p class="xs muted num"><span id="elapsed"></span>${p.done} of ${p.total} sets</p></div>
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
  const weights = planExercise(cfg, state.sessions, today()).map(p => p.weight).filter(w => w !== '');
  return weights.length ? `${plural(cfg.sets, 'set')}, up to ${Math.max(...weights)} lb` : plural(cfg.sets, 'set');
}

function lastDone(state, id) {
  const dates = state.sessions.filter(s => s.workoutId === id).map(s => s.date).sort();
  return dates.length ? `Last done ${nice(dates.at(-1))}` : 'Not done yet';
}

export function home(state) {
  const open = state.draft;
  const main = open ? workoutById(open.workoutId) : nextWorkout(state.sessions);
  const p = open && progress(open);
  const names = open ? open.entries.map(e => e.exerciseId) : main.exercises.map(e => e.id);
  return `${week(state)}
    <section class="next"><p class="small muted">${open ? `In progress, ${p.done} of ${p.total} sets done` : 'Up next'}</p><h2>${main.name}</h2>
      <div class="rows">${names.map(id => `<div class="row"><span>${config(state, id).name}</span><span class="num">${target(state, id)}</span></div>`).join('')}</div>
      <button class="primary" ${open ? 'data-act="resume"' : `data-act="start" data-id="${main.id}"`}>${open ? 'Continue workout' : 'Start workout'}</button></section>
    ${open ? '' : `${section('Do a different one')}<div class="rows">
      ${WORKOUTS.filter(w => w !== main).map(w => row(`data-act="start" data-id="${w.id}"`, w.name, lastDone(state, w.id))).join('')}
      ${row('data-act="home"', 'Home workout', 'Mark today as done')}</div>`}`;
}

function setRow(state, entry, i, s, j) {
  const previous = s.last ? `${esc(s.last.weight)} × ${esc(s.last.reps)}` : '–';
  const effort = s.warmup ? 'Warm-up' : s.left === null || s.left === undefined || s.left === '' ? 'Reps left?' : `${s.left >= 4 ? '4+' : esc(s.left)} left`;
  const middle = s.done
    ? `<button class="prev" ${s.warmup ? 'disabled' : `data-act="ask" data-i="${i}" data-j="${j}"`}>${effort}</button>`
    : `<button class="prev" ${s.last ? `data-act="copy" data-i="${i}" data-j="${j}" aria-label="Use last time: ${previous}"` : 'disabled'}>${previous}</button>`;
  const number = entry.sets.slice(0, j + 1).filter(x => !x.warmup).length;
  const hint = j ? esc(entry.sets[j - 1].weight) : '';
  return `<div class="cols ${s.done ? 'done' : ''}">
    <button class="no ${s.warmup ? 'w' : ''}" data-act="set-menu" data-i="${i}" data-j="${j}" aria-label="Options for ${s.warmup ? 'warm-up set' : `set ${number}`}">${s.warmup ? 'W' : number}</button>
    ${middle}
    <input class="${s.kind === 'up' ? 'up' : ''}" type="number" inputmode="decimal" min="0" step="any" data-i="${i}" data-j="${j}" data-f="weight" value="${esc(s.weight)}" placeholder="${hint}" aria-label="Weight in pounds">
    <input type="number" inputmode="numeric" min="0" step="1" data-i="${i}" data-j="${j}" data-f="reps" value="${esc(s.reps)}" aria-label="Reps">
    <button class="check ${state.popped === `${i}-${j}` ? 'pop' : ''}" data-act="done" data-i="${i}" data-j="${j}" aria-label="${s.done ? 'Undo set' : 'Finish set'}" aria-pressed="${s.done}">${TICK}</button></div>`;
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
        <div class="cols heads"><span>Set</span><span>Last time</span><span>lb</span><span>Reps</span><span></span></div>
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
    return `<details><summary class="row"><span><b>${s.type === 'home' ? 'Home workout' : esc(workoutById(s.workoutId)?.name)}</b><span class="xs muted">${nice(s.date)}</span></span><span>${count ? plural(count, 'set') : ''}${CHEVRON}</span></summary>
      ${entries.map(e => `<div class="entry"><p>${esc(config(state, e.exerciseId).name)}</p><p class="muted num">${e.sets.map(x => `${esc(x.weight)} × ${esc(x.reps)}${x.warmup ? ' warm-up' : ''}`).join(', ')}</p></div>`).join('')}
      <button class="quiet" data-act="delete" data-store="sessions" data-id="${esc(s.id)}" data-confirm="Tap again to delete">Delete workout</button></details>`;
  }).join('')}</div>`;
}

export function photos(state) {
  const list = state.photos.filter(p => p.pose === state.pose).sort((a, b) => a.date.localeCompare(b.date));
  const pick = side => list.find(p => p.id === state.compare[side]) || (side ? list.at(-1) : list[0]);
  return `<div class="photos"><div class="tabs">${['Back', 'Side', 'Front'].map(p => `<button data-act="pose" data-pose="${p}" class="${p === state.pose ? 'on' : ''}" aria-pressed="${p === state.pose}">${p}</button>`).join('')}</div>
    ${list.length ? `<div class="pair">${[0, 1].map(side => { const p = pick(side); return `<div>
        <select data-compare="${side}" aria-label="${side ? 'After' : 'Before'} photo">${list.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${nice(x.date)}</option>`).join('')}</select>
        <img src="${esc(p.data)}" alt="${esc(p.pose)} photo from ${nice(p.date)}"><p class="xs muted num">${p.hips ? `Hips ${esc(p.hips)} in` : ''}</p>
        <button class="quiet" data-act="delete" data-store="photos" data-id="${esc(p.id)}" data-confirm="Tap again to delete">Delete photo</button></div>`; }).join('')}</div>`
      : empty(`No ${state.pose.toLowerCase()} photos yet. Use the same spot, light and distance each time so the change you see is real. Photos stay on this phone.`)}
    <button class="primary" data-act="add-photo">Add ${state.pose.toLowerCase()} photo</button></div>`;
}

export const TEXT_SIZES = { small: ['Small', '87.5%'], default: ['Default', ''], large: ['Large', '106%'], xlarge: ['Extra large', '120%'] };

export function settings(state) {
  const lift = e => { const c = config(state, e.id); return row(`data-act="ex-settings" data-id="${e.id}"`, c.name, `<span class="num">${c.sets} × ${c.lo}–${c.hi}</span>`); };
  return `<div class="rows">${row('data-act="text-size"', 'Text size', TEXT_SIZES[state.textSize][0])}
      ${row('data-act="export"', 'Save a backup', 'Includes photos')}
      ${row('data-act="ask-restore"', 'Restore a backup')}</div>
    ${WORKOUTS.map(w => `${section(w.name, 'Sets × reps')}<div class="rows">${w.exercises.map(lift).join('')}</div>`).join('')}
    ${section('Swaps', 'Sets × reps')}<div class="rows">${SWAPS.map(lift).join('')}</div>`;
}

const DONE = '<button class="primary" data-act="close">Done</button>';
const radios = (label, items) => `<div class="rows" role="radiogroup" aria-label="${label}">${items.map(([attrs, text, on]) => `<button class="row" role="radio" aria-checked="${on}" ${attrs}><span>${text}</span><span>${on ? TICK : ''}</span></button>`).join('')}</div>`;
export const sheets = {
  set: (i, j, s) => `<h2>${s.warmup ? 'Warm-up set' : 'Working set'}</h2><p class="small muted">Warm-ups stay the same each time. Working sets are the ones that go up.</p>
    ${radios('Kind of set', [[`data-act="set-kind" data-i="${i}" data-j="${j}" data-warmup=""`, 'Working set', !s.warmup], [`data-act="set-kind" data-i="${i}" data-j="${j}" data-warmup="1"`, 'Warm-up set', s.warmup]])}
    <button class="quiet" data-act="remove-set" data-i="${i}" data-j="${j}">Remove set</button>${DONE}`,
  exercise: (state, i) => {
    const entry = state.draft.entries[i];
    const options = [entry.baseId, ...(config(state, entry.baseId).swaps || [])];
    return `<h2>${options.length > 1 ? 'Swap exercise' : config(state, entry.exerciseId).name}</h2>${options.length > 1 ? `<p class="small muted">Machine taken? Pick what you are doing instead.</p>
      ${radios('Exercise', options.map(id => [`data-act="swap" data-i="${i}" data-id="${id}"`, config(state, id).name, id === entry.exerciseId]))}` : ''}
      <div class="rows" ${options.length > 1 ? 'style="margin:0;border-top:1px solid var(--line)"' : ''}><button class="row" data-act="ex-settings" data-id="${entry.exerciseId}"><span>Reps, rest and weight jumps</span><span>${CHEVRON}</span></button></div>${DONE}`;
  },
  settings: (state, id) => {
    const c = config(state, id);
    const field = (k, label) => `<label class="row"><span>${label}</span><input type="number" inputmode="decimal" min="0" step="any" data-cfg="${id}" data-k="${k}" value="${c[k]}"></label>`;
    return `<h2>${c.name}</h2><p class="small muted">Changes apply the next time you start this lift.</p><div class="rows">
      ${field('sets', 'Sets, including warm-up')}${field('lo', 'Lowest reps')}${field('hi', 'Highest reps')}${field('step', 'Weight jump, lb')}${field('rest', 'Rest, seconds')}</div>${DONE}`;
  },
  textSize: current => `<h2>Text size</h2>${radios('Text size', Object.entries(TEXT_SIZES).map(([id, [label]]) => [`data-act="set-text-size" data-id="${id}"`, label, id === current]))}${DONE}`,
  finish: n => `<h2>Finish now?</h2><p class="small muted">${n === 1 ? '1 set is not ticked and will' : `${n} sets are not ticked and will`} not be saved.</p>
    <button class="primary" data-act="save">Finish workout</button><button class="quiet center" data-act="close">Keep going</button>`,
  photo: pose => `<h2>Add ${pose.toLowerCase()} photo</h2><div class="rows"><label class="row"><span>Hips, inches (optional)</span><input id="hips" type="number" inputmode="decimal" step="0.25" min="0"></label></div>
    <label class="primary file press">Choose photo<input id="file" type="file" accept="image/*"></label>`,
  restore: () => `<h2>Restore a backup</h2><p class="small muted">This replaces every workout and photo on this phone with what is in the file.</p>
    <label class="primary file press">Choose backup file<input id="restore" type="file" accept="application/json,.json"></label>`,
};
