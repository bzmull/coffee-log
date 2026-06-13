'use strict';

// ---- Constants ----

const DRINK_TYPES = {
  espresso:    'Espresso',
  pourOver:    'Pour Over',
  chemex:      'Chemex',
  aeropress:   'AeroPress',
  frenchPress: 'French Press',
  mokaPot:     'Moka Pot',
  phin:        'Phin (Vietnamese)',
  siphon:      'Siphon',
  coldBrew:    'Cold Brew',
  turkishIbrik:'Turkish / Ibrik',
  clover:      'Clover',
};

const ROAST_LABELS = {
  'light':       'Light',
  'medium-light':'Med-Light',
  'medium':      'Medium',
  'medium-dark': 'Med-Dark',
  'dark':        'Dark',
};

// Recipe fields per drink type: [fieldKey, label, type, placeholder?, step?, unit?]
const RECIPE_DEFS = {
  espresso: [
    ['dose',            'Dose',             'number', '18',   '0.1', 'g'],
    ['yieldEspresso',   'Yield',            'number', '36',   '0.1', 'g'],
    ['preInfusionTime', 'Pre-infusion',     'number', '5',    '0.5', 's'],
    ['extractionTime',  'Extraction time',  'number', '27',   '0.5', 's'],
  ],
  pourOver: [
    ['dose',      'Dose',        'number', '22',   '0.1', 'g'],
    ['yield',     'Water',       'number', '360',  '1',   'g'],
    ['bloomTime', 'Bloom time',  'number', '30',   '5',   's'],
    ['totalTime', 'Total time',  'text',   '3:30', null,  null],
  ],
  chemex: [
    ['dose',      'Dose',        'number', '42',   '0.1', 'g'],
    ['yield',     'Water',       'number', '700',  '1',   'g'],
    ['bloomTime', 'Bloom time',  'number', '45',   '5',   's'],
    ['totalTime', 'Total time',  'text',   '4:00', null,  null],
  ],
  aeropress: [
    ['dose',      'Dose',        'number', '17',   '0.1', 'g'],
    ['yield',     'Water',       'number', '230',  '1',   'g'],
    ['bloomTime', 'Bloom / stir','number', '30',   '5',   's'],
    ['totalTime', 'Total time',  'text',   '1:30', null,  null],
  ],
  frenchPress: [
    ['dose',      'Dose',        'number', '30',   '0.1', 'g'],
    ['yield',     'Water',       'number', '500',  '1',   'g'],
    ['steepTime', 'Steep time',  'text',   '4:00', null,  null],
  ],
  mokaPot: [
    ['dose',      'Dose',        'number', '20',   '0.1', 'g'],
    ['yield',     'Water in base','number','100',  '1',   'ml'],
  ],
  phin: [
    ['dose',      'Dose',        'number', '25',   '0.1', 'g'],
    ['yield',     'Water',       'number', '120',  '1',   'ml'],
    ['totalTime', 'Drip time',   'text',   '5:00', null,  null],
  ],
  siphon: [
    ['dose',      'Dose',        'number', '20',   '0.1', 'g'],
    ['yield',     'Water',       'number', '300',  '1',   'g'],
    ['totalTime', 'Brew time',   'text',   '1:30', null,  null],
  ],
  coldBrew: [
    ['dose',      'Dose',        'number', '100',  '1',   'g'],
    ['yield',     'Water',       'number', '800',  '1',   'ml'],
    ['steepTime', 'Steep time',  'text',   '12h',  null,  null],
  ],
  turkishIbrik: [
    ['dose',      'Dose',        'number', '8',    '0.5', 'g'],
    ['yield',     'Water',       'number', '80',   '1',   'ml'],
    ['boils',     'Number of boils','number','2',  '1',   null],
  ],
  clover: [
    ['dose',      'Dose',        'number', '20',   '0.1', 'g'],
    ['yield',     'Water',       'number', '280',  '1',   'g'],
    ['brewTime',  'Brew time',   'number', '45',   '1',   's'],
  ],
};

