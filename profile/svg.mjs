import { readFile } from 'node:fs/promises';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const fontFile = new URL('./', import.meta.resolve('@fontsource/jetbrains-mono'));
const unicode = JSON.parse(await readFile(new URL('unicode.json', fontFile), 'utf8'));
const fontSources = new Map();
const iconPaths = new Map(Object.values(simpleIcons).map(({ slug, path }) => [slug, path]));

export const xml = (text) => String(text).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
export const palettes = {
  light: {
    bg: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', muted: '#7A5E5A',
    levels: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    ink: '#9A0B10', accent: '#E1141A', panel: '#F7E8E0', strip: '#F5E6DE', shine: '#FFF6DF',
    photo: ['#F3A493', '#EF8575', '#DF6257', '#B93C3A', '#952629', '#701A20', '#4E1018'],
    languages: ['#A7121C', '#D44B3C', '#E98765', '#6E4650', '#C5A039', '#B88E87'],
  },
  dark: {
    bg: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', muted: '#A98F8B',
    levels: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    ink: '#FF7776', accent: '#FF5A5E', panel: '#1B0D0E', strip: '#211012', shine: '#FFE4BB',
    photo: ['#551820', '#75242A', '#A1383C', '#CC4D48', '#EF685B', '#FF8B75', '#FFD3B9'],
    languages: ['#FF676B', '#E88669', '#FFB088', '#BD98AD', '#E7C761', '#7A5958'],
  },
};

export function box(x, y, width, height, fill, { radius = 0, stroke, strokeWidth = 1 } = {}) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${strokeWidth}"` : ''}/>`;
}

export function square(x, y, size, fill, radius = 2) {
  return box(x, y, size, size, fill, { radius });
}

export function moving(kind, delay, content) {
  return `<g class="${kind}" style="animation-delay:${delay.toFixed(3)}s">${content}</g>`;
}

const animation = `
  .pop,.drop,.flip,.draw { animation: pop var(--cycle) both infinite; transform-box: fill-box; transform-origin: center; }
  .drop { animation-name: drop; }
  .flip { animation-name: flip; }
  .draw { animation-name: draw; transform-origin: center top; }
  .shine { opacity: 0; animation: shine var(--cycle) both infinite; }
  .noise { animation: noise var(--cycle) both infinite; }
  @keyframes pop {
    0%,2% { opacity: 0; scale: .58; }
    7%,85% { opacity: 1; scale: 1; }
    92%,100% { opacity: 0; scale: .8; }
  }
  @keyframes drop {
    0%,2% { opacity: 0; transform: translateY(-16px); }
    7%,85% { opacity: 1; transform: translateY(0); }
    92%,100% { opacity: 0; transform: translateY(-7px); }
  }
  @keyframes flip {
    0%,2% { opacity: 0; transform: scaleX(.04); }
    7%,85% { opacity: 1; transform: scaleX(1); }
    92%,100% { opacity: 0; transform: scaleX(.1); }
  }
  @keyframes draw {
    0%,3% { opacity: 0; transform: scaleY(0); }
    15%,85% { opacity: 1; transform: scaleY(1); }
    92%,100% { opacity: 0; transform: scaleY(1); }
  }
  @keyframes shine {
    0%,15% { opacity: 0; transform: translateX(0); }
    18% { opacity: .34; }
    33% { opacity: .34; }
    39%,100% { opacity: 0; transform: translateX(960px); }
  }
  @keyframes noise {
    0%,4% { opacity: .62; }
    16%,85% { opacity: .18; }
    94%,100% { opacity: .62; }
  }
  @media (prefers-reduced-motion: reduce) {
    .pop,.drop,.flip,.draw,.shine,.noise { animation: none !important; }
  }
`;

const unicodeRanges = Object.entries(unicode).map(([script, ranges]) => [script, ranges.split(',').map((range) => {
  const [first, last = first] = range.slice(2).split('-');
  return [parseInt(first, 16), parseInt(last, 16)];
})]);

