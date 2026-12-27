import { createHash } from 'node:crypto';
import { dayMs, dayNumber, displayUrl, streaks } from './data-model.mjs';
import { namePixels, portraitGrid } from './portrait.mjs';
import { box, frame, icon, moving, square, trimmed, wrap } from './svg.mjs';

const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const monthName = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const year = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'UTC' });
const fullWidth = 1280;
const halfWidth = 630;
const linkWidth = 294;

function header(config, portrait, theme) {
  const alt = [config.fullName || config.name, `@${config.username}`, config.role, config.location].filter(Boolean).join(' · ');
  const card = frame({ width: fullWidth, height: 420, alt, cycle: 12.8, theme });
  const { palette: p, text } = card;
  let content = box(39, 36, 356, 348, p.panel, { radius: 8, stroke: p.border });
  const portraitX = 57;
  const portraitY = 50;
  const bands = new Map();
  for (const cell of portrait) {
    const pencil = cell.shade === undefined ? p.levels[0] : p.photo[theme === 'dark' ? cell.shade : 6 - cell.shade];
    const pixel = square(portraitX + cell.x * 8, portraitY + cell.y * 8, 7, pencil, 1.15);
    const band = cell.x + cell.y;
    bands.set(band, (bands.get(band) ?? '') + pixel);
  }
  for (const [band, pixels] of bands) content += moving('pop portrait-band', band * 0.013, pixels);
  if (portrait.length < portraitGrid ** 2) {
    content += icon('github', 150, 143, 134, p.ink);
  }
  content += box(418, 39, 1, 344, p.border);

  const x = 448;
  const pitch = config.name.length > 6 ? 16 : 20;
  const cols = Math.floor(782 / pitch);
  const y = 112 + (20 - pitch) * 2;
  const background = [];
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < 9; row++) {
      const seed = Math.imul(col * 31 + row * 181 + 87031, 1540483477) >>> 0;
      const level = [0, 0, 0, 0, 1, 1, 2, 3, 4][seed % 9];
      background.push(square(x + col * pitch, y + (row - 1) * pitch, pitch - 3, p.levels[level], 2.7));
    }
  }
  content += `<g class="noise">${background.join('')}</g>`;
  const points = namePixels(config.name);
  const nameShapes = points.map((point) => {
    const colors = [p.ink, p.accent, p.accent, p.accent, p.levels[3], p.ink, p.ink];
    return square(x + point.x * pitch, y + point.y * pitch, pitch - 3, colors[point.y], 2.7);
  });
  content += nameShapes.map((pixel, index) => {
    const { x, y } = points[index];
    return moving('pop', 0.24 + x * 0.032 + y * 0.011, pixel);
  }).join('');
  const defs = `<style>.portrait-band { scale: none !important; }</style>
  <clipPath id="letters">${nameShapes.join('')}</clipPath><linearGradient id="sweep">
    <stop offset="0" stop-color="${p.shine}" stop-opacity="0"/>
    <stop offset=".49" stop-color="${p.shine}"/>
    <stop offset="1" stop-color="${p.shine}" stop-opacity="0"/>
  </linearGradient>`;
  content += `<g clip-path="url(#letters)"><rect class="shine" x="260" y="100" width="190" height="164" fill="url(#sweep)"/></g>`;

  content += square(x, 59, 13, p.accent);
  content += text(`@${config.username}`, x + 25, 72, { size: 24, fill: p.ink, strong: true });
  const role = wrap(config.role, 48, 2);
  role.forEach((line, index) => {
    content += text(line, x, 307 + index * 34, { size: 27, strong: true });
  });
  if (config.location) {
    content += icon('pin', x, 354, 20, p.muted);
    content += text(config.location, x + 30, 371, { size: 22, fill: p.muted });
  }
  return { alt, svg: card.render(content, defs) };
}

