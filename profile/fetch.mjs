import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dataPath, dayMs, dayNumber, readConfig } from './data-model.mjs';

const token = process.env.GITHUB_TOKEN?.trim();
if (!token) {
  console.log('GITHUB_TOKEN is unset. Skipping the GitHub fetch.');
  process.exit(0);
}

const { username } = await readConfig();
const levels = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

async function graphql(query, variables) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(45_000),
  });
  const result = await response.json();
  if (!response.ok || result.errors?.length) {
    const message = result.errors?.map((error) => error.message).join(' | ') ?? result.message ?? response.statusText;
    throw new Error(`GitHub GraphQL (${response.status}): ${message}`);
  }
  return result.data;
}

const contributionQuery = `
  query ProfileActivity($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      login
      followers { totalCount }
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
  }
`;
const languageFields = `
  edges { size node { name color } }
  pageInfo { hasNextPage endCursor }
`;
const catalogQuery = `
  query ProfileRepos($login: String!, $after: String) {
    user(login: $login) {
      repositories(first: 50, after: $after, privacy: PUBLIC, ownerAffiliations: OWNER) {
        nodes {
          name nameWithOwner url description isFork stargazerCount
          primaryLanguage { name color }
          languages(first: 100, orderBy: { field: SIZE, direction: DESC }) { ${languageFields} }
        }
        totalCount
        pageInfo { hasNextPage endCursor }
      }
    }
  }
`;
const repositoryLanguages = `
  query RepoLanguages($owner: String!, $name: String!, $after: String) {
    repository(owner: $owner, name: $name) {
      languages(first: 100, after: $after, orderBy: { field: SIZE, direction: DESC }) { ${languageFields} }
    }
  }
`;

const now = new Date();
const today = now.toISOString().slice(0, 10);
const lastDay = dayNumber(today);
const firstDay = lastDay - 364;
const { user } = await graphql(contributionQuery, {
  login: username,
  from: new Date(firstDay * dayMs).toISOString(),
  to: now.toISOString(),
});
if (!user) throw new Error(`GitHub profile ${username} was not found.`);

const repos = [];
const languages = new Map();
let pageInfo;
let totalRepos;
do {
  const result = await graphql(catalogQuery, { login: username, after: pageInfo?.endCursor });
  const page = result.user.repositories;
  totalRepos = page.totalCount;
  pageInfo = page.pageInfo;
  for (const { languages: firstLanguages, ...repo } of page.nodes) {
    repos.push(repo);
    if (repo.isFork || !firstLanguages) continue;

    let languagePage = firstLanguages;
    for (;;) {
      for (const { size, node } of languagePage.edges) {
        const entry = languages.get(node.name) ?? { name: node.name, color: node.color, size: 0 };
        entry.size += size;
        languages.set(node.name, entry);
      }
      if (!languagePage.pageInfo.hasNextPage) break;
      const [owner, name] = repo.nameWithOwner.split('/');
      const result = await graphql(repositoryLanguages, { owner, name, after: languagePage.pageInfo.endCursor });
      languagePage = result.repository.languages;
    }
  }
} while (pageInfo.hasNextPage);

const activity = user.contributionsCollection;
const days = activity.contributionCalendar.weeks.flatMap((week) => week.contributionDays)
  .filter(({ date }) => dayNumber(date) >= firstDay && dayNumber(date) <= lastDay)
  .map(({ date, contributionCount, contributionLevel }) => ({
    date, count: contributionCount, level: levels[contributionLevel],
  }))
  .sort((left, right) => left.date.localeCompare(right.date));
if (days.length !== 365 || days.some((day, index) => dayNumber(day.date) !== firstDay + index)) {
  throw new Error('GitHub returned an incomplete contribution calendar.');
}

const data = {
  schema: 1,
  username: user.login,
  days,
  total: days.reduce((sum, day) => sum + day.count, 0),
  stats: {
    commits: activity.totalCommitContributions,
    pullRequests: activity.totalPullRequestContributions,
    issues: activity.totalIssueContributions,
    stars: repos.reduce((sum, repo) => sum + repo.stargazerCount, 0),
    repos: totalRepos,
  },
  followers: user.followers.totalCount,
  repos,
  languages: [...languages.values()].sort((left, right) => right.size - left.size || left.name.localeCompare(right.name)),
};
const temporaryPath = new URL(`./data/github.${process.pid}.tmp`, import.meta.url);
await mkdir(new URL('./data/', import.meta.url), { recursive: true });
try {
  await writeFile(temporaryPath, JSON.stringify(data, null, 2) + '\n');
  await rename(temporaryPath, dataPath);
} finally {
  await rm(temporaryPath, { force: true });
}
console.log(`Fetched GitHub data for @${user.login}.`);
