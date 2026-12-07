import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAllData } from './sync-readme.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../src/generated');
const OUT_FILE = path.join(OUT_DIR, 'github-meta.json');

fs.mkdirSync(OUT_DIR, { recursive: true });

let existing = {};
if (fs.existsSync(OUT_FILE)) {
  try {
    existing = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
  } catch {
    existing = {};
  }
}

const { entries } = loadAllData();
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'awesome-IME-site-builder',
};
if (token) {
  headers.Authorization = `Bearer ${token}`;
}

const result = { ...existing };
let updated = 0;
let failed = 0;

for (const entry of entries) {
  if (!entry.repo) continue;
  try {
    const res = await fetch(`https://api.github.com/repos/${entry.repo}`, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      failed++;
      console.warn(`GitHub API ${res.status} for ${entry.repo}; keeping cached metadata.`);
      continue;
    }
    const json = await res.json();
    result[entry.slug] = {
      repo: entry.repo,
      stars: json.stargazers_count ?? null,
      forks: json.forks_count ?? null,
      license: json.license?.spdx_id && json.license.spdx_id !== 'NOASSERTION' ? json.license.spdx_id : null,
      language: json.language ?? null,
      pushed_at: json.pushed_at ?? null,
      homepage: json.homepage || null,
      topics: Array.isArray(json.topics) ? json.topics.slice(0, 8) : [],
      fetched_at: new Date().toISOString(),
    };
    updated++;
  } catch (err) {
    failed++;
    console.warn(`Failed to fetch ${entry.repo}: ${err.message}`);
  }
}

fs.writeFileSync(OUT_FILE, JSON.stringify(result, null, 2) + '\n', 'utf8');
console.log(`GitHub metadata written to ${path.relative(process.cwd(), OUT_FILE)} (updated: ${updated}, fallback/failed: ${failed}).`);
