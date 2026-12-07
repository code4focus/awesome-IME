import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import MiniSearch from 'minisearch';
import { loadAllData } from './sync-readme.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const SYNONYMS_PATH = path.join(ROOT_DIR, 'data/synonyms.yaml');
const PUBLIC_SEARCH_DIR = path.resolve(__dirname, '../public/search');
const GENERATED_DIR = path.resolve(__dirname, '../src/generated');

const MODEL_ID = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';

fs.mkdirSync(PUBLIC_SEARCH_DIR, { recursive: true });
fs.mkdirSync(GENERATED_DIR, { recursive: true });

const { categories, entries } = loadAllData();
const categoryMap = new Map(categories.map((c) => [c.id, c]));

const synonymConfig = fs.existsSync(SYNONYMS_PATH)
  ? yaml.load(fs.readFileSync(SYNONYMS_PATH, 'utf8'))
  : { groups: [] };

function expandAliases(text) {
  const lower = text.toLowerCase();
  const matched = new Set();
  for (const group of synonymConfig.groups || []) {
    const terms = [group.canonical, ...(group.aliases || [])];
    if (terms.some((t) => lower.includes(String(t).toLowerCase()))) {
      for (const t of terms) matched.add(String(t));
    }
  }
  return Array.from(matched).join(' ');
}

const docs = entries.map((entry) => {
  const cat = categoryMap.get(entry.category);
  const facetText = [
    ...(entry.facets?.languages || []),
    ...(entry.facets?.platforms || []),
    ...(entry.facets?.schemes || []),
    ...(entry.facets?.keywords || []),
    entry.facets?.layer || '',
  ].join(' ');

  const baseText = [
    entry.name,
    entry.slug,
    cat?.title || '',
    entry.summary,
    entry.description || '',
    facetText,
  ].join(' ');

  const aliases = expandAliases(baseText);

  return {
    id: entry.slug,
    slug: entry.slug,
    name: entry.name,
    category: entry.category,
    categoryTitle: cat?.title || entry.category,
    summary: entry.summary,
    description: (entry.description || '').trim(),
    facets: facetText,
    aliases,
    languages: entry.facets?.languages || [],
    platforms: entry.facets?.platforms || [],
    schemes: entry.facets?.schemes || [],
    source_lang: entry.source_lang || 'en',
  };
});

// 1. Build MiniSearch index (supports both English tokens and CJK characters)
const tokenize = (str) => {
  const tokens = [];
  const lower = str.toLowerCase();
  // Latin / alphanumeric / hyphenated tokens
  for (const match of lower.matchAll(/[a-z0-9][a-z0-9+#._-]*/g)) {
    tokens.push(match[0]);
  }
  // CJK unigrams and bigrams for instant Chinese recall without a heavy dictionary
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

const miniSearch = new MiniSearch({
  fields: ['name', 'facets', 'aliases', 'categoryTitle', 'summary', 'description'],
  storeFields: ['slug', 'name', 'category'],
  tokenize,
  searchOptions: {
    boost: { name: 5, facets: 3, aliases: 3, categoryTitle: 2, summary: 2, description: 1 },
    prefix: true,
    fuzzy: 0.2,
  },
});

miniSearch.addAll(docs);
fs.writeFileSync(
  path.join(PUBLIC_SEARCH_DIR, 'minisearch.json'),
  JSON.stringify(miniSearch.toJSON()),
  'utf8'
);

// 2. Compute embeddings (Transformers.js multilingual MiniLM when available, TF-IDF fallback if offline)
function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

function quantizeInt8(vec) {
  let maxAbs = 0;
  for (let i = 0; i < vec.length; i++) {
    const a = Math.abs(vec[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const scale = maxAbs > 0 ? maxAbs / 127 : 1;
  const q = new Array(vec.length);
  for (let i = 0; i < vec.length; i++) {
    q[i] = Math.max(-127, Math.min(127, Math.round(vec[i] / scale)));
  }
  return { scale: Number(scale.toFixed(6)), values: q };
}

function buildFallbackTfIdfVectors(items) {
  const docTokens = items.map((d) =>
    tokenize(`${d.name} ${d.facets} ${d.aliases} ${d.categoryTitle} ${d.summary} ${d.description}`)
  );
  const df = new Map();
  for (const toks of docTokens) {
    for (const t of new Set(toks)) {
      df.set(t, (df.get(t) || 0) + 1);
    }
  }
  const vocab = Array.from(df.keys());
  const N = items.length;
  return docTokens.map((toks) => {
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    const vec = vocab.map((term) => {
      const freq = tf.get(term) || 0;
      if (!freq) return 0;
      return (1 + Math.log(freq)) * Math.log((N + 1) / ((df.get(term) || 1) + 1) + 1);
    });
    const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
    return vec.map((v) => v / norm);
  });
}

let rawVectors = null;
let semanticAvailable = false;

if (process.env.SKIP_EMBEDDINGS !== '1') {
  try {
    const { pipeline } = await import('@huggingface/transformers');
    console.log(`Computing multilingual embeddings with ${MODEL_ID}...`);
    const extractor = await pipeline('feature-extraction', MODEL_ID, {
      dtype: 'q8',
    });
    rawVectors = [];
    for (const doc of docs) {
      const input = `${doc.name}. ${doc.categoryTitle}. ${doc.summary} ${doc.description} Keywords: ${doc.facets} ${doc.aliases}`;
      const output = await extractor(input, { pooling: 'mean', normalize: true });
      rawVectors.push(Array.from(output.data));
    }
    semanticAvailable = true;
    console.log(`Computed ${rawVectors.length} neural embeddings (${rawVectors[0].length}d).`);
  } catch (err) {
    console.warn(`Neural embedding skipped/unavailable (${err.message}). Using TF-IDF fallback for related items.`);
  }
}

const simVectors = rawVectors || buildFallbackTfIdfVectors(docs);

// Build static related recommendations (top 3 per entry)
const relatedMap = {};
for (let i = 0; i < docs.length; i++) {
  const scores = [];
  for (let j = 0; j < docs.length; j++) {
    if (i === j) continue;
    scores.push({
      slug: docs[j].slug,
      score: Number(cosine(simVectors[i], simVectors[j]).toFixed(4)),
    });
  }
  scores.sort((a, b) => b.score - a.score);
  relatedMap[docs[i].slug] = scores.slice(0, 3);
}

fs.writeFileSync(
  path.join(GENERATED_DIR, 'related.json'),
  JSON.stringify(relatedMap, null, 2) + '\n',
  'utf8'
);

const vectorsPayload = {
  available: semanticAvailable,
  model: MODEL_ID,
  dim: semanticAvailable && rawVectors?.[0] ? rawVectors[0].length : 0,
  entries: semanticAvailable
    ? docs.map((d, idx) => ({
        slug: d.slug,
        ...quantizeInt8(rawVectors[idx]),
      }))
    : [],
};

fs.writeFileSync(
  path.join(PUBLIC_SEARCH_DIR, 'vectors.json'),
  JSON.stringify(vectorsPayload),
  'utf8'
);

console.log(
  `Search artifacts built: minisearch.json (${docs.length} docs), vectors.json (neural=${semanticAvailable}), related.json.`
);