// ---- State ----

const state = {
  allBrews: [],
  fileSha: null,
  filters: {
    search: '',
    roast: new Set(),
    drinkType: new Set(),
    minRating: 0,
  },
  config: {
    owner: '',
    repo: '',
    filePath: 'brews.json',
    pat: '',
  },
  editingId: null,
};

// ---- Config persistence ----

function loadConfig() {
  try {
    const raw = localStorage.getItem('coffeeLogConfig');
    if (raw) Object.assign(state.config, JSON.parse(raw));
  } catch {}
}

function persistConfig() {
  localStorage.setItem('coffeeLogConfig', JSON.stringify(state.config));
}

// ---- GitHub API ----

function apiHeaders() {
  return {
    Authorization: `token ${state.config.pat}`,
    Accept: 'application/vnd.github.v3+json',
    'Content-Type': 'application/json',
  };
}

function apiUrl() {
  const { owner, repo, filePath } = state.config;
  return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath}`;
}

async function fetchBrews() {
  const res = await fetch(apiUrl(), { headers: apiHeaders() });
  if (res.status === 404) {
    // File doesn't exist yet — start fresh
    state.fileSha = null;
    return [];
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `GitHub API error ${res.status}`);
  }
  const data = await res.json();
  state.fileSha = data.sha;
  const decoded = decodeURIComponent(escape(atob(data.content.replace(/\s/g, ''))));
  return JSON.parse(decoded);
}

async function saveBrews(brews) {
  const json = JSON.stringify(brews, null, 2);
  const content = btoa(unescape(encodeURIComponent(json)));
  const body = {
    message: `Update brew log (${new Date().toLocaleDateString()})`,
    content,
  };
  if (state.fileSha) body.sha = state.fileSha;

  const res = await fetch(apiUrl(), {
    method: 'PUT',
    headers: apiHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Save failed (${res.status})`);
  }
  const data = await res.json();
  state.fileSha = data.content.sha;
}

// ---- Helpers ----

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function todayISO() {
  return new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
}

