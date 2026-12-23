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
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';

function week(state) {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return `<div class="week">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, i) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const day = localDay(date);
    const types = state.sessions.filter(s => s.date === day).map(s => s.type);
    const mark = types.includes('gym') ? 'gym' : types.includes('home') ? 'home' : '';
    return `<div class="${mark} ${day === today() ? 'today' : ''}">${letter}<i>${date.getDate()}</i></div>`;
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
  return `<h1>Workout</h1>${week(state)}
    <section class="next"><p class="muted">${open ? `In progress, ${p.done} of ${p.total} sets done` : 'Up next'}</p><h2>${main.name}</h2>
      <ul>${main.exercises.map(e => `<li><span>${e.name}</span><span>${target(state, e.id)}</span></li>`).join('')}</ul>
      <button class="primary" ${open ? 'data-act="resume"' : `data-act="start" data-id="${main.id}"`}>${open ? 'Continue workout' : 'Start workout'}</button></section>
    ${open ? '' : `<h3>Do a different one</h3><div class="list">
      ${WORKOUTS.filter(w => w !== main).map(w => `<button data-act="start" data-id="${w.id}"><span>${w.name}</span><span>${lastDone(state, w.id)}</span></button>`).join('')}
      <button data-act="home"><span>Home workout</span><span>Just mark today as done</span></button></div>`}`;
}

function setRow(entry, i, s, j) {
  const previous = s.last ? `${esc(s.last.weight)} × ${esc(s.last.reps)}` : '–';
  const effort = s.warmup ? 'Warm-up' : s.left === null || s.left === undefined || s.left === '' ? 'Reps left?' : `${s.left >= 4 ? '4+' : esc(s.left)} left`;
  const middle = s.done
    ? `<button class="prev" ${s.warmup ? 'disabled' : `data-act="ask" data-i="${i}" data-j="${j}"`}>${effort}</button>`
    : `<button class="prev" ${s.last ? `data-act="copy" data-i="${i}" data-j="${j}" aria-label="Use last time: ${previous}"` : 'disabled'}>${previous}</button>`;
  const number = entry.sets.slice(0, j + 1).filter(x => !x.warmup).length;
  const hint = j ? esc(entry.sets[j - 1].weight) : '';
  return `<div class="cols ${s.done ? 'done' : ''}">
    <button class="num ${s.warmup ? 'w' : ''}" data-act="set-menu" data-i="${i}" data-j="${j}" aria-label="Options for ${s.warmup ? 'warm-up set' : `set ${number}`}">${s.warmup ? 'W' : number}</button>
    ${middle}
    <input class="${s.kind === 'up' ? 'up' : ''}" type="number" inputmode="decimal" min="0" step="any" data-i="${i}" data-j="${j}" data-f="weight" value="${esc(s.weight)}" placeholder="${hint}" aria-label="Weight in pounds">
    <input type="number" inputmode="numeric" min="0" step="1" data-i="${i}" data-j="${j}" data-f="reps" value="${esc(s.reps)}" aria-label="Reps">
    <button class="check" data-act="done" data-i="${i}" data-j="${j}" aria-label="${s.done ? 'Undo set' : 'Finish set'}" aria-pressed="${s.done}">${TICK}</button></div>`;
}

export function workout(state) {
  const { draft } = state;
  const p = progress(draft);
  return `<div class="bar"><button class="back" data-act="minimise" aria-label="Back to home"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
      <div><h2>${workoutById(draft.workoutId).name}</h2><p class="muted"><span id="elapsed"></span>${p.done} of ${p.total} sets</p></div>
      <button class="finish" data-act="finish">Finish</button>
      <div class="track"><i style="width:${(100 * p.done) / p.total}%"></i></div></div>
    ${draft.entries.map((entry, i) => {
      const cfg = config(state, entry.exerciseId);
      const done = entry.sets.filter(s => s.done).length;
      const complete = done === entry.sets.length;
      if (i !== draft.open) {
        return `<section class="ex ${complete ? 'complete' : ''}"><button class="closed" data-act="open" data-i="${i}"><span>${cfg.name}</span><span>${complete ? 'Done' : done ? `${done} of ${entry.sets.length}` : plural(entry.sets.length, 'set')}</span></button></section>`;
      }
      return `<section class="ex open" id="open"><header><div><h2>${cfg.name}</h2><p class="goal">${goalLine(entry.sets)}</p></div>
          <button data-act="ex-menu" data-i="${i}" aria-label="Options for ${cfg.name}">⋯</button></header>
        <div class="cols heads"><span>Set</span><span>Last time</span><span>lb</span><span>Reps</span><span></span></div>
        ${entry.sets.map((s, j) => setRow(entry, i, s, j)).join('')}
        <button class="add" data-act="add-set" data-i="${i}">Add set</button></section>`;
    }).join('')}
    <button class="plain quiet discard" data-act="ask-discard">Discard workout</button>`;
}

export function dock(state) {
  const { draft, asking } = state;
  const s = asking && draft.entries[asking.i]?.sets[asking.j];
  if (!s && !draft.restEnd) return '';
  return `<div>${s ? `<b>How many more reps could you have done?</b>
      <div class="effort">${[0, 1, 2, 3, 4].map(n => `<button data-act="effort" data-n="${n}" class="${s.left === n ? 'on' : ''}">${n === 4 ? '4+' : n}</button>`).join('')}</div>` : ''}
    ${draft.restEnd ? `<div class="rest"><b id="rest"></b><button data-act="rest" data-n="-15" aria-label="15 seconds less">−15</button><button data-act="rest" data-n="15" aria-label="15 seconds more">+15</button><button data-act="rest" data-n="0">Skip</button></div>` : ''}</div>`;
}

export function history(state) {
  const list = [...state.sessions].sort((a, b) => b.date.localeCompare(a.date) || b.savedAt - a.savedAt);
  if (!list.length) return '<h1>History</h1><div class="empty"><h2>No workouts yet</h2><p class="muted">Finished workouts show up here with every set you did.</p></div>';
  return `<h1>History</h1><div class="list">${list.map(s => {
    const entries = s.entries || [];
    const count = entries.reduce((n, e) => n + e.sets.length, 0);
    return `<details><summary><span><b>${s.type === 'home' ? 'Home workout' : esc(workoutById(s.workoutId)?.name)}</b><span class="muted">${nice(s.date)}</span></span><span class="muted">${count ? plural(count, 'set') : ''}</span></summary>
      ${entries.map(e => `<div class="lift"><p>${esc(config(state, e.exerciseId).name)}</p><p class="muted">${e.sets.map(x => `${esc(x.weight)} × ${esc(x.reps)}${x.warmup ? ' warm-up' : ''}`).join(', ')}</p></div>`).join('')}
      <button class="plain quiet" data-act="ask-delete" data-store="sessions" data-id="${esc(s.id)}">Delete workout</button></details>`;
  }).join('')}</div>`;
}

export function photos(state) {
  const list = state.photos.filter(p => p.pose === state.pose).sort((a, b) => a.date.localeCompare(b.date));
  const pick = side => list.find(p => p.id === state.compare[side]) || (side ? list.at(-1) : list[0]);
  return `<h1>Photos</h1>
    <div class="seg">${['Back', 'Side', 'Front'].map(p => `<button data-act="pose" data-pose="${p}" class="${p === state.pose ? 'on' : ''}">${p}</button>`).join('')}</div>
    ${list.length ? `<div class="pair">${[0, 1].map(side => { const p = pick(side); return `<div>
        <select data-compare="${side}" aria-label="${side ? 'After' : 'Before'} photo">${list.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${nice(x.date)}</option>`).join('')}</select>
        <img src="${esc(p.data)}" alt="${esc(p.pose)} photo from ${nice(p.date)}"><p class="muted">${p.hips ? `Hips ${esc(p.hips)} in` : ''}</p>
        <button class="remove" data-act="ask-delete" data-store="photos" data-id="${esc(p.id)}">Delete photo</button></div>`; }).join('')}</div>`
      : `<div class="empty"><h2>No ${state.pose.toLowerCase()} photos yet</h2><p class="muted">Use the same spot, light and distance each time so the difference you see is real. Photos stay on this phone.</p></div>`}
    <button class="primary" data-act="add-photo">Add ${state.pose.toLowerCase()} photo</button>`;
}