function about(config, theme) {
  const log = [...config.about].sort((left, right) => right.date.localeCompare(left.date));
  const alt = 'Commit log. ' + log.map(({ message, date }) => `${date}: ${message}`).join('. ');
  const card = frame({ width: fullWidth, height: 102 + log.length * 50, alt, cycle: 11.8, theme });
  const { palette: p, text, title, badge } = card;
  let content = title('Commit log') + badge('(HEAD -> main)', 1241, 48);
  content += box(38, 74, 1204, 1, p.border);
  if (log.length > 1) content += moving('draw', 0.05, box(50, 108, 3, 50 * (log.length - 1), p.ink));
  for (const [index, entry] of log.entries()) {
    const y = 109 + index * 50;
    const hash = createHash('sha1').update(entry.message).digest('hex').slice(0, 7);
    const textFill = index === 0 ? p.text : p.muted;
    const dot = index === 0 ? p.accent : p.ink;
    const row = box(42, y - 8, 18, 18, p.bg, { radius: 3, stroke: dot, strokeWidth: 2 }) +
      square(47, y - 3, 8, dot, 1.2) +
      text(hash, 78, y + 8, { size: 22, fill: p.ink }) +
      text(trimmed(entry.message, 62), 194, y + 9, { size: 23, fill: textFill, strong: index === 0 }) +
      text(entry.date, 1240, y + 8, { size: 21, fill: p.muted, anchor: 'end' });
    content += moving('pop', 0.29 + index * 0.27, row);
  }
  return { alt, svg: card.render(content) };
}

function stack(config, theme) {
  const alt = `Stack: ${config.stack.map(({ name }) => name).join(', ')}.`;
  const card = frame({ width: fullWidth, height: 95 + Math.ceil(config.stack.length / 8) * 150, alt, cycle: 12, theme });
  const { palette: p, text, title } = card;
  let content = title('Stack');
  for (const [index, tool] of config.stack.entries()) {
    const x = 46 + (index % 8) * 150;
    const y = 72 + Math.floor(index / 8) * 150;
    const tile = box(x, y, 138, 138, p.panel, { radius: 6, stroke: p.border }) +
      square(x + 10, y + 10, 7, p.levels[2]) +
      icon(tool.icon, x + 46, y + 29, 46, p.ink) +
      text(trimmed(tool.name, 14), x + 69, y + 111, { size: 17, anchor: 'middle', strong: true });
    content += moving('flip', 0.05 + index * 0.08, tile);
  }
  return { alt, svg: card.render(content) };
}

export function statsCard(data, theme, hiddenStats = []) {
  const labels = { commits: 'Commits', pullRequests: 'PRs', issues: 'Issues', stars: 'Stars', repos: 'Repos' };
  const values = Object.entries(labels)
    .filter(([key]) => !hiddenStats.includes(key))
    .map(([key, label]) => [label, data.stats[key]]);
  const alt = `GitHub activity. ${data.sample ? 'Sample data. ' : ''}` +
    values.map(([label, value]) => `${label}: ${format.format(value)}`).join(', ') +
    '. Activity covers 365 days. Stars and repositories are public totals.';
  const card = frame({ width: halfWidth, height: 382, alt, cycle: 12.3, theme });
  const { palette: p, text, title, badge } = card;
  let content = title('GitHub activity');
  if (data.sample) content += badge('Sample data', 600, 48);
  const baseline = 286;
  const block = 14;
  const pitch = 18;
  const maxRows = 10;
  const columnRadius = values.length <= 3 ? 2 : 1;
  const max = Math.log1p(Math.max(1, ...values.map(([, value]) => value)));
  content += box(35, baseline + 5, 560, 1, p.border);
  for (const [index, [label, value]] of values.entries()) {
    const x = 315 + (index - (values.length - 1) / 2) * (585 / values.length);
    const height = value ? Math.max(1, Math.round(maxRows * Math.log1p(value) / max)) : 0;
    for (let row = 0; row < maxRows; row++) {
      const y = baseline - block - row * pitch;
      for (let col = -columnRadius; col <= columnRadius; col++) {
        const cellX = x - block / 2 + col * pitch;
        content += square(cellX, y, block, p.levels[0]);
        if (row < height) {
          const level = Math.min(4, 1 + Math.floor(row * 4 / height));
          content += moving('drop', 0.12 + row * 0.095 + index * 0.07 + (col + columnRadius) * 0.025,
            square(cellX, y, block, p.levels[level]));
        }
      }
    }
    const count = format.format(value);
    const countY = baseline - height * pitch - 10;
    const size = Math.min(28, 155 / count.length);
    const countWidth = Math.max(63, count.length * size * 0.6 + 12);
    content += moving('pop', 0.37 + height * 0.095 + index * 0.07,
      box(x - countWidth / 2, countY - size + 4, countWidth, size + 2, p.bg) +
      text(count, x, countY, { size, fill: p.text, anchor: 'middle', strong: true }));
    content += text(label, x, 319, { size: 19, anchor: 'middle', fill: p.muted });
  }
  content += text('365-day activity · public repo totals', 35, 353, { size: 17, fill: p.muted });
  return { alt, svg: card.render(content) };
}

