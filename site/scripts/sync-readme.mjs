import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const ENTRIES_DIR = path.join(DATA_DIR, 'entries');
const README_PATH = path.join(ROOT_DIR, 'README.md');

function githubAnchor(title) {
  return title
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/ /g, '-');
}

export function loadAllData() {
  const categories = yaml.load(
    fs.readFileSync(path.join(DATA_DIR, 'categories.yaml'), 'utf8')
  );
  categories.sort((a, b) => a.order - b.order);

  const entryFiles = fs
    .readdirSync(ENTRIES_DIR)
    .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
    .sort();

  const entries = entryFiles.map((file) => {
    const raw = fs.readFileSync(path.join(ENTRIES_DIR, file), 'utf8');
    const data = yaml.load(raw);
    if (!data?.slug || !data?.name || !data?.url || !data?.category || !data?.summary) {
      throw new Error(`Invalid entry schema in ${file}`);
    }
    return data;
  });

  return { categories, entries };
}

export function renderReadme({ categories, entries }) {
  const lines = [
    '# Awesome IME',
    '',
    'Open-source repositories, technical specifications, and community consensus for the Input Method Editor (IME) technology stack, focusing on Chinese (full Pinyin, double Pinyin, Wubi) and English.',
    '',
    'Browse the searchable web directory (category filters, keyword search, and optional semantic search) at [code4focus.github.io/awesome-IME](https://code4focus.github.io/awesome-IME/).',
    '',
    '## Contents',
    '',
  ];

  for (const cat of categories) {
    lines.push(`- [${cat.title}](#${githubAnchor(cat.title)})`);
  }
  lines.push('- [License](#license)');
  lines.push('');

  for (const cat of categories) {
    const catEntries = entries
      .filter((e) => e.category === cat.id)
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));

    lines.push(`## ${cat.title}`);
    lines.push('');
    for (const entry of catEntries) {
      const langTag = entry.source_lang && entry.source_lang !== 'en' ? ` \`[${entry.source_lang}]\`` : '';
      lines.push(`- [${entry.name}](${entry.url}) — ${entry.summary.trim()}${langTag}`);
    }
    lines.push('');
  }

  lines.push('## License');
  lines.push('');
  lines.push('Licensed under [CC BY-NC 4.0](LICENSE).');

  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const checkOnly = process.argv.includes('--check');
  const data = loadAllData();
  const generated = renderReadme(data);

  if (checkOnly) {
    const current = fs.existsSync(README_PATH) ? fs.readFileSync(README_PATH, 'utf8').trimEnd() : '';
    if (current !== generated.trimEnd()) {
      console.error('README.md is out of sync with data/. Run `npm run sync-readme` in site/.');
      process.exit(1);
    }
    console.log('README.md is in sync with data/.');
  } else {
    fs.writeFileSync(README_PATH, `${generated}\n`, 'utf8');
    console.log(`Synced README.md (${data.entries.length} entries across ${data.categories.length} categories).`);
  }
}
