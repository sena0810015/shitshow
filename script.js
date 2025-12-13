//----CONFIGURAGION---------
const BASE = 'https://kitsu.io/api/edge';
const headers = {
  Accept: 'application/vnd.api+json',
  'Content-Type': 'application/vnd.api+json'
};

// -------STATE------------
const state = {
  q: '',
  type: 'anime',
  limit: 20,
  offset: 0,
  items: [],
  showingLibrary: false,
  filterStatus: ''
};

// ----------------DOM------------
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

// ----------------CACHE------------
const apiCache = new Map();
let libraryCache = loadLibrary();

// -------------HELPER------------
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

// ---------------LIBRARY---------------
function updateLibrary(id, status) {
  status ? (libraryCache[id] = status) : delete libraryCache[id];
  saveLibrary();
}

function buildActions(id) {
  const wrap = document.createElement('div');
  wrap.className = 'actions';

  ['Planning', 'Current', 'Finished'].forEach(s => {
    const btn = document.createElement('button');
    btn.className = `action-btn${libraryCache[id] === s ? ' active' : ''}`;
    btn.textContent = s;
    btn.onclick = () => {
      updateLibrary(id, libraryCache[id] === s ? '' : s);
      refresh();
    };
    wrap.appendChild(btn);
  });

  return wrap;
}

// -------------------UI--------------------
function createCard(it, savedStatus = '') {
  const a = it.attributes || {};
  const card = document.createElement('article');
  card.className = 'card';

  card.innerHTML = `
    <img class="poster" src="${getPoster(a)}" alt="${getTitle(a)}" loading="lazy">
    <div class="card-body">
      <h3 class="title">${getTitle(a)}</h3>
      <p class="meta">
        ${[
          a.showType,
          a.status,
          a.averageRating && `Rating ${a.averageRating}`,
          savedStatus && `Saved: ${savedStatus}`
        ].filter(Boolean).join(' • ')}
      </p>
    </div>
  `;

  card.querySelector('.poster').onclick = () => openDetail(it.id);
  card.querySelector('.card-body').append(buildActions(it.id));
  return card;
}

function render(items, savedMap = {}) {
  els.results.innerHTML = '';
  if (!items.length) {
    els.results.innerHTML = `<p class="meta">No results.</p>`;
    return;
  }

  const frag = document.createDocumentFragment();
  items.forEach(it => frag.appendChild(createCard(it, savedMap[it.id])));
  els.results.appendChild(frag);
}

function refresh() {
  state.showingLibrary ? renderLibrary() : render(state.items);
}

// ------------------SEACRCH------------------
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
    els.results.innerHTML = `<p class="meta">Failed to load data.</p>`;
  }
}, 300);

// ---------------LIBRARY VIEW-----------------
function renderLibrary() {
  const ids = Object.keys(libraryCache).filter(
    id => !state.filterStatus || libraryCache[id] === state.filterStatus
  );

  if (!ids.length) {
    els.results.innerHTML = `<p class="meta">Your library is empty.</p>`;
    return;
  }

  Promise.all(ids.map(id => fetchData(`${state.type}/${id}`)))
    .then(res => render(res.map(r => r.data), libraryCache))
    .catch(() => (els.results.innerHTML = `<p class="meta">Error.</p>`));
}

// ----------------MODAL--------------------
async function openDetail(id) {
  els.modal.classList.remove('hidden');
  els.modalBody.innerHTML = '<p class="meta">Loading...</p>';

  try {
    const { data } = await fetchData(`${state.type}/${id}`);
    const a = data.attributes || {};

    els.modalBody.innerHTML = `
      <h2 id="modal-title">${getTitle(a)}</h2>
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
      <div class="actions">${buildActions(id).outerHTML}</div>
    `;
  } catch {
    els.modalBody.innerHTML = `<p class="meta">Failed to load detail.</p>`;
  }
}

const closeModal = () => {
  els.modal.classList.add('hidden');
  els.modalBody.innerHTML = '';
};

// --------------INIT -----------
function init() {
  els.form.onsubmit = e => {
    e.preventDefault();
    state.q = els.input.value.trim();
    state.type = els.typeSelect.value;
    state.offset = 0;
    search();
  };

  //Auto-search when type changes
  els.typeSelect.onchange = () => {
    state.type = els.typeSelect.value;
    state.offset = 0;
    search();
  };

  //Auto-search when genre changes
  els.genreFilter.onchange = () => {
    state.offset = 0;
    search();
  };

  els.clearBtn.onclick = () => {
    els.input.value = '';
    els.genreFilter.value = '';
    state.q = '';
    state.offset = 0;
    search();
  };

  els.prev.onclick = () => {
    if (state.offset > 0) {
      state.offset -= state.limit;
      search();
    }
  };

  els.next.onclick = () => {
    state.offset += state.limit;
    search();
  };

  els.toggleLibraryBtn.onclick = () => {
    state.showingLibrary = !state.showingLibrary;
    refresh();
    els.toggleLibraryBtn.textContent = state.showingLibrary
      ? 'Back to Search'
      : 'Show Library';
  };

  els.statusFilter.onchange = () => {
    state.filterStatus = els.statusFilter.value;
    state.showingLibrary && renderLibrary();
  };

  els.modalClose.onclick = closeModal;
  window.onkeydown = e => e.key === 'Escape' && closeModal();

    // Theme
  const light = localStorage.getItem('theme') === 'light';
  document.documentElement.classList.toggle('light', light);
  els.themeToggle.textContent = light ? '☀️' : '🌙';
  els.themeToggle.onclick = () => {
    document.documentElement.classList.toggle('light');
    const l = document.documentElement.classList.contains('light');
    els.themeToggle.textContent = l ? '☀️' : '🌙';
    localStorage.setItem('theme', l ? 'light' : 'dark');
  };

  // View
  const view = localStorage.getItem('view') || 'grid';
  els.results.className = view;
  els.gridBtn.onclick = () => {
    els.results.className = 'grid';
    localStorage.setItem('view', 'grid');
  };
  els.listBtn.onclick = () => {
    els.results.className = 'list';
    localStorage.setItem('view', 'list');
  };

  // Initial search
  search();
}

init();
