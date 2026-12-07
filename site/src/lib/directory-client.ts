import MiniSearch from 'minisearch';

declare global {
  interface Window {
    __AWESOME_IME_BASE__?: string;
  }
}

const baseUrl = (window.__AWESOME_IME_BASE__ || '/').replace(/\/$/, '');

const tokenize = (str: string): string[] => {
  const tokens: string[] = [];
  const lower = str.toLowerCase();
  for (const match of lower.matchAll(/[a-z0-9][a-z0-9+#._-]*/g)) {
    tokens.push(match[0]);
  }
  for (const match of lower.matchAll(/[\u4e00-\u9fff]+/g)) {
    const seg = match[0];
    if (seg.length === 1) {
      tokens.push(seg);
    } else {
      for (let i = 0; i < seg.length; i++) {
        tokens.push(seg[i]);
        if (i + 1 < seg.length) tokens.push(seg.slice(i, i + 2));
      }
    }
  }
  return tokens;
};

const searchInput = document.getElementById('search-input') as HTMLInputElement | null;
const semanticToggle = document.getElementById('semantic-toggle') as HTMLInputElement | null;
const semanticStatus = document.getElementById('semantic-status');
const cardsContainer = document.getElementById('cards-container');
const emptyState = document.getElementById('empty-state');
const resultsSummary = document.getElementById('results-summary');
const filterLang = document.getElementById('filter-language') as HTMLSelectElement | null;
const filterPlatform = document.getElementById('filter-platform') as HTMLSelectElement | null;
const filterScheme = document.getElementById('filter-scheme') as HTMLSelectElement | null;
const resetBtn = document.getElementById('reset-filters');
const viewGridBtn = document.getElementById('view-grid');
const viewListBtn = document.getElementById('view-list');
const catButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.cat-btn'));
const quickQueryButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.quick-query-btn'));

const allCards = Array.from(document.querySelectorAll<HTMLElement>('.resource-card'));
const cardBySlug = new Map<string, HTMLElement>(
  allCards.map((el) => [el.dataset.slug || '', el])
);
const defaultOrder = allCards.map((el) => el.dataset.slug || '');

let miniSearch: MiniSearch | null = null;
let worker: Worker | null = null;
let semanticReady = false;
let semanticRequestId = 0;
let semanticRanking = new Map<string, number>();

const state = {
  q: '',
  cat: 'all',
  lang: 'all',
  platform: 'all',
  scheme: 'all',
  semantic: false,
};

function readUrlState() {
  const params = new URLSearchParams(window.location.search);
  state.q = params.get('q') || '';
  state.cat = params.get('cat') || 'all';
  state.lang = params.get('lang') || 'all';
  state.platform = params.get('platform') || 'all';
  state.scheme = params.get('scheme') || 'all';

  if (searchInput) searchInput.value = state.q;
  if (filterLang) filterLang.value = state.lang;
  if (filterPlatform) filterPlatform.value = state.platform;
  if (filterScheme) filterScheme.value = state.scheme;
  updateCategoryButtons();
}

function writeUrlState() {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set('q', state.q.trim());
  if (state.cat !== 'all') params.set('cat', state.cat);
  if (state.lang !== 'all') params.set('lang', state.lang);
  if (state.platform !== 'all') params.set('platform', state.platform);
  if (state.scheme !== 'all') params.set('scheme', state.scheme);
  const query = params.toString();
  const nextUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}

function updateCategoryButtons() {
  for (const btn of catButtons) {
    const active = btn.dataset.cat === state.cat;
    btn.classList.toggle('bg-slate-900', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('dark:bg-sky-500/20', active);
    btn.classList.toggle('dark:text-sky-300', active);
    btn.classList.toggle('font-medium', active);
    btn.classList.toggle('text-slate-700', !active);
    btn.classList.toggle('dark:text-slate-300', !active);
  }
}

function matchesFacets(card: HTMLElement): boolean {
  if (state.cat !== 'all' && card.dataset.category !== state.cat) return false;
  if (state.lang !== 'all') {
    const langs = (card.dataset.languages || '').split('|');
    if (!langs.includes(state.lang)) return false;
  }
  if (state.platform !== 'all') {
    const plats = (card.dataset.platforms || '').split('|');
    if (!plats.includes(state.platform)) return false;
  }
  if (state.scheme !== 'all') {
    const schemes = (card.dataset.schemes || '').split('|');
    if (!schemes.includes(state.scheme)) return false;
  }
  return true;
}

function render() {
  const query = state.q.trim();
  let orderedSlugs: string[] = defaultOrder;

  if (query) {
    const kwRanks = new Map<string, number>();
    if (miniSearch) {
      const kwResults = miniSearch.search(query, {
        boost: { name: 5, facets: 3, aliases: 3, categoryTitle: 2, summary: 2, description: 1 },
        prefix: true,
        fuzzy: 0.2,
      });
      kwResults.forEach((r, idx) => kwRanks.set(String(r.id), idx + 1));
    } else {
      // Lightweight DOM fallback before index finishes loading
      const qLower = query.toLowerCase();
      let rank = 1;
      for (const slug of defaultOrder) {
        const text = (cardBySlug.get(slug)?.textContent || '').toLowerCase();
        if (text.includes(qLower)) kwRanks.set(slug, rank++);
      }
    }

    const rrfK = 60;
    const fused = new Map<string, number>();
    for (const [slug, rank] of kwRanks.entries()) {
      fused.set(slug, (fused.get(slug) || 0) + 1 / (rrfK + rank));
    }
    if (state.semantic && semanticReady) {
      for (const [slug, rank] of semanticRanking.entries()) {
        fused.set(slug, (fused.get(slug) || 0) + 1 / (rrfK + rank));
      }
    }

    orderedSlugs = Array.from(fused.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([slug]) => slug);
  }

  const visibleSet = new Set<string>();
  const orderedVisible: HTMLElement[] = [];

  for (const slug of orderedSlugs) {
    const card = cardBySlug.get(slug);
    if (!card) continue;
    if (matchesFacets(card)) {
      visibleSet.add(slug);
      orderedVisible.push(card);
    }
  }

  for (const card of allCards) {
    const slug = card.dataset.slug || '';
    card.classList.toggle('hidden', !visibleSet.has(slug));
  }

  if (cardsContainer) {
    for (const card of orderedVisible) {
      cardsContainer.appendChild(card);
    }
  }

  if (emptyState) {
    emptyState.classList.toggle('hidden', orderedVisible.length > 0);
  }

  if (resultsSummary) {
    const modeLabel =
      query && state.semantic && semanticReady ? ' (Hybrid Keyword + Semantic)' : '';
    resultsSummary.innerHTML = `Showing <span class="font-semibold text-slate-900 dark:text-white">${orderedVisible.length}</span> of ${allCards.length} resources${modeLabel}`;
  }
}

function triggerSemanticQuery() {
  if (!state.semantic || !semanticReady || !worker) return;
  const query = state.q.trim();
  if (!query) {
    semanticRanking.clear();
    render();
    return;
  }
  const requestId = ++semanticRequestId;
  worker.postMessage({ type: 'query', query, requestId });
}

function initSemanticWorker() {
  if (worker) {
    worker.postMessage({ type: 'init', vectorsUrl: `${baseUrl}/search/vectors.json` });
    return;
  }
  worker = new Worker(new URL('./semantic-worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (event: MessageEvent) => {
    const msg = event.data;
    if (msg.type === 'status') {
      if (semanticStatus) semanticStatus.textContent = msg.message || '';
      if (msg.status === 'ready') {
        semanticReady = true;
        triggerSemanticQuery();
      } else if (msg.status === 'unavailable' || msg.status === 'error') {
        semanticReady = false;
      }
    } else if (msg.type === 'results' && msg.requestId === semanticRequestId) {
      semanticRanking = new Map();
      (msg.results as Array<{ slug: string; score: number }>).forEach((r, idx) => {
        semanticRanking.set(r.slug, idx + 1);
      });
      render();
    }
  });
  worker.postMessage({ type: 'init', vectorsUrl: `${baseUrl}/search/vectors.json` });
}

async function loadKeywordIndex() {
  try {
    const res = await fetch(`${baseUrl}/search/minisearch.json`);
    if (!res.ok) return;
    const raw = await res.text();
    miniSearch = MiniSearch.loadJSON(raw, {
      fields: ['name', 'facets', 'aliases', 'categoryTitle', 'summary', 'description'],
      storeFields: ['slug', 'name', 'category'],
      tokenize,
    });
    if (state.q.trim()) render();
  } catch {
    // Fallback to DOM search silently
  }
}

// Event bindings
let debounceTimer: number | undefined;
searchInput?.addEventListener('input', () => {
  state.q = searchInput.value;
  writeUrlState();
  render();
  if (state.semantic && semanticReady) {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(triggerSemanticQuery, 180);
  }
});

semanticToggle?.addEventListener('change', () => {
  state.semantic = semanticToggle.checked;
  if (state.semantic) {
    initSemanticWorker();
  } else {
    semanticRanking.clear();
    if (semanticStatus) semanticStatus.textContent = '';
    render();
  }
});

catButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.cat = btn.dataset.cat || 'all';
    updateCategoryButtons();
    writeUrlState();
    render();
  });
});

