import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';

export interface Category {
  id: string;
  title: string;
  order: number;
  description?: string;
}

export interface ScreenshotItem {
  src: string;
  caption?: string;
  type?: 'image' | 'gif' | 'diagram';
}

export interface SnippetItem {
  lang: string;
  title: string;
  code: string;
}

export interface EntryFacets {
  layer: string;
  languages: string[];
  platforms: string[];
  schemes: string[];
  keywords: string[];
}

export interface ResourceEntry {
  slug: string;
  name: string;
  url: string;
  repo?: string;
  category: string;
  order?: number;
  summary: string;
  description?: string;
  source_lang?: string;
  facets: EntryFacets;
  media?: {
    cover?: string;
    screenshots?: ScreenshotItem[];
    snippet?: SnippetItem;
  };
  links?: {
    homepage?: string;
    docs?: string;
    spec?: string;
    demo?: string;
  };
}

export interface GitHubMeta {
  repo: string;
  stars: number | null;
  forks: number | null;
  license: string | null;
  language: string | null;
  pushed_at: string | null;
  homepage: string | null;
  topics: string[];
}

export interface EnrichedEntry extends ResourceEntry {
  categoryTitle: string;
  coverUrl: string;
  hasCustomCover: boolean;
  screenshotsResolved: Array<ScreenshotItem & { resolvedSrc: string }>;
  github?: GitHubMeta;
  related: Array<{ slug: string; score: number }>;
}

const ROOT_DIR = path.resolve(process.cwd(), '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const ENTRIES_DIR = path.join(DATA_DIR, 'entries');
const GENERATED_DIR = path.resolve(process.cwd(), 'src/generated');

export function withBase(assetPath: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  if (!assetPath) return base || '/';
  if (/^https?:\/\//.test(assetPath)) return assetPath;
  const normalized = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  return `${base}${normalized}`;
}

function resolveMediaPath(rawPath: string | undefined): string | null {
  if (!rawPath) return null;
  if (/^https?:\/\//.test(rawPath)) return rawPath;
  const cleaned = rawPath.replace(/^assets\/media\//, '');
  return withBase(`/media/${cleaned}`);
}

function loadJsonSafe<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

export function getCategories(): Category[] {
  const raw = fs.readFileSync(path.join(DATA_DIR, 'categories.yaml'), 'utf8');
  const list = yaml.load(raw) as Category[];
  return list.sort((a, b) => a.order - b.order);
}

export function getEnrichedEntries(): EnrichedEntry[] {
  const categories = getCategories();
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const ghMeta = loadJsonSafe<Record<string, GitHubMeta>>(
    path.join(GENERATED_DIR, 'github-meta.json'),
    {}
  );
  const relatedMap = loadJsonSafe<Record<string, Array<{ slug: string; score: number }>>>(
    path.join(GENERATED_DIR, 'related.json'),
    {}
  );

  const files = fs
    .readdirSync(ENTRIES_DIR)
    .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
    .sort();

  const entries: EnrichedEntry[] = files.map((file) => {
    const raw = fs.readFileSync(path.join(ENTRIES_DIR, file), 'utf8');
    const entry = yaml.load(raw) as ResourceEntry;
    const customCover = resolveMediaPath(entry.media?.cover);
    const coverUrl = customCover || withBase(`/generated/covers/${entry.slug}.svg`);
    const screenshotsResolved = (entry.media?.screenshots || []).map((shot) => ({
      ...shot,
      resolvedSrc: resolveMediaPath(shot.src) || shot.src,
    }));

    return {
      ...entry,
      categoryTitle: catMap.get(entry.category)?.title || entry.category,
      coverUrl,
      hasCustomCover: Boolean(customCover),
      screenshotsResolved,
      github: ghMeta[entry.slug],
      related: relatedMap[entry.slug] || [],
    };
  });

  const catOrder = new Map(categories.map((c) => [c.id, c.order]));
  entries.sort((a, b) => {
    const co = (catOrder.get(a.category) ?? 99) - (catOrder.get(b.category) ?? 99);
    if (co !== 0) return co;
    return (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name);
  });

  return entries;
}

export function formatStars(stars: number | null | undefined): string {
  if (stars == null) return '';
  if (stars >= 1000) return `${(stars / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(stars);
}

export function formatSchemeLabel(scheme: string): string {
  const map: Record<string, string> = {
    'full-pinyin': 'Full Pinyin',
    'double-pinyin': 'Double Pinyin',
    wubi: 'Wubi',
    general: 'General',
  };
  return map[scheme] || scheme;
}
