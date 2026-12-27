import { readFile } from 'node:fs/promises';

export const configPath = new URL('./config.json', import.meta.url);
export const dataPath = new URL('./data/github.json', import.meta.url);
export const dayMs = 86_400_000;
export const dateKey = (date) => new Date(date).toISOString().slice(0, 10);
export const dayNumber = (date) => Date.parse(date + 'T00:00:00Z') / dayMs;

export async function readConfig() {
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(config.username)) {
    throw new Error('Set username in profile/config.json to your GitHub login.');
  }
  if (!/^[a-z]{1,8}$/i.test(config.name)) {
    throw new Error('Set name in profile/config.json to one to eight A–Z letters.');
  }
  if (config.stack.length > 16 || config.projects.length !== 4 || config.links.length !== 4) {
    throw new Error('Configure up to 16 stack items, four projects, and four link buttons.');
  }
  return config;
}

export function displayUrl(value) {
  if (!value) return '';
  const url = new URL(value);
  if (!['https:', 'mailto:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Project and link URLs must use https: or mailto:.');
  }
  return url.href;
}

export function streaks(days) {
  let current = [];
  let longest = [];
  for (const day of days) {
    if (!day.count) {
      if (day === days.at(-1)) break; // A blank today can still continue yesterday's streak.
      current = [];
      continue;
    }
    if (current.length && dayNumber(day.date) - dayNumber(current.at(-1)) !== 1) current = [];
    current.push(day.date);
    if (current.length >= longest.length) longest = [...current];
  }
  return { current, longest };
}

function sampleData() {
  const start = Date.UTC(2025, 0, 1);
  const days = Array.from({ length: 365 }, (_, index) => {
    const seed = Math.imul(index + 177, 1597334677) >>> 0;
    let count = seed % 11 < 6 ? 0 : 1 + (seed % 17);
    if ((index >= 198 && index <= 216) || index >= 358) count = 1 + (seed % 12);
    return { date: dateKey(start + index * dayMs), count, level: Math.min(4, Math.ceil(count / 4)) };
  });
  return {
    sample: true,
    days,
    total: days.reduce((sum, day) => sum + day.count, 0),
    stats: { commits: 846, pullRequests: 76, issues: 25, stars: 128, repos: 24 },
    languages: [
      { name: 'Python', size: 47, color: '#3572A5' },
      { name: 'TypeScript', size: 30, color: '#3178C6' },
      { name: 'JavaScript', size: 12, color: '#F1E05A' },
      { name: 'CSS', size: 7, color: '#663399' },
      { name: 'HTML', size: 4, color: '#E34C26' },
    ],
  };
}

export async function readData(username) {
  try {
    const data = JSON.parse(await readFile(dataPath, 'utf8'));
    if (data.username?.toLowerCase() === username.toLowerCase() && data.schema === 1) return data;
    console.log('GitHub cache is for a different profile or schema. Rendering labeled sample data.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.log('No GitHub cache. Rendering labeled sample data.');
  }
  return sampleData();
}