filterLang?.addEventListener('change', () => {
  state.lang = filterLang.value;
  writeUrlState();
  render();
});

filterPlatform?.addEventListener('change', () => {
  state.platform = filterPlatform.value;
  writeUrlState();
  render();
});

filterScheme?.addEventListener('change', () => {
  state.scheme = filterScheme.value;
  writeUrlState();
  render();
});

resetBtn?.addEventListener('click', () => {
  state.q = '';
  state.cat = 'all';
  state.lang = 'all';
  state.platform = 'all';
  state.scheme = 'all';
  if (searchInput) searchInput.value = '';
  if (filterLang) filterLang.value = 'all';
  if (filterPlatform) filterPlatform.value = 'all';
  if (filterScheme) filterScheme.value = 'all';
  semanticRanking.clear();
  updateCategoryButtons();
  writeUrlState();
  render();
});

quickQueryButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const q = btn.dataset.quickQuery || '';
    state.q = q;
    if (searchInput) {
      searchInput.value = q;
      searchInput.focus();
    }
    writeUrlState();
    render();
    triggerSemanticQuery();
  });
});

function setViewMode(mode: 'grid' | 'list') {
  const isList = mode === 'list';
  cardsContainer?.classList.toggle('list-mode', isList);
  viewGridBtn?.classList.toggle('bg-slate-900', !isList);
  viewGridBtn?.classList.toggle('text-white', !isList);
  viewGridBtn?.classList.toggle('dark:bg-slate-700', !isList);
  viewListBtn?.classList.toggle('bg-slate-900', isList);
  viewListBtn?.classList.toggle('text-white', isList);
  viewListBtn?.classList.toggle('dark:bg-slate-700', isList);
}

viewGridBtn?.addEventListener('click', () => setViewMode('grid'));
viewListBtn?.addEventListener('click', () => setViewMode('list'));

// Keyboard shortcut: `/` focuses search
window.addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement !== searchInput && !(document.activeElement instanceof HTMLInputElement)) {
    e.preventDefault();
    searchInput?.focus();
  }
});

readUrlState();
render();
loadKeywordIndex();
