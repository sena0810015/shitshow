const BASE = 'https://kitsu.io/api/edge';
const headers = {
  Accept: 'application/vnd.api+json',
  'Content-Type': 'application/vnd.api+json',
};

const state = {
  q: '',
  limit: 20,
  offset: 0,
  items: [],
  loading: false,
  showingLibrary: false,
  filterStatus: '',
};

const els = {
  form: document.getElementById('search-form'),
  input: document.getElementById('search-input'),
  prev: document.getElementById('prev-btn'),
  next: document.getElementById('next-btn'),
  results: document.getElementById('results'),
  modal: document.getElementById('modal'),
  modalClose: document.getElementById('modal-close'),
  modalBody: document.getElementById('modal-body'),
  showLibrary: document.getElementById('show-library'),
  statusFilter: document.getElementById('status-filter'),
};

init();

function init() {
  els.form.addEventListener('submit', (e) => {
    e.preventDefault();
    state.q = els.input.value.trim();
    state.offset = 0;
    state.showingLibrary = false;
    search();
  });

  els.prev.addEventListener('click', () => {
    if (state.offset === 0) return;
    state.offset = Math.max(0, state.offset - state.limit);
    search();
  });
  els.next.addEventListener('click', () => {
    state.offset += state.limit;
    search();
  });

  els.showLibrary.addEventListener('click', () => {
    state.showingLibrary = true;
    renderLibrary();
  });

  els.statusFilter.addEventListener('change', () => {
    state.filterStatus = els.statusFilter.value;
    if (state.showingLibrary) renderLibrary();
  });

  els.modalClose.addEventListener('click', closeModal);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  search(); // initial popular load
}

