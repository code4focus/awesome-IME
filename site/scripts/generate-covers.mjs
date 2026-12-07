import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAllData } from './sync-readme.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const MEDIA_SRC = path.join(ROOT_DIR, 'assets/media');
const MEDIA_DEST = path.resolve(__dirname, '../public/media');
const COVERS_DEST = path.resolve(__dirname, '../public/generated/covers');

const CATEGORY_THEMES = {
  'engine-extensions': {
    bg1: '#0f172a',
    bg2: '#1e293b',
    accent: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.16)',
    border: 'rgba(56, 189, 248, 0.35)',
    label: 'ENGINE EXTENSION',
  },
  'decoding-primitives': {
    bg1: '#111827',
    bg2: '#1f2937',
    accent: '#a78bfa',
    accentSoft: 'rgba(167, 139, 250, 0.16)',
    border: 'rgba(167, 139, 250, 0.35)',
    label: 'DECODING PRIMITIVE & LM',
  },
  'lexicons-normalization': {
    bg1: '#0f1f1c',
    bg2: '#132a25',
    accent: '#34d399',
    accentSoft: 'rgba(52, 211, 153, 0.16)',
    border: 'rgba(52, 211, 153, 0.35)',
    label: 'LEXICON & NORMALIZATION',
  },
  'editor-utilities': {
    bg1: '#1c1917',
    bg2: '#292524',
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.16)',
    border: 'rgba(251, 191, 36, 0.35)',
    label: 'EDITOR & INPUT SOURCE',
  },
};

const DEFAULT_THEME = {
  bg1: '#0f172a',
  bg2: '#1e293b',
  accent: '#60a5fa',
  accentSoft: 'rgba(96, 165, 250, 0.16)',
  border: 'rgba(96, 165, 250, 0.35)',
  label: 'IME STACK',
};

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text, maxChars = 54, maxLines = 2) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (words.join(' ').length > lines.join(' ').length) {
    lines[lines.length - 1] = lines[lines.length - 1].replace(/[.,;:]?\s*$/, '') + '...';
  }
  return lines;
}

function renderCoverSvg(entry) {
  const theme = CATEGORY_THEMES[entry.category] || DEFAULT_THEME;
  const languages = (entry.facets?.languages || []).slice(0, 3);
  const keywords = (entry.facets?.keywords || []).slice(0, 4);
  const summaryLines = wrapText(entry.summary || '', 58, 2);

  let chipX = 72;
  const chipsSvg = keywords
    .map((kw) => {
      const text = escapeXml(kw);
      const width = Math.max(82, kw.length * 10.5 + 32);
      const svg = `
        <g transform="translate(${chipX}, 470)">
          <rect width="${width}" height="40" rx="8" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
          <text x="${width / 2}" y="25" text-anchor="middle" fill="#cbd5e1" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16">${text}</text>
        </g>`;
      chipX += width + 14;
      return svg;
    })
    .join('');

  const langText = escapeXml(languages.join(' · ') || 'Specification');
  const titleFontSize = entry.name.length > 20 ? 54 : 68;
  const repoLine = entry.repo ? escapeXml(entry.repo) : escapeXml(new URL(entry.url).hostname);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="${escapeXml(entry.name)}">
  <defs>
    <linearGradient id="bg-${escapeXml(entry.slug)}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.bg1}"/>
      <stop offset="100%" stop-color="${theme.bg2}"/>
    </linearGradient>
    <pattern id="grid-${escapeXml(entry.slug)}" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M 48 0 L 0 0 0 48" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
    </pattern>
    <radialGradient id="glow-${escapeXml(entry.slug)}" cx="85%" cy="18%" r="48%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg-${escapeXml(entry.slug)})"/>
  <rect width="1200" height="630" fill="url(#grid-${escapeXml(entry.slug)})"/>
  <rect width="1200" height="630" fill="url(#glow-${escapeXml(entry.slug)})"/>
  <rect x="24" y="24" width="1152" height="582" rx="20" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.5"/>

  <g transform="translate(72, 76)">
    <rect width="340" height="38" rx="19" fill="${theme.accentSoft}" stroke="${theme.border}" stroke-width="1"/>
    <circle cx="22" cy="19" r="5" fill="${theme.accent}"/>
    <text x="38" y="24" fill="${theme.accent}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15" font-weight="600" letter-spacing="1.2">${escapeXml(theme.label)}</text>
  </g>

  <text x="1128" y="100" text-anchor="end" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="18">${langText}</text>

  <text x="72" y="248" fill="#f8fafc" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="${titleFontSize}" font-weight="700" letter-spacing="-1">${escapeXml(entry.name)}</text>
  <text x="72" y="294" fill="${theme.accent}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="20" opacity="0.9">${repoLine}</text>

  <text x="72" y="366" fill="#cbd5e1" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="25">
    ${summaryLines
      .map((line, idx) => `<tspan x="72" dy="${idx === 0 ? 0 : 38}">${escapeXml(line)}</tspan>`)
      .join('')}
  </text>

  ${chipsSvg}

  <line x1="72" y1="548" x2="1128" y2="548" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
  <text x="72" y="578" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15">awesome-IME · Technical Archive</text>
  <text x="1128" y="578" text-anchor="end" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15">${escapeXml(entry.facets?.layer || 'resource')}</text>
</svg>
`;
}

function copyMediaDir(src, dest) {
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dest, { recursive: true });
  let count = 0;
  for (const item of fs.readdirSync(src, { withFileTypes: true })) {
    if (item.name === '.gitkeep' || item.name === '.DS_Store') continue;
    const srcPath = path.join(src, item.name);
    const destPath = path.join(dest, item.name);
    if (item.isDirectory()) {
      count += copyMediaDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
      count++;
    }
  }
  return count;
}

fs.mkdirSync(COVERS_DEST, { recursive: true });
const { entries } = loadAllData();
for (const entry of entries) {
  const svg = renderCoverSvg(entry);
  fs.writeFileSync(path.join(COVERS_DEST, `${entry.slug}.svg`), svg, 'utf8');
}
const copied = copyMediaDir(MEDIA_SRC, MEDIA_DEST);
console.log(`Generated ${entries.length} SVG cover cards and synced ${copied} custom media files.`);