export function settings(state) {
  const row = e => { const c = config(state, e.id); return `<button data-act="ex-settings" data-id="${e.id}"><span>${c.name}</span><span>${c.sets} × ${c.lo}–${c.hi}</span></button>`; };
  return `<h1>Settings</h1>
    <h3>Backup</h3><div class="list"><button data-act="export"><span>Save a backup</span><span>Includes your photos</span></button>
      <button data-act="ask-restore"><span>Restore a backup</span><span>Replaces what is here</span></button></div>
    ${WORKOUTS.map(w => `<h3>${w.name}</h3><div class="list">${w.exercises.map(row).join('')}</div>`).join('')}
    <h3>Swaps</h3><div class="list">${SWAPS.map(row).join('')}</div>`;
}

const cancel = '<button class="plain" data-act="close">Cancel</button>';
export const sheets = {
  set: (i, j, s) => `<h2>${s.warmup ? 'Warm-up set' : 'Working set'}</h2><p class="muted">Warm-ups repeat each time. Working sets are the ones that go up.</p>
    <div class="stack"><button class="choice" data-act="toggle-warmup" data-i="${i}" data-j="${j}">Make it a ${s.warmup ? 'working' : 'warm-up'} set</button>
    <button class="choice" data-act="remove-set" data-i="${i}" data-j="${j}">Remove set</button>${cancel}</div>`,
  exercise: (state, i) => {
    const entry = state.draft.entries[i];
    const options = [entry.baseId, ...(config(state, entry.baseId).swaps || [])];
    return `<h2>${config(state, entry.exerciseId).name}</h2>${options.length > 1 ? `<p class="muted">Machine taken? Pick what you are doing instead.</p>` : ''}
      <div class="stack">${options.length > 1 ? options.map(id => `<button class="choice ${id === entry.exerciseId ? 'on' : ''}" data-act="swap" data-i="${i}" data-id="${id}">${config(state, id).name}</button>`).join('') : ''}
      <button class="secondary" data-act="ex-settings" data-id="${entry.exerciseId}">Reps, rest and weight jumps</button>${cancel}</div>`;
  },
  settings: (state, id) => {
    const c = config(state, id);
    const field = (k, label) => `<label>${label}<input type="number" inputmode="decimal" min="0" step="any" data-cfg="${id}" data-k="${k}" value="${c[k]}"></label>`;
    return `<h2>${c.name}</h2><p class="muted">Changes apply the next time you start this lift.</p><div class="fields">
      ${field('sets', 'Sets, including warm-up')}${field('lo', 'Lowest reps')}${field('hi', 'Highest reps')}${field('step', 'Weight jump, lb')}${field('rest', 'Rest, seconds')}</div>
      <div class="stack"><button class="primary" data-act="close">Done</button></div>`;
  },
  confirm: (title, text, label, act, data = '') => `<h2>${title}</h2><p class="muted">${text}</p>
    <div class="stack"><button class="primary" data-act="${act}" ${data}>${label}</button>${cancel}</div>`,
  photo: pose => `<h2>Add ${pose.toLowerCase()} photo</h2><div class="fields"><label>Hips, inches (optional)<input id="hips" type="number" inputmode="decimal" step="0.25" min="0"></label></div>
    <div class="stack"><label class="primary file">Choose photo<input id="file" type="file" accept="image/*"></label>${cancel}</div>`,
  restore: () => `<h2>Restore a backup</h2><p class="muted">This replaces every workout and photo on this phone with what is in the file.</p>
    <div class="stack"><label class="primary file">Choose backup file<input id="restore" type="file" accept="application/json,.json"></label>${cancel}</div>`,
};