async function search() {
  state.loading = true;
  renderLoading();
  try {
    const url = new URL(`${BASE}/anime`);
    if (state.q) url.searchParams.set('filter[text]', state.q);
    url.searchParams.set('page[limit]', String(state.limit));
    url.searchParams.set('page[offset]', String(state.offset));
    url.searchParams.set('sort', 'popularityRank');

    const res = await fetch(url.toString(), { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    state.items = json.data || [];
    state.showingLibrary = false;
    renderResults();
  } catch (err) {
    renderError(err.message);
  } finally {
    state.loading = false;
    els.prev.disabled = state.offset === 0;
  }
}

function renderLoading() {
  els.results.innerHTML = '';
  const count = 8;
  for (let i = 0; i < count; i++) {
    const sk = document.createElement('div');
    sk.className = 'skeleton';
    els.results.appendChild(sk);
  }
}

function renderError(msg) {
  els.results.innerHTML = `<div class="card"><div class="card-body"><p class="meta">Error: ${msg}</p></div></div>`;
}

function renderResults() {
  els.results.innerHTML = '';
  if (state.items.length === 0) {
    els.results.innerHTML = `<div class="card"><div class="card-body"><p class="meta">No results.</p></div></div>`;
    return;
  }

  for (const it of state.items) {
    const a = it.attributes || {};
    const title = a.titles?.en || a.titles?.en_jp || a.slug || 'Untitled';
    const poster = a.posterImage?.small || a.coverImage?.small || '';
    const showType = a.showType || '';
    const status = a.status || '';
    const rating = a.averageRating || '';
    const id = it.id;

    const card = document.createElement('article');
    card.className = 'card';

    const img = document.createElement('img');
    img.className = 'poster';
    img.src = poster;
    img.alt = title;
    img.loading = 'lazy';
    img.addEventListener('click', () => openDetail(id));

    const body = document.createElement('div');
    body.className = 'card-body';

    const h = document.createElement('h3');
    h.className = 'title';
    h.textContent = title;

    const meta = document.createElement('p');
    meta.className = 'meta';
    meta.textContent = [showType, status, rating ? `Rating ${rating}` : ''].filter(Boolean).join(' • ');

    const actions = buildActions(id, title);

    body.appendChild(h);
    body.appendChild(meta);
    body.appendChild(actions);

    card.appendChild(img);
    card.appendChild(body);
    els.results.appendChild(card);
  }
}

function buildActions(animeId, title) {
  const wrap = document.createElement('div');
  wrap.className = 'actions';

  const statuses = ['planning', 'current', 'completed'];
  const current = getLibrary()[animeId] || '';

  for (const s of statuses) {
    const btn = document.createElement('button');
    btn.className = 'action-btn' + (current === s ? ' active' : '');
    btn.textContent = s;
    btn.addEventListener('click', () => {
      updateLibrary(animeId, s, title);
      refreshCard(animeId);
    });
    wrap.appendChild(btn);
  }

  const rm = document.createElement('button');
  rm.className = 'action-btn';
  rm.textContent = 'remove';
  rm.addEventListener('click', () => {
    updateLibrary(animeId, '', title);
    refreshCard(animeId);
  });
  wrap.appendChild(rm);

  return wrap;
}

function refreshCard(animeId) {
  // Re-render results to update active buttons; simple approach for clarity
  if (state.showingLibrary) renderLibrary();
  else renderResults();
}

function getLibrary() {
  try {
    return JSON.parse(localStorage.getItem('library') || '{}');
  } catch {
    return {};
  }
}

function updateLibrary(animeId, status, title) {
  const lib = getLibrary();
  if (status) lib[animeId] = status;
  else delete lib[animeId];
  localStorage.setItem('library', JSON.stringify(lib));
}

async function openDetail(id) {
  try {
    const res = await fetch(`${BASE}/anime/${id}`, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const item = json.data;
    showModal(item);
  } catch (err) {
    showModal({ error: err.message });
  }
}

function showModal(item) {
  els.modal.classList.remove('hidden');
  if (item?.error) {
    els.modalBody.innerHTML = `<div class="card-body"><p class="meta">Error: ${item.error}</p></div>`;
    return;
  }

  const a = item.attributes || {};
  const title = a.titles?.en || a.titles?.en_jp || a.slug || 'Untitled';
  const poster = a.posterImage?.large || a.coverImage?.large || '';
  const rating = a.averageRating || '—';
  const episodes = a.episodeCount ?? '—';
  const status = a.status || '—';
  const startDate = a.startDate || '—';
  const endDate = a.endDate || '—';

  els.modalBody.innerHTML = `
    <h2 id="modal-title" class="title" style="font-size:1.4rem">${title}</h2>
    <div class="modal-body-grid">
      <div>${poster ? `<img src="${poster}" alt="${title}" class="modal-poster" />` : ''}</div>
      <div>
        <p class="meta">Rating: ${rating} • Episodes: ${episodes} • Status: ${status}</p>
        <p class="meta">Aired: ${startDate} — ${endDate}</p>
        <div class="synopsis">${(a.synopsis || '').trim() || 'No synopsis available.'}</div>
        <div style="margin-top:.6rem;">
          <span class="badge">${a.showType || '—'}</span>
          ${Array.isArray(a.abbreviatedTitles) ? a.abbreviatedTitles.slice(0, 4).map(t => `<span class="badge">${t}</span>`).join('') : ''}
        </div>
      </div>
    </div>
    <div class="actions" style="margin-top:1rem">${buildActions(item.id, title).outerHTML}</div>
  `;
}

function closeModal() {
  els.modal.classList.add('hidden');
  els.modalBody.innerHTML = '';
}

function renderLibrary() {
  const lib = getLibrary();
  const ids = Object.keys(lib).filter(id => lib[id] && (!state.filterStatus || lib[id] === state.filterStatus));
  if (ids.length === 0) {
    els.results.innerHTML = `<div class="card"><div class="card-body"><p class="meta">Your library is empty.</p></div></div>`;
    return;
  }

  els.results.innerHTML = '';
  // Render minimal cards using cached status; fetch titles lazily
  ids.forEach(async (id) => {
    // Create placeholder card
    const card = document.createElement('article');
    card.className = 'card';
    const skeleton = document.createElement('div');
    skeleton.className = 'skeleton';
    card.appendChild(skeleton);
    els.results.appendChild(card);

    try {
      const res = await fetch(`${BASE}/anime/${id}`, { headers });
      const json = await res.json();
      const it = json.data;
      const a = it.attributes || {};
      const title = a.titles?.en || a.titles?.en_jp || a.slug || 'Untitled';
      const poster = a.posterImage?.small || a.coverImage?.small || '';
      const showType = a.showType || '';
      const status = a.status || '';
      const rating = a.averageRating || '';

      card.innerHTML = '';
      const img = document.createElement('img');
      img.className = 'poster';
      img.src = poster;
      img.alt = title;
      img.loading = 'lazy';
      img.addEventListener('click', () => openDetail(id));

      const body = document.createElement('div');
      body.className = 'card-body';
      const h = document.createElement('h3');
      h.className = 'title';
      h.textContent = title;
      const meta = document.createElement('p');
      meta.className = 'meta';
      meta.textContent = [showType, status, rating ? `Rating ${rating}` : '', `Saved: ${lib[id]}`].filter(Boolean).join(' • ');
      const actions = buildActions(id, title);

      body.appendChild(h);
      body.appendChild(meta);
      body.appendChild(actions);

      card.appendChild(img);
      card.appendChild(body);
    } catch {
      card.innerHTML = `<div class="card-body"><p class="meta">Failed to load item ${id}.</p></div>`;
    }
  });
}