function languageShares(languages) {
  const entries = languages.filter(({ size }) => size > 0).slice().sort((left, right) => right.size - left.size);
  const first = entries.slice(0, 5);
  if (entries.length > first.length) {
    first.push({ name: 'Other', size: entries.slice(first.length).reduce((sum, { size }) => sum + size, 0) });
  }
  const total = first.reduce((sum, { size }) => sum + size, 0);
  const shares = first.map((entry) => {
    const share = entry.size * 100 / total;
    return { ...entry, share, cells: Math.floor(share) };
  });
  // Largest remainder gives exactly 100 cells without dropping a rounding remainder.
  const remaining = 100 - shares.reduce((sum, entry) => sum + entry.cells, 0);
  const ranked = shares.slice().sort((a, b) => (b.share - b.cells) - (a.share - a.cells));
  for (const entry of ranked.slice(0, remaining)) entry.cells++;
  return shares;
}

function languages(data, theme) {
  const shares = languageShares(data.languages);
  const percent = ({ share }) => share < 0.1 ? '<0.1%' : `${format.format(share)}%`;
  const alt = `Repository languages. ${data.sample ? 'Sample data. ' : ''}` +
    (shares.length ? shares.map((entry) => `${entry.name}: ${percent(entry)}`).join(', ') : 'No detected languages.');
  const card = frame({ width: halfWidth, height: 382, alt, cycle: 12.4, theme });
  const { palette: p, text, title, badge } = card;
  let content = title('Languages');
  if (data.sample) content += badge('Sample data', 600, 48);
  const grid = shares.flatMap(({ cells }, index) => Array(cells).fill(p.languages[index]));
  for (let index = 0; index < 100; index++) {
    const x = 36 + (index % 10) * 24;
    const y = 85 + Math.floor(index / 10) * 24;
    content += square(x, y, 20, p.levels[0], 3);
    if (grid[index]) content += moving('pop', 0.14 + index * 0.017, square(x, y, 20, grid[index], 3));
  }
  if (!shares.length) content += text('No detected languages', 294, 118, { size: 20, fill: p.muted });
  shares.forEach((entry, index) => {
    const y = 104 + index * 38;
    content += moving('pop', 0.38 + index * 0.16,
      square(295, y - 15, 16, p.languages[index], 3) +
      text(trimmed(entry.name, 16), 324, y, { size: 19, strong: true }) +
      text(percent(entry), 600, y, { size: 19, fill: p.muted, anchor: 'end' }));
  });
  content += text('Public source bytes · 1 square ≈ 1%', 36, 353, { size: 17, fill: p.muted });
  return { alt, svg: card.render(content) };
}

function dateSpan(start, end, includeYear = false) {
  if (!start) return '—';
  const a = dayNumber(start) * dayMs;
  const b = dayNumber(end) * dayMs;
  const leftYear = year.format(a);
  const rightYear = year.format(b);
  if (a === b) return `${monthDay.format(a)}${includeYear ? `, ${leftYear}` : ''}`;
  if (leftYear !== rightYear) return `${monthDay.format(a)} ${leftYear} – ${monthDay.format(b)} ${rightYear}`;
  return `${monthDay.format(a)} – ${monthDay.format(b)}${includeYear ? `, ${rightYear}` : ''}`;
}

