// ---- CONFIGURATION ----
const BASE = 'https://kitsu.io/api/edge';
const headers = {
  Accept: 'application/vnd.api+json',
  'Content-Type': 'application/vnd.api+json'
};

// ---- STATE ----
const state = {
  q: '',
  type: 'anime',
  limit: 20,
  offset: 0,
  items: [],
  showingLibrary: false,
  filterStatus: ''
};

// ---- DOM ----
const els = {
  form: document.getElementById('search-form'),
  input: document.getElementById('search-input'),
  typeSelect: document.getElementById('type-select'),
  genreFilter: document.getElementById('genre-filter'),
  clearBtn: document.getElementById('clear-filters'),

  prev: document.getElementById('prev-btn'),
  next: document.getElementById('next-btn'),

  results: document.getElementById('results'),
  modal: document.getElementById('modal'),
  modalClose: document.getElementById('modal-close'),
  modalBody: document.getElementById('modal-body'),

  toggleLibraryBtn: document.getElementById('toggle-library'),
  statusFilter: document.getElementById('status-filter'),

  themeToggle: document.getElementById('theme-toggle'),
  gridBtn: document.getElementById('grid-view'),
  listBtn: document.getElementById('list-view')
};

// ---- CACHE ----
const apiCache = new Map();
let libraryCache = loadLibrary();

// ---- HELPERS ----
const on = (el, event, handler) => el.addEventListener(event, handler);

const debounce = (fn, delay = 350) => {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), delay);
  };
};

const fetchData = async endpoint => {
  if (apiCache.has(endpoint)) return apiCache.get(endpoint);
  const res = await fetch(`${BASE}/${endpoint}`, { headers });
  if (!res.ok) throw new Error(res.status);
  const json = await res.json();
  apiCache.set(endpoint, json);
  return json;
};

function loadLibrary() {
  try {
    return JSON.parse(localStorage.getItem('library')) || {};
  } catch {
    return {};
  }
}
const saveLibrary = () =>
  localStorage.setItem('library', JSON.stringify(libraryCache));

const getTitle = a =>
  a.titles?.en || a.titles?.en_jp || a.slug || 'Untitled';

const getPoster = (a, size = 'small') =>
  a.posterImage?.[size] || a.coverImage?.[size] || '';

const setPager = hasNext => {
  els.prev.disabled = state.offset === 0;
  els.next.disabled = !hasNext;
};

const showError = msg => {
  els.results.innerHTML = `<p class="meta">${msg}</p>`;
};

// ---- LIBRARY ----
function updateLibrary(id, status) {
  status ? (libraryCache[id] = status) : delete libraryCache[id];
  saveLibrary();
}

function buildActions(id, rerenderModal = false) {
  const wrap = document.createElement('div');
  wrap.className = 'actions';

  ['Planning', 'Current', 'Finished'].forEach(s => {
    const btn = document.createElement('button');
    btn.className = 'action-btn';
    btn.textContent = s;

    if (libraryCache[id] === s) btn.classList.add('active');

    btn.onclick = () => {
      updateLibrary(id, libraryCache[id] === s ? '' : s);

      // update card list
      refresh();

      // update modal buttons
      if (rerenderModal) {
        wrap.replaceWith(buildActions(id, true));
      }
    };

    wrap.appendChild(btn);
  });

  return wrap;
}


// ---- UI ----
function createCard(it, savedStatus = '') {
  const a = it.attributes || {};
  const card = document.createElement('article');
  card.className = 'card';

  const img = document.createElement('img');
  img.className = 'poster';
  img.src = getPoster(a);
  img.alt = getTitle(a);
  img.loading = 'lazy';
  img.onclick = () => openDetail(it.id);

  const body = document.createElement('div');
  body.className = 'card-body';

  const title = document.createElement('h3');
  title.className = 'title';
  title.textContent = getTitle(a);

  const meta = document.createElement('p');
  meta.className = 'meta';
  meta.textContent = [
    a.showType,
    a.status,
    a.averageRating && `Rating ${a.averageRating}`,
    savedStatus && `Saved: ${savedStatus}`
  ].filter(Boolean).join(' • ');

  body.append(title, meta, buildActions(it.id));
  card.append(img, body);

  return card;
}

function render(items, savedMap = {}) {
  els.results.innerHTML = '';
  if (!items.length) {
    showError('No results.');
    return;
  }
  const frag = document.createDocumentFragment();
  items.forEach(it => frag.appendChild(createCard(it, savedMap[it.id])));
  els.results.appendChild(frag);
}

function refresh() {
  state.showingLibrary ? renderLibrary() : render(state.items);
}