async function embeddedFonts(characters) {
  const remaining = new Set(characters);
  const faces = [];
  // Prefer the base Latin font when character ranges overlap.
  for (const [script, ranges] of [...unicodeRanges].reverse()) {
    const used = [...remaining].filter((character) => {
      const point = character.codePointAt(0);
      return ranges.some(([first, last]) => point >= first && point <= last);
    });
    if (!used.length) continue;
    for (const character of used) remaining.delete(character);
    if (!fontSources.has(script)) {
      const file = `files/jetbrains-mono-${script}-400-normal.woff2`;
      fontSources.set(script, readFile(new URL(file, fontFile)));
    }
    const buffer = await subsetFont(await fontSources.get(script), used.join(''), { targetFormat: 'woff2' });
    const range = used.map((character) => `U+${character.codePointAt(0).toString(16)}`).join(',');
    faces.push(`@font-face{font-family:JB;src:url(data:font/woff2;base64,${buffer.toString('base64')}) format('woff2');unicode-range:${range};}`);
  }
  return faces.join('\n');
}

export function trimmed(text, length) {
  const letters = [...text];
  if (letters.length <= length) return text;
  return letters.slice(0, length - 1).join('') + '…';
}

export function wrap(text, length, maxLines) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/u)) {
    if (line && [...`${line} ${word}`].length > length) {
      lines.push(line);
      line = '';
    }
    line = line ? `${line} ${word}` : trimmed(word, length);
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const tail = lines.slice(maxLines - 1).join(' ');
    return [...lines.slice(0, maxLines - 1), trimmed(tail, length)];
  }
  return lines;
}

export function frame({ width, height, alt, cycle, theme }) {
  const palette = palettes[theme];
  const characters = new Set();
  const text = (value, x, y, { size = 24, fill = palette.text, anchor = 'start', strong = false, spaced = false } = {}) => {
    const printable = String(value).normalize('NFC');
    for (const character of printable) characters.add(character);
    return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}"${strong ? ' font-weight="700"' : ''}${spaced ? ' letter-spacing="1.6"' : ''}>${xml(printable)}</text>`;
  };
  const title = (value, x = 36, y = 49) => (
    square(x, y - 19, 10, palette.accent) +
    text(value, x + 22, y, { size: 25, strong: true })
  );
  const badge = (value, x, y) => {
    const width = [...value].length * 10.4 + 22;
    return box(x - width, y - 22, width, 31, palette.panel, { radius: 5, stroke: palette.border }) +
      text(value, x - 11, y, { size: 17, fill: palette.muted, anchor: 'end' });
  };
  async function render(content, defs = '') {
    const fonts = await embeddedFonts(characters);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${xml(alt)}">
  <title>${xml(alt)}</title>
  <style>
${fonts}
  svg { --cycle: ${cycle}s; }
  text { font-family: JB, monospace; }
  .noise { opacity: .18; }
${animation}
  </style>${defs ? `\n  <defs>${defs}</defs>` : ''}
  ${box(1, 1, width - 2, height - 2, palette.bg, { radius: 13, stroke: palette.border, strokeWidth: 2 })}
  ${content}
</svg>\n`;
  }
  return { palette, text, title, badge, render };
}

export function icon(slug, x, y, size, fill) {
  const artwork = iconPaths.get(slug);
  let content;
  if (artwork) {
    content = `<path d="${artwork}" fill="${fill}"/>`;
  } else {
    const line = {
      linkedin: 'M3 3h18v18H3zM7 10v7m0-10v.1m4 10v-7m0 3a3 3 0 0 1 6 0v4',
      email: 'M3 5h18v14H3zM3 6l9 7 9-7',
      portfolio: 'M3 4h18v16H3zM3 8h18m-12 4-3 2 3 2m6-4 3 2-3 2',
      repo: 'M4 3h15v18H6a2 2 0 0 1-2-2zM4 17h15M8 7h7m-7 4h5',
      pin: 'M12 22s6-7 6-13a6 6 0 1 0-12 0c0 6 6 13 6 13zm0-10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      arrow: 'M6 18 18 6M8 6h10v10',
    }[slug] ?? 'M7 5l-5 7 5 7m10-14 5 7-5 7m-3-16-4 18';
    content = `<path d="${line}" fill="none" stroke="${fill}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${size / 24})">${content}</g>`;
}