function streak(data, theme) {
  const { days } = data;
  const { current, longest } = streaks(days);
  const span = (entries) => dateSpan(entries[0], entries.at(-1));
  const alt = `Contribution calendar. ${data.sample ? 'Sample data. ' : ''}${data.total.toLocaleString('en-US')} contributions, ` +
    `current streak ${current.length} days (${span(current)}), longest streak ${longest.length} days (${span(longest)}).`;
  const card = frame({ width: fullWidth, height: 327, alt, cycle: 13.2, theme });
  const { palette: p, text, title, badge } = card;
  let content = title('Contribution calendar');
  if (data.sample) content += badge('Sample data', 1241, 48);
  content += box(850, 74, 1, 220, p.border);
  const x = 75;
  const y = 115;
  const pitch = 14;
  const first = dayNumber(days[0].date);
  const sunday = first - new Date(first * dayMs).getUTCDay();
  const longestDays = new Map(longest.map((date, index) => [date, index]));
  let lastMonth = -4;
  days.forEach(({ date, level }, index) => {
    const day = dayNumber(date) - sunday;
    const col = Math.floor(day / 7);
    const cellX = x + col * pitch;
    const cellY = y + day % 7 * pitch;
    const base = square(cellX, cellY, 11.5, p.levels[level], 1.8);
    content += level ? moving('pop', 0.03 + col * 0.024, base) : base;
    if ((index === 0 || date.endsWith('-01')) && col - lastMonth >= 3 && col < 51) {
      content += text(monthName.format(dayNumber(date) * dayMs), cellX, 103, { size: 16, fill: p.muted });
      lastMonth = col;
    }
    if (longestDays.has(date)) {
      const delay = 1.64 + longestDays.get(date) * Math.min(0.095, 1.2 / longest.length);
      content += moving('pop', delay,
        box(cellX - 0.5, cellY - 0.5, 12.5, 12.5, p.bg, { radius: 2, stroke: p.ink, strokeWidth: 1.2 }) +
        square(cellX + 2, cellY + 2, 7.5, p.accent, 1));
    }
  });
  [['Mon', 1], ['Wed', 3], ['Fri', 5]].forEach(([label, row]) => {
    content += text(label, 36, y + row * pitch + 11, { size: 15, fill: p.muted });
  });
  content += text(dateSpan(days[0].date, days.at(-1).date, true), x, 264, { size: 18, fill: p.muted });
  content += text('Less', 425, 264, { size: 17, fill: p.muted });
  p.levels.forEach((fill, index) => { content += square(476 + index * 17, 251, 13, fill); });
  content += text('More', 568, 264, { size: 17, fill: p.muted });
  content += box(633, 250, 15, 15, p.bg, { radius: 2, stroke: p.ink });
  content += square(636, 253, 9, p.accent, 1);
  content += text('Longest streak', 660, 264, { size: 17, fill: p.muted });

  const right = 879;
  const label = { size: 19, fill: p.muted };
  content += text('Total contributions', right, 92, label);
  content += text(format.format(data.total), right, 134, { size: 38, strong: true });
  content += box(right, 152, 360, 1, p.border);
  content += text('Current streak', right, 181, label);
  content += text(`${current.length} ${current.length === 1 ? 'day' : 'days'}`, 1240, 181, { size: 23, anchor: 'end', strong: true });
  content += text(span(current), right, 207, label);
  content += box(right, 224, 360, 1, p.border);
  content += text('Longest streak', right, 252, label);
  content += text(`${longest.length} ${longest.length === 1 ? 'day' : 'days'}`, 1240, 252,
    { size: 23, fill: p.ink, anchor: 'end', strong: true });
  content += text(span(longest), right, 278, label);
  return { alt, svg: card.render(content) };
}

function projectsHeading(theme) {
  const alt = 'Selected projects';
  const card = frame({ width: fullWidth, height: 82, alt, cycle: 11.5, theme });
  const { palette: p, text } = card;
  let content = moving('pop', 0.04, square(36, 33, 15, p.accent, 2));
  content += text(alt, 65, 51, { size: 31, strong: true });
  p.levels.forEach((fill, index) => {
    content += moving('pop', 0.25 + index * 0.11, square(1135 + index * 22, 34, 15, fill, 2.2));
  });
  return { alt, svg: card.render(content) };
}

const languageColors = { Python: '#3572A5', TypeScript: '#3178C6', JavaScript: '#E3C54C', 'Jupyter Notebook': '#DA5B0B' };

