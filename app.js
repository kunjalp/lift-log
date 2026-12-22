import { WORKOUTS, ALL_EXERCISES, planExercise, nextWorkout } from './logic.js';
import * as db from './db.js';

const view = document.querySelector('#view');
const state = { tab: 'train', sessions: [], photos: [], overrides: {}, draft: null, compare: [] };

const today = () => new Date().toLocaleDateString('en-CA');
const nice = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const config = id => ({ ...ALL_EXERCISES.find(e => e.id === id), ...state.overrides[id] });
const saveDraft = () => db.setKV('draft', state.draft);

function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 1800);
}

function buildEntry(baseId, exerciseId = baseId) {
  const sets = planExercise(config(exerciseId), state.sessions, today())
    .map(p => ({ weight: p.weight, reps: p.reps, left: null, warmup: p.warmup, why: p.why, last: p.last, done: false }));
  return { baseId, exerciseId, sets };
}

async function start(workoutId) {
  const workout = WORKOUTS.find(w => w.id === workoutId);
  state.draft = { workoutId, date: today(), entries: workout.exercises.map(e => buildEntry(e.id)) };
  await saveDraft();
  render();
}

function trainScreen() {
  if (!state.draft) {
    const next = nextWorkout(state.sessions);
    return `<h1>Train</h1>
      <div class="card"><h2>Up next: ${next.name}</h2>
        <p class="muted">${next.exercises.map(e => e.name).join(' · ')}</p>
        <button class="primary" data-act="start" data-id="${next.id}">Start ${next.name}</button>
        <div class="row">${WORKOUTS.filter(w => w !== next).map(w => `<button data-act="start" data-id="${w.id}">Do ${w.name} instead</button>`).join('')}</div>
      </div>
      <div class="card"><h2>On a break?</h2><button data-act="home">I did a home workout today</button></div>`;
  }
  const workout = WORKOUTS.find(w => w.id === state.draft.workoutId);
  return `<h1>${workout.name}</h1>
    <p class="muted">Enter what you actually did, then tap ✓. “Left” = reps you could still have done.</p>
    ${state.draft.entries.map((entry, i) => exerciseCard(entry, i)).join('')}
    <button class="primary" data-act="finish">Finish workout</button>
    <button data-act="discard">Discard workout</button>`;
}

function exerciseCard(entry, i) {
  const base = config(entry.baseId);
  const cfg = config(entry.exerciseId);
  const options = [entry.baseId, ...(base.swaps || [])];
  const title = options.length > 1
    ? `<select data-swap="${i}" aria-label="Swap exercise">${options.map(id => `<option value="${id}" ${id === entry.exerciseId ? 'selected' : ''}>${config(id).name}</option>`).join('')}</select>`
    : `<h2>${cfg.name}</h2>`;
  return `<section class="card">${title}
    <div class="muted">${cfg.lo}–${cfg.hi} reps</div>
    <div class="head muted"><span>Set</span><span>lb</span><span>Reps</span><span>Left</span><span></span></div>
    ${entry.sets.map((s, j) => `<div class="set ${s.done ? 'done' : ''}">
      <button data-act="warmup" data-i="${i}" data-j="${j}" aria-label="Toggle warm-up">${s.warmup ? 'W' : j + 1}</button>
      ${['weight', 'reps', 'left'].map(f => `<input type="number" inputmode="decimal" min="0" step="any" data-i="${i}" data-j="${j}" data-f="${f}" value="${esc(s[f])}" aria-label="${f} for set ${j + 1}">`).join('')}
      <button data-act="done" data-i="${i}" data-j="${j}" class="${s.done ? 'on' : ''}" aria-label="Set done">✓</button>
      <div class="hint muted">${s.last ? `Last: ${esc(s.last.weight)} × ${esc(s.last.reps)}. ` : ''}${esc(s.why)}</div>
    </div>`).join('')}
    <div class="row" style="margin-top:10px"><button data-act="add-set" data-i="${i}">+ Set</button><button data-act="drop-set" data-i="${i}">− Set</button></div>
  </section>`;
}