// ---- SEARCH ----
const search = debounce(async () => {
  els.results.innerHTML = '<div class="skeleton"></div>'.repeat(8);
  try {
    const params = new URLSearchParams({
      'page[limit]': state.limit,
      'page[offset]': state.offset,
      sort: 'popularityRank'
    });
    if (state.q) params.append('filter[text]', state.q);
    if (els.genreFilter.value)
      params.append('filter[categories]', els.genreFilter.value);

    const json = await fetchData(`${state.type}?${params}`);
    state.items = json.data || [];
    state.showingLibrary = false;

    render(state.items);
    setPager(json.links?.next);
  } catch {
    showError('Failed to load data.');
  }
}, 300);

// ---- LIBRARY VIEW ----
function renderLibrary() {
  const ids = Object.keys(libraryCache).filter(
    id => !state.filterStatus || libraryCache[id] === state.filterStatus
  );
  if (!ids.length) {
    showError('Your library is empty.');
    return;
  }
  Promise.all(ids.map(id => fetchData(`${state.type}/${id}`)))
    .then(res => render(res.map(r => r.data), libraryCache))
    .catch(() => showError('Error.'));
}

// ---- MODAL ----
async function openDetail(id) {
  els.modal.classList.remove('hidden');
  els.modalBody.innerHTML = `<p class="meta">Loading...</p>`;
  try {
    const { data } = await fetchData(`${state.type}/${id}`);
    const a = data.attributes || {};
    els.modalBody.innerHTML = `
      <h2>${getTitle(a)}</h2>
      <div class="modal-body-grid">
        ${getPoster(a, 'large') ? `<img src="${getPoster(a, 'large')}" class="modal-poster">` : ''}
        <div>
          <p class="meta">
            Rating: ${a.averageRating || '—'} • Episodes: ${a.episodeCount ?? '—'}
          </p>
          <p class="meta">
            ${a.startDate || '—'} — ${a.endDate || '—'}
          </p>
          <div class="synopsis">${a.synopsis || 'No synopsis available.'}</div>
        </div>
      </div>
    `;
    els.modalBody.appendChild(buildActions(id, true));
  } catch {
    els.modalBody.innerHTML = `<p class="meta">Failed to load detail.</p>`;
  }
}

const closeModal = () => {
  els.modal.classList.add('hidden');
  els.modalBody.innerHTML = '';
};

// ---- THEME & VIEW ----
function setupTheme() {
  const light = localStorage.getItem('theme') === 'light';
  document.documentElement.classList.toggle('light', light);
  els.themeToggle.textContent = light ? '☀️' : '🌙';
  on(els.themeToggle, 'click', () => {
    document.documentElement.classList.toggle('light');
    const l = document.documentElement.classList.contains('light');
    els.themeToggle.textContent = l ? '☀️' : '🌙';
    localStorage.setItem('theme', l ? 'light' : 'dark');
  });
}

function setupView() {
  const view = localStorage.getItem('view') || 'grid';
  els.results.className = view;
  on(els.gridBtn, 'click', () => {
    els.results.className = 'grid';
    localStorage.setItem('view', 'grid');
  });
  on(els.listBtn, 'click', () => {
    els.results.className = 'list';
    localStorage.setItem('view', 'list');
  });
}
// ---- INIT ----
function init() {
  on(els.form, 'submit', e => {
    e.preventDefault();
    state.q = els.input.value.trim();
    state.type = els.typeSelect.value;
    state.offset = 0;
    search();
  });

  on(els.typeSelect, 'change', () => {
    state.type = els.typeSelect.value;
    state.offset = 0;
    search();
  });

  on(els.genreFilter, 'change', () => {
    state.offset = 0;
    search();
  });

  on(els.clearBtn, 'click', () => {
    els.input.value = '';
    els.genreFilter.value = '';
    state.q = '';
    state.offset = 0;
    search();
  });

  on(els.prev, 'click', () => {
    if (state.offset > 0) {
      state.offset -= state.limit;
      search();
    }
  });

  on(els.next, 'click', () => {
    state.offset += state.limit;
    search();
  });

  on(els.toggleLibraryBtn, 'click', () => {
    state.showingLibrary = !state.showingLibrary;
    refresh();
    els.toggleLibraryBtn.textContent = state.showingLibrary
      ? 'Back to Search'
      : 'Show Library';
  });

  on(els.statusFilter, 'change', () => {
    state.filterStatus = els.statusFilter.value;
    if (state.showingLibrary) renderLibrary();
  });

  on(els.modalClose, 'click', closeModal);
  on(window, 'keydown', e => e.key === 'Escape' && closeModal());

  setupTheme();
  setupView();
  search();
}

init();