function project(project, index, theme) {
  const alt = [project.name, project.description, project.language, ...project.tags].join(' · ');
  const card = frame({ width: halfWidth, height: 226, alt, cycle: 11.9 + index * 0.26, theme });
  const { palette: p, text } = card;
  let content = box(1, 164, 628, 61, p.strip, { radius: 12 });
  content += box(1, 164, 628, 22, p.strip) + box(2, 164, 626, 1, p.border);
  content += box(28, 22, 52, 52, p.panel, { radius: 6, stroke: p.border });
  content += icon('repo', 42, 35, 25, p.ink);
  content += text(trimmed(project.name, 25), 94, 60, { size: 29, strong: true });
  content += icon('arrow', 567, 35, 25, p.ink);
  const description = wrap(project.description, 46, 2);
  description.forEach((line, row) => {
    content += moving('pop', 0.27 + row * 0.1, text(line, 29, 108 + row * 27, { size: 21, fill: p.muted }));
  });
  const language = trimmed(project.language, 17);
  const languageWidth = [...language].length * 10.2;
  content += `<circle cx="36" cy="194" r="6.5" fill="${languageColors[project.language] ?? p.accent}"/>`;
  content += text(language, 50, 200, { size: 17, strong: true });
  let tagX = 50 + languageWidth + 22;
  for (const [tagIndex, tag] of project.tags.entries()) {
    const remaining = project.tags.length - tagIndex;
    const maxWidth = (600 - tagX - (remaining - 1) * 9) / remaining;
    const label = trimmed(tag, Math.max(4, Math.floor((maxWidth - 17) / 9.6)));
    const width = [...label].length * 9.6 + 17;
    const tagArt = box(tagX, 178, width, 31, p.bg, { radius: 5, stroke: p.border }) +
      text(label, tagX + width / 2, 199, { size: 16, fill: p.muted, anchor: 'middle' });
    content += moving('flip', 0.4 + index * 0.07 + tagIndex * 0.11, tagArt);
    tagX += width + 9;
  }
  return { alt, href: displayUrl(project.url), svg: card.render(content) };
}

function link(button, index, theme) {
  const alt = button.name;
  const card = frame({ width: linkWidth, height: 82, alt, cycle: 11.6 + index * 0.23, theme });
  const { palette: p, text } = card;
  let content = box(13, 14, 54, 54, p.panel, { radius: 6, stroke: p.border });
  content += moving('flip', 0.1 + index * 0.1, icon(button.icon, 26, 27, 28, p.ink));
  const label = trimmed(button.name, 13);
  content += text(label, 80, 51, { size: Math.min(25, 258 / [...label].length), strong: true });
  if (button.url) content += icon('arrow', 246, 30, 22, p.muted);
  return { alt, href: displayUrl(button.url), svg: card.render(content) };
}

function footer(theme) {
  const alt = 'git push origin main. Everything up-to-date.';
  const card = frame({ width: fullWidth, height: 116, alt, cycle: 12.1, theme });
  const { palette: p, text } = card;
  let content = text('$', 36, 68, { size: 28, fill: p.ink, strong: true }) +
    text('git push origin main', 61, 68, { size: 25 });
  for (let index = 0; index < 21; index++) {
    const x = 405 + index * 24;
    content += square(x, 48, 18, p.levels[0], 3);
    content += moving('pop', 0.13 + index * 0.079, square(x, 48, 18, p.levels[2 + Math.floor(index / 7)], 3));
  }
  content += moving('pop', 1.86, text('Everything up-to-date', 1240, 66, { size: 22, fill: p.ink, anchor: 'end' }));
  return { alt, svg: card.render(content) };
}

export function cardRows(config, portrait, data, theme) {
  const row = (width, entries) => ({ width, entries });
  const card = (id, artwork) => ({ id, ...artwork });
  const projects = config.projects.map((item, index) => card(`project-${index + 1}`, project(item, index, theme)));
  return [
    row(100, [card('header', header(config, portrait, theme))]),
    row(100, [card('about', about(config, theme))]),
    row(100, [card('stack', stack(config, theme))]),
    row(49, [card('stats', statsCard(data, theme, config.hiddenStats)), card('languages', languages(data, theme))]),
    row(100, [card('streak', streak(data, theme))]),
    row(100, [card('projects', projectsHeading(theme))]),
    row(49, projects.slice(0, 2)),
    row(49, projects.slice(2)),
    row(23, config.links.map((item, index) => card(`link-${index + 1}`, link(item, index, theme)))),
    row(100, [card('footer', footer(theme))]),
  ];
}