function historyScreen() {
  const list = [...state.sessions].sort((a, b) => b.date.localeCompare(a.date) || b.savedAt - a.savedAt);
  return `<h1>History</h1>` + (list.map(s => `<div class="card"><h2>${nice(s.date)} · ${s.type === 'home' ? 'Home workout' : WORKOUTS.find(w => w.id === s.workoutId)?.name}</h2>
    ${(s.entries || []).map(e => `<p><b>${esc(config(e.exerciseId).name)}</b><br><span class="muted">${e.sets.map(x => `${x.warmup ? 'W ' : ''}${esc(x.weight)}×${esc(x.reps)}${x.left === null ? '' : ` (${esc(x.left)} left)`}`).join(' · ')}</span></p>`).join('')}
    <button data-act="delete-session" data-id="${esc(s.id)}">Delete</button></div>`).join('') || '<p class="muted">No workouts yet.</p>');
}

function photosScreen() {
  const list = [...state.photos].sort((a, b) => a.date.localeCompare(b.date));
  const shown = [state.compare[0] || list[0]?.id, state.compare[1] || list.at(-1)?.id];
  const label = p => `${nice(p.date)} · ${p.pose}${p.hips ? ` · hips ${p.hips}"` : ''}`;
  return `<h1>Progress</h1>
    <div class="card"><h2>Add a photo</h2>
      <p class="muted">Same spot, light, distance, pose and time of day, or the comparison means little.</p>
      <div class="row"><select id="pose"><option>Back</option><option>Side</option><option>Front</option></select>
      <input id="hips" type="number" inputmode="decimal" step="0.25" placeholder="Hips, inches (optional)" style="flex:1;width:auto"></div>
      <input id="file" type="file" accept="image/*"></div>
    ${list.length ? `<div class="pair">${shown.map((id, side) => {
      const p = list.find(x => x.id === id) || list[0];
      return `<div><select data-compare="${side}">${list.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${esc(label(x))}</option>`).join('')}</select>
        <img src="${esc(p.data)}" alt="${esc(label(p))}"><button data-act="delete-photo" data-id="${esc(p.id)}">Delete</button></div>`;
    }).join('')}</div>` : '<p class="muted">No photos yet. They stay on this phone.</p>'}`;
}

function settingsScreen() {
  return `<h1>Settings</h1>
    <div class="card"><h2>Backup</h2><p class="muted">Your data lives only on this phone. The backup file includes your photos, so keep it somewhere private.</p>
      <div class="row"><button data-act="export">Save backup</button></div>
      <label class="muted">Restore from a backup<input id="restore" type="file" accept="application/json,.json"></label></div>
    ${ALL_EXERCISES.map(e => { const c = config(e.id); return `<div class="card"><h2>${c.name}</h2>
      <div class="pair" style="grid-template-columns:repeat(4,1fr)">${[['sets', 'Sets'], ['lo', 'Min reps'], ['hi', 'Max reps'], ['step', 'Jump lb']].map(([k, t]) =>
        `<label class="muted">${t}<input type="number" inputmode="decimal" step="any" min="0" data-cfg="${e.id}" data-k="${k}" value="${c[k]}"></label>`).join('')}</div></div>`; }).join('')}`;
}

function render() {
  const screens = { train: trainScreen, history: historyScreen, photos: photosScreen, settings: settingsScreen };
  view.innerHTML = screens[state.tab]();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === state.tab));
}

const number = v => (v === '' || v === null || !Number.isFinite(Number(v)) ? null : Number(v));

async function finish() {
  const entries = state.draft.entries.map(e => ({
    exerciseId: e.exerciseId,
    // Only ticked sets are saved, so untouched suggestions never count as lifted.
    sets: e.sets.map((s, n) => ({ ...s, n })).filter(s => s.done).map(s => ({ n: s.n, weight: number(s.weight), reps: number(s.reps), left: number(s.left), warmup: s.warmup })),
  })).filter(e => e.sets.length);
  if (!entries.length) return toast('Tick at least one set first');
  const session = { id: uid(), type: 'gym', workoutId: state.draft.workoutId, date: state.draft.date, savedAt: Date.now(), entries };
  await db.put('sessions', session);
  state.sessions.push(session);
  state.draft = null;
  await saveDraft();
  render();
  toast('Workout saved');
}

async function exportBackup() {
  const data = { app: 'lift-log', kv: { overrides: state.overrides, draft: state.draft }, sessions: state.sessions, photos: state.photos };
  const file = new File([JSON.stringify(data)], `lift-log-backup-${today()}.json`, { type: 'application/json' });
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

document.querySelector('nav').addEventListener('click', e => {
  const tab = e.target.dataset.tab;
  if (tab) { state.tab = tab; render(); window.scrollTo(0, 0); }
});

view.addEventListener('click', async e => {
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const { act, id, i, j } = button.dataset;
  const entry = state.draft?.entries[i];
  if (act === 'start') return start(id);
  if (act === 'finish') return finish();
  if (act === 'export') return exportBackup();
  if (act === 'home') {
    if (state.sessions.some(s => s.type === 'home' && s.date === today())) return toast('Already logged today');
    const session = { id: uid(), type: 'home', date: today(), savedAt: Date.now() };
    await db.put('sessions', session);
    state.sessions.push(session);
    return toast('Home workout logged');
  }
  if (act === 'discard') { if (!confirm('Discard this workout?')) return; state.draft = null; }
  if (act === 'delete-session') {
    if (!confirm('Delete this workout?')) return;
    await db.remove('sessions', id);
    state.sessions = state.sessions.filter(s => s.id !== id);
    return render();
  }
  if (act === 'delete-photo') {
    if (!confirm('Delete this photo?')) return;
    await db.remove('photos', id);
    state.photos = state.photos.filter(p => p.id !== id);
    state.compare = [];
    return render();
  }
  if (act === 'warmup') entry.sets[j].warmup = !entry.sets[j].warmup;
  if (act === 'done') {
    const s = entry.sets[j];
    if (!s.done && (number(s.weight) === null || number(s.reps) === null)) return toast('Enter weight and reps');
    s.done = !s.done;
  }
  if (act === 'add-set') { const s = entry.sets.at(-1); entry.sets.push({ ...s, warmup: false, done: false, left: null, last: null, why: 'Extra set' }); }
  if (act === 'drop-set' && entry.sets.length > 1) entry.sets.pop();
  await saveDraft();
  render();
});

// Typing saves without redrawing, so the keyboard stays open.
view.addEventListener('input', e => {
  const { i, j, f } = e.target.dataset;
  if (!f) return;
  state.draft.entries[i].sets[j][f] = e.target.value;
  saveDraft();
});

view.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.swap !== undefined) {
    const entry = state.draft.entries[t.dataset.swap];
    if (entry.sets.some(s => s.done) && !confirm('Swapping clears the ticked sets here. Continue?')) return render();
    state.draft.entries[t.dataset.swap] = buildEntry(entry.baseId, t.value);
    await saveDraft();
    render();
  } else if (t.dataset.cfg) {
    const { cfg: id, k } = t.dataset;
    const next = { ...config(id), [k]: number(t.value) };
    if (!(next.sets >= 1 && next.lo >= 1 && next.hi >= next.lo && next.step > 0 && Number.isInteger(next.sets))) { toast('That value will not work'); return render(); }
    state.overrides[id] = { ...state.overrides[id], [k]: next[k] };
    await db.setKV('overrides', state.overrides);
    toast('Saved');
  } else if (t.dataset.compare !== undefined) {
    state.compare[t.dataset.compare] = t.value;
    render();
  } else if (t.id === 'file' && t.files[0]) {
    try {
      const photo = { id: uid(), date: today(), pose: document.querySelector('#pose').value, hips: number(document.querySelector('#hips').value), data: await shrink(t.files[0]) };
      await db.put('photos', photo);
      state.photos.push(photo);
      state.compare = [];
      render();
      toast('Photo saved');
    } catch { toast('Could not save that photo'); }
  } else if (t.id === 'restore' && t.files[0]) {
    try {
      const data = JSON.parse(await t.files[0].text());
      if (data.app !== 'lift-log') throw new Error('wrong file');
      if (!confirm('Replace everything on this phone with the backup?')) return;
      await db.replaceAll(data);
      await load();
      toast('Backup restored');
    } catch { toast('Not a valid backup file'); }
  }
});

async function load() {
  [state.sessions, state.photos, state.overrides, state.draft] = await Promise.all([
    db.getAll('sessions'), db.getAll('photos'), db.getKV('overrides'), db.getKV('draft')]);
  state.overrides ||= {};
  state.draft ||= null;
  state.compare = [];
  render();
}

navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
load();
