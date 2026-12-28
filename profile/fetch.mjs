import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { branchCommits, fetchActivity, recentCommits } from './activity.mjs';

const page = 'pageInfo { hasNextPage endCursor }';
const languageFields = `edges { size node { name } } ${page}`;
const branchFields = `
  ${page}
  nodes {
    name
    target {
      ... on Commit {
        history(first: 8) {
          nodes { oid messageHeadline committedDate author { name user { login } } committer { name user { login } } }
        }
      }
    }
  }`;
const branchQuery = `
  query MoreBranches($id: ID!, $after: String!) {
    node(id: $id) {
      ... on Repository {
        refs(first: 20, after: $after, refPrefix: "refs/heads/") { ${branchFields} }
      }
    }
  }`;
const profileQuery = `
  query Profile($login: String!, $after: String, $first: Boolean!) {
    user(login: $login) {
      followers @include(if: $first) { totalCount }
      contributionsCollection @include(if: $first) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
      repositories(first: 50, after: $after, privacy: PUBLIC, ownerAffiliations: [OWNER]) {
        ${page}
        nodes {
          id
          nameWithOwner
          isFork
          refs(first: 20, refPrefix: "refs/heads/") { ${branchFields} }
          stargazerCount
          languages(first: 100) { ${languageFields} }
        }
      }
    }
  }`;
const languageQuery = `
  query MoreLanguages($id: ID!, $after: String!) {
    node(id: $id) {
      ... on Repository { languages(first: 100, after: $after) { ${languageFields} } }
    }
  }`;
const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const IGNORED_LANGUAGES = new Set(['Jupyter Notebook']);

function nextCursor({ hasNextPage, endCursor }) {
  if (hasNextPage && !endCursor) throw new Error('GitHub omitted a pagination cursor.');
  return hasNextPage ? endCursor : null;
}

export async function fetchProfileGraphQL(username, token, request = fetch) {
  async function graphql(query, variables) {
    const response = await request('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'profile-cards',
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`GitHub GraphQL returned HTTP ${response.status}.`);
    const { data, errors } = await response.json();
    if (errors?.length) throw new Error(errors.map(error => error.message).join('\n'));
    return data;
  }

  const languages = new Map();
  let recent = [];
  let stars = 0;
  let repos = 0;
  let after = null;
  let activity;
  let followers;

  do {
    const { user } = await graphql(profileQuery, { login: username, after, first: !after });
    if (!user) throw new Error(`GitHub user ${username} was not found.`);
    if (!after) {
      activity = user.contributionsCollection;
      followers = user.followers.totalCount;
    }
    for (const repo of user.repositories.nodes) {
      stars += repo.stargazerCount;
      repos++;
      let refs = repo.refs;
      while (refs) {
        recent = recentCommits(recent, branchCommits(username, repo, refs.nodes));
        const cursor = nextCursor(refs.pageInfo);
        if (!cursor) break;
        const { node } = await graphql(branchQuery, { id: repo.id, after: cursor });
        refs = node.refs;
      }
      if (!repo.isFork) {
        let connection = repo.languages;
        while (true) {
          for (const { node, size } of connection.edges) {
            if (!IGNORED_LANGUAGES.has(node.name)) {
              languages.set(node.name, (languages.get(node.name) ?? 0) + size);
            }
          }
          const cursor = nextCursor(connection.pageInfo);
          if (!cursor) break;
          const { node } = await graphql(languageQuery, { id: repo.id, after: cursor });
          connection = node.languages;
        }
      }
    }
    after = nextCursor(user.repositories.pageInfo);
  } while (after);

  const days = activity.contributionCalendar.weeks.flatMap(week =>
    week.contributionDays.map(({ date, contributionCount, contributionLevel }) => {
      const level = levels.indexOf(contributionLevel);
      if (level < 0) throw new Error(`Unexpected contribution level ${contributionLevel}.`);
      return { date, count: contributionCount, level };
    })
  );

  return {
    username,
    totalContributions: activity.contributionCalendar.totalContributions,
    commits: activity.totalCommitContributions,
    prs: activity.totalPullRequestContributions,
    issues: activity.totalIssueContributions,
    stars,
    repos,
    followers,
    languages: Object.fromEntries(languages),
    days,
    recent,
  };
}