function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[+m - 1]} ${+d}, ${y}`;
}

function stars(rating, total = 5) {
  if (!rating) return '';
  return '★'.repeat(rating) + '☆'.repeat(total - rating);
}

function drinkLabel(key) {
  return DRINK_TYPES[key] || key;
}

function roastLabel(key) {
  return ROAST_LABELS[key] || key;
}

// ---- Filter logic ----

function applyFilters() {
  const { search, roast, drinkType, minRating } = state.filters;
  const q = search.toLowerCase();
  return state.allBrews.filter(b => {
    if (roast.size && !roast.has(b.roast)) return false;
    if (drinkType.size && !drinkType.has(b.drinkType)) return false;
    if (minRating && (b.rating || 0) < minRating) return false;
    if (q) {
      const haystack = [b.bean, b.roaster, b.notes, b.drinkType, b.roast].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function hasActiveFilters() {
  const { search, roast, drinkType, minRating } = state.filters;
  return search || roast.size || drinkType.size || minRating > 0;
}

// ---- Rendering ----

function renderBrewList() {
  const list = document.getElementById('brew-list');
  const empty = document.getElementById('empty-state');
  const count = document.getElementById('results-count');
  const clearBtn = document.getElementById('clear-filters-btn');
  const filtered = applyFilters();

  // Sort newest first
  filtered.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  list.innerHTML = '';

  const total = state.allBrews.length;
  if (total === 0) {
    count.textContent = '';
    empty.classList.remove('hidden');
    clearBtn.classList.add('hidden');
    return;
  }
  empty.classList.add('hidden');
  count.textContent = filtered.length === total
    ? `${total} brew${total !== 1 ? 's' : ''}`
    : `${filtered.length} of ${total}`;

  clearBtn.classList.toggle('hidden', !hasActiveFilters());

  if (filtered.length === 0) {
    list.innerHTML = '<p style="color:var(--text-3);font-size:.9rem;padding:16px 2px;">No brews match these filters.</p>';
    return;
  }

  filtered.forEach(brew => list.appendChild(renderCard(brew)));
}

function renderCard(brew) {
  const card = document.createElement('div');
  card.className = 'brew-card';
  card.dataset.id = brew.id;

  const metaParts = [];
  if (brew.grinder) metaParts.push(brew.grinder + (brew.grindSetting ? ` @ ${brew.grindSetting}` : ''));
  if (brew.waterTempF) metaParts.push(`${brew.waterTempF}°F`);
  const r = brew.recipe || {};
  if (r.dose) metaParts.push(`${r.dose}g dose`);
  if (r.yield) metaParts.push(`${r.yield}g water`);
  if (r.yieldEspresso) metaParts.push(`${r.yieldEspresso}g yield`);
  if (r.totalTime) metaParts.push(r.totalTime);
  if (r.extractionTime) metaParts.push(`${r.extractionTime}s`);

  card.innerHTML = `
    <div class="card-top">
      <span class="card-date">${formatDate(brew.date)}</span>
      <span class="badge">${drinkLabel(brew.drinkType)}</span>
    </div>
    <div class="card-bean">${esc(brew.bean || '—')}</div>
    <div class="card-roaster">${esc(brew.roaster || '')}${brew.roast ? ` <span class="badge badge-roast">${roastLabel(brew.roast)}</span>` : ''}</div>
    ${metaParts.length ? `<div class="card-meta">${metaParts.map(p => `<span>${esc(p)}</span>`).join('')}</div>` : ''}
    ${brew.rating ? `<div class="card-stars">${stars(brew.rating)}</div>` : ''}
    ${brew.notes ? `<div class="card-notes">${esc(brew.notes)}</div>` : ''}
  `;

  card.addEventListener('click', () => openSheet(brew));
  return card;
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---- Filter chips setup ----

function buildFilterChips() {
  // Roast chips
  const roastContainer = document.getElementById('roast-chips');
  roastContainer.innerHTML = '';
  Object.entries(ROAST_LABELS).forEach(([val, label]) => {
    const btn = document.createElement('button');
    btn.className = 'chip' + (state.filters.roast.has(val) ? ' active' : '');
    btn.type = 'button';
    btn.textContent = label;
    btn.dataset.value = val;
    btn.addEventListener('click', () => {
      state.filters.roast.has(val) ? state.filters.roast.delete(val) : state.filters.roast.add(val);
      btn.classList.toggle('active', state.filters.roast.has(val));
      renderBrewList();
    });
    roastContainer.appendChild(btn);
  });

  // Drink type chips
  const typeContainer = document.getElementById('type-chips');
  typeContainer.innerHTML = '';
  Object.entries(DRINK_TYPES).forEach(([val, label]) => {
    const btn = document.createElement('button');
    btn.className = 'chip' + (state.filters.drinkType.has(val) ? ' active' : '');
    btn.type = 'button';
    btn.textContent = label;
    btn.dataset.value = val;
    btn.addEventListener('click', () => {
      state.filters.drinkType.has(val) ? state.filters.drinkType.delete(val) : state.filters.drinkType.add(val);
      btn.classList.toggle('active', state.filters.drinkType.has(val));
      renderBrewList();
    });
    typeContainer.appendChild(btn);
  });

  // Rating filter stars
  const ratingFilter = document.getElementById('rating-filter');
  ratingFilter.innerHTML = '';
  for (let i = 1; i <= 5; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'star-btn' + (i <= state.filters.minRating ? ' on' : '');
    btn.textContent = '★';
    btn.dataset.value = i;
    btn.addEventListener('click', () => {
      // Click same value again → clear
      state.filters.minRating = state.filters.minRating === i ? 0 : i;
      updateRatingFilter();
      renderBrewList();
    });
    ratingFilter.appendChild(btn);
  }
}

function updateRatingFilter() {
  document.querySelectorAll('#rating-filter .star-btn').forEach(btn => {
    btn.classList.toggle('on', +btn.dataset.value <= state.filters.minRating);
  });
}

// ---- Datalist population ----

function populateDataLists() {
  const roasters = [...new Set(state.allBrews.map(b => b.roaster).filter(Boolean))];
  const beans    = [...new Set(state.allBrews.map(b => b.bean).filter(Boolean))];
  const grinders = [...new Set(state.allBrews.map(b => b.grinder).filter(Boolean))];

  setDatalist('roaster-list', roasters);
  setDatalist('bean-list', beans);
  setDatalist('grinder-list', grinders);
}

function setDatalist(id, values) {
  const dl = document.getElementById(id);
  dl.innerHTML = values.map(v => `<option value="${esc(v)}">`).join('');
}

// ---- Bottom sheet / form ----

function openSheet(brew = null) {
  state.editingId = brew ? brew.id : null;
  const title = document.getElementById('sheet-title');
  const deleteBtn = document.getElementById('delete-brew-btn');
  title.textContent = brew ? 'Edit Brew' : 'New Brew';
  deleteBtn.classList.toggle('hidden', !brew);

  resetForm();
  if (brew) populateForm(brew);

  document.getElementById('sheet-overlay').classList.remove('hidden');
  document.getElementById('bottom-sheet').classList.remove('hidden');
  // Focus first field after transition
  setTimeout(() => {
    const first = document.querySelector('#brew-form input, #brew-form select');
    if (first) first.focus();
  }, 320);
}

function closeSheet() {
  document.getElementById('sheet-overlay').classList.add('hidden');
  document.getElementById('bottom-sheet').classList.add('hidden');
  state.editingId = null;
}

function resetForm() {
  document.getElementById('brew-form').reset();
  document.getElementById('f-date').value = todayISO();
  document.getElementById('f-grinder').value = 'Baratza Encore ESP';
  document.getElementById('f-water-temp').value = '212';
  document.getElementById('f-rating-value').value = '0';
  updateStarInput(0);
  updateRecipeFields();
  document.getElementById('form-error').classList.add('hidden');
}

function populateForm(brew) {
  setValue('f-date', brew.date || todayISO());
  setValue('f-drink-type', brew.drinkType || '');
  setValue('f-roaster', brew.roaster || '');
  setValue('f-bean', brew.bean || '');
  setValue('f-roast', brew.roast || '');
  setValue('f-grinder', brew.grinder || 'Baratza Encore ESP');
  setValue('f-grind-setting', brew.grindSetting ?? '');
  setValue('f-water-temp', brew.waterTempF ?? 212);
  setValue('f-notes', brew.notes || '');
  document.getElementById('f-rating-value').value = brew.rating || 0;
  updateStarInput(brew.rating || 0);
  updateRecipeFields();

  const recipe = brew.recipe || {};
  // Fill recipe fields after they're rendered
  setTimeout(() => {
    Object.entries(recipe).forEach(([key, val]) => {
      const el = document.getElementById(`rf-${key}`);
      if (el && val != null) el.value = val;
    });
  }, 0);
}

function setValue(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = val;
}

function updateRecipeFields() {
  const drinkType = document.getElementById('f-drink-type').value;
  const container = document.getElementById('recipe-fields');
  const defs = RECIPE_DEFS[drinkType];

  if (!defs || !defs.length) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = `<div class="recipe-section-label">Recipe details</div>`;
  defs.forEach(([key, label, type, placeholder, step, unit]) => {
    const unitLabel = unit ? ` (${unit})` : '';
    const field = document.createElement('label');
    field.className = 'field';
    field.innerHTML = `
      <span>${label}${unitLabel}</span>
      <input type="${type}" id="rf-${key}"
        ${placeholder ? `placeholder="${placeholder}"` : ''}
        ${step ? `step="${step}"` : ''}
        autocomplete="off">
    `;
    container.appendChild(field);
  });
}

function updateStarInput(rating) {
  document.querySelectorAll('#f-rating .star').forEach(s => {
    s.classList.toggle('lit', +s.dataset.value <= rating);
  });
}

function collectRecipe(drinkType) {
  const defs = RECIPE_DEFS[drinkType] || [];
  const recipe = {};
  defs.forEach(([key, , type]) => {
    const el = document.getElementById(`rf-${key}`);
    if (!el || el.value === '') return;
    recipe[key] = type === 'number' ? +el.value : el.value;
  });
  return recipe;
}

// ---- Form submission ----

async function handleFormSubmit(e) {
  e.preventDefault();
  const errorEl = document.getElementById('form-error');
  errorEl.classList.add('hidden');

  const drinkType = document.getElementById('f-drink-type').value;
  const bean = document.getElementById('f-bean').value.trim();
  const roaster = document.getElementById('f-roaster').value.trim();
  const roast = document.getElementById('f-roast').value;

  if (!drinkType || !bean || !roaster || !roast) {
    errorEl.textContent = 'Please fill in drink type, roaster, bean, and roast level.';
    errorEl.classList.remove('hidden');
    return;
  }

  const brew = {
    id: state.editingId || uuid(),
    date: document.getElementById('f-date').value || todayISO(),
    roaster,
    bean,
    roast,
    drinkType,
    grinder: document.getElementById('f-grinder').value.trim() || null,
    grindSetting: document.getElementById('f-grind-setting').value || null,
    waterTempF: +document.getElementById('f-water-temp').value || 212,
    rating: +document.getElementById('f-rating-value').value || null,
    notes: document.getElementById('f-notes').value.trim() || null,
    recipe: collectRecipe(drinkType),
  };

  const saveBtn = document.getElementById('save-brew-btn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';

  try {
    let brews;
    if (state.editingId) {
      brews = state.allBrews.map(b => b.id === state.editingId ? brew : b);
    } else {
      brews = [brew, ...state.allBrews];
    }
    await saveBrews(brews);
    state.allBrews = brews;
    populateDataLists();
    renderBrewList();
    closeSheet();
  } catch (err) {
    errorEl.textContent = `Save failed: ${err.message}`;
    errorEl.classList.remove('hidden');
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save';
  }
}

async function handleDeleteBrew() {
  if (!state.editingId) return;
  if (!confirm('Delete this brew?')) return;

  const saveBtn = document.getElementById('save-brew-btn');
  saveBtn.disabled = true;
  const errorEl = document.getElementById('form-error');
  errorEl.classList.add('hidden');

  try {
    const brews = state.allBrews.filter(b => b.id !== state.editingId);
    await saveBrews(brews);
    state.allBrews = brews;
    renderBrewList();
    closeSheet();
  } catch (err) {
    errorEl.textContent = `Delete failed: ${err.message}`;
    errorEl.classList.remove('hidden');
    saveBtn.disabled = false;
  }
}

// ---- Settings ----

function openSettings() {
  const { owner, repo, filePath, pat } = state.config;
  setValue('s-owner', owner);
  setValue('s-repo', repo);
  setValue('s-file-path', filePath || 'brews.json');
  setValue('s-pat', pat);
  document.getElementById('settings-error').classList.add('hidden');
  document.getElementById('settings-overlay').classList.remove('hidden');
  document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettings() {
  document.getElementById('settings-overlay').classList.add('hidden');
  document.getElementById('settings-modal').classList.add('hidden');
}

async function handleSettingsSave(e) {
  e.preventDefault();
  const owner    = document.getElementById('s-owner').value.trim();
  const repo     = document.getElementById('s-repo').value.trim();
  const filePath = document.getElementById('s-file-path').value.trim() || 'brews.json';
  const pat      = document.getElementById('s-pat').value.trim();
  const errorEl  = document.getElementById('settings-error');
  errorEl.classList.add('hidden');

  if (!owner || !repo || !pat) {
    errorEl.textContent = 'Username, repository, and token are all required.';
    errorEl.classList.remove('hidden');
    return;
  }

  state.config = { owner, repo, filePath, pat };
  persistConfig();

  const btn = document.getElementById('settings-save-btn');
  btn.disabled = true;
  btn.textContent = 'Loading…';

  try {
    state.allBrews = await fetchBrews();
    populateDataLists();
    renderBrewList();
    closeSettings();
  } catch (err) {
    errorEl.textContent = `Could not load data: ${err.message}`;
    errorEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save & load brews';
  }
}

// ---- Event wiring ----

function wireEvents() {
  // Header settings btn
  document.getElementById('settings-btn').addEventListener('click', openSettings);

  // Settings form
  document.getElementById('settings-form').addEventListener('submit', handleSettingsSave);
  document.getElementById('settings-close').addEventListener('click', closeSettings);
  document.getElementById('settings-overlay').addEventListener('click', closeSettings);

  // FAB
  document.getElementById('fab').addEventListener('click', () => openSheet());

  // Sheet close
  document.getElementById('sheet-close').addEventListener('click', closeSheet);
  document.getElementById('sheet-overlay').addEventListener('click', closeSheet);

  // Brew form
  document.getElementById('brew-form').addEventListener('submit', handleFormSubmit);
  document.getElementById('delete-brew-btn').addEventListener('click', handleDeleteBrew);

  // Drink type change → update recipe fields
  document.getElementById('f-drink-type').addEventListener('change', updateRecipeFields);

  // Star rating input
  document.querySelectorAll('#f-rating .star').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = +btn.dataset.value;
      // Tap same star again to clear
      const current = +document.getElementById('f-rating-value').value;
      const next = current === val ? 0 : val;
      document.getElementById('f-rating-value').value = next;
      updateStarInput(next);
    });
  });

  // Search
  document.getElementById('search-input').addEventListener('input', e => {
    state.filters.search = e.target.value;
    renderBrewList();
  });

  // Clear all filters
  document.getElementById('clear-filters-btn').addEventListener('click', () => {
    state.filters.search = '';
    state.filters.roast.clear();
    state.filters.drinkType.clear();
    state.filters.minRating = 0;
    document.getElementById('search-input').value = '';
    document.querySelectorAll('.chip.active').forEach(c => c.classList.remove('active'));
    updateRatingFilter();
    renderBrewList();
    document.getElementById('clear-filters-btn').classList.add('hidden');
  });
}

// ---- Drink type select population ----

function populateDrinkTypeSelect() {
  const sel = document.getElementById('f-drink-type');
  sel.innerHTML = '<option value="">— select —</option>';
  Object.entries(DRINK_TYPES).forEach(([val, label]) => {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = label;
    sel.appendChild(opt);
  });
}

// ---- Init ----

async function init() {
  populateDrinkTypeSelect();
  buildFilterChips();
  wireEvents();
  loadConfig();

  const { owner, repo, pat } = state.config;
  if (!owner || !repo || !pat) {
    openSettings();
    document.getElementById('loading-state').classList.add('hidden');
    document.getElementById('empty-state').classList.remove('hidden');
    return;
  }

  document.getElementById('loading-state').classList.remove('hidden');
  try {
    state.allBrews = await fetchBrews();
    populateDataLists();
    renderBrewList();
  } catch (err) {
    document.getElementById('loading-state').classList.add('hidden');
    document.getElementById('empty-state').classList.remove('hidden');
    document.getElementById('empty-state').querySelector('p').textContent =
      `Could not load brews: ${err.message}\nCheck settings.`;
  } finally {
    document.getElementById('loading-state').classList.add('hidden');
  }
}

document.addEventListener('DOMContentLoaded', init);