export async function fetchPublicContributions(username, request = fetch) {
  const response = await request(`https://github.com/users/${encodeURIComponent(username)}/contributions`, {
    headers: { 'User-Agent': 'profile-cards' },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`GitHub contributions page returned HTTP ${response.status}.`);
  const html = await response.text();
  const totalMatch = html.match(/([\d,]+)\s+contributions?\s+in the last year/i);
  const tooltips = new Map();
  for (const m of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]+)<\/tool-tip>/g)) {
    tooltips.set(m[1], m[2]);
  }
  const days = [];
  for (const m of html.matchAll(/<td[^>]*class="ContributionCalendar-day"[^>]*>/g)) {
    const tag = m[0];
    const date = tag.match(/data-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    const id = tag.match(/id="([^"]+)"/)?.[1];
    const level = Number(tag.match(/data-level="(\d)"/)?.[1]);
    if (!date || !id || !Number.isInteger(level)) continue;
    const tip = tooltips.get(id) ?? '';
    const count = Number(tip.match(/(\d+)\s+contribution/i)?.[1] ?? 0);
    days.push({ date, count, level });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  const sum = days.reduce((acc, d) => acc + d.count, 0);
  const totalContributions = totalMatch ? Number(totalMatch[1].replaceAll(',', '')) : sum;
  return { totalContributions, days };
}

export async function fetchProfilePublic(username, request = fetch) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'profile-cards',
  };
  const getJson = async url => {
    const res = await request(url, { headers, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`GitHub REST ${url} returned HTTP ${res.status}.`);
    return res.json();
  };

  const [user, reposList, contrib] = await Promise.all([
    getJson(`https://api.github.com/users/${encodeURIComponent(username)}`),
    getJson(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner`),
    fetchPublicContributions(username, request),
  ]);

  const oneYearAgo = contrib.days[0]?.date ?? new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  const [commitsSearch, prsSearch, issuesSearch] = await Promise.all([
    getJson(`https://api.github.com/search/commits?q=${encodeURIComponent(`author:${username} committer-date:>=${oneYearAgo}`)}&per_page=1`),
    getJson(`https://api.github.com/search/issues?q=${encodeURIComponent(`author:${username} type:pr created:>=${oneYearAgo}`)}&per_page=1`),
    getJson(`https://api.github.com/search/issues?q=${encodeURIComponent(`author:${username} type:issue created:>=${oneYearAgo}`)}&per_page=1`),
  ]);

  const languages = new Map();
  let stars = 0;
  for (const repo of reposList) {
    stars += repo.stargazers_count ?? 0;
    if (repo.fork) continue;
    const repoLangs = await getJson(repo.languages_url);
    for (const [name, size] of Object.entries(repoLangs)) {
      if (!IGNORED_LANGUAGES.has(name)) {
        languages.set(name, (languages.get(name) ?? 0) + size);
      }
    }
  }

  return {
    username,
    totalContributions: contrib.totalContributions,
    commits: commitsSearch.total_count ?? 0,
    prs: prsSearch.total_count ?? 0,
    issues: issuesSearch.total_count ?? 0,
    stars,
    repos: user.public_repos ?? reposList.length,
    followers: user.followers ?? 0,
    languages: Object.fromEntries(languages),
    days: contrib.days,
    recent: [],
  };
}

async function main() {
  const { fetchAvatar } = await import('./avatar.mjs');
  const token = process.env.GITHUB_TOKEN?.trim() ?? '';
  const { username } = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'));
  const [data, avatar, events] = await Promise.all([
    token ? fetchProfileGraphQL(username, token) : fetchProfilePublic(username),
    fetchAvatar(username),
    fetchActivity(username, token),
  ]);
  data.recent = recentCommits(data.recent, events);
  const fallback = { ...data };
  data.avatar = avatar.toString('base64');
  const directory = new URL('./data/', import.meta.url);
  await mkdir(directory, { recursive: true });
  const temp = new URL(`github-${process.pid}.tmp`, directory);
  await writeFile(temp, JSON.stringify(data, null, 2) + '\n');
  await rename(temp, new URL('github.json', directory));
  await writeFile(new URL('./fallback.json', import.meta.url), JSON.stringify(fallback, null, 2) + '\n');
  console.log(
    `Fetched ${data.days.length} calendar days, ${data.totalContributions} contributions, ` +
    `${data.repos} repos, ${data.stars} stars for @${username} (${token ? 'GraphQL' : 'Public API'}).`
  );
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
