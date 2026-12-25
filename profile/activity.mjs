const limit = 6;
const isRepo = name => /^[\w.-]+\/[\w.-]+$/.test(name);
const isSha = sha => /^[\da-f]{40}$/i.test(sha);
const isPublic = repo => repo?.private === false && (!repo.visibility || repo.visibility === 'public');
const isBot = user => user?.type === 'Bot' || /\[bot\]$/i.test(user?.login ?? user?.name ?? '');

function workflowUpdate(repo, owner, message) {
  return repo.toLowerCase() === `${owner}/${owner}` &&
    /^(chore: refresh profile cards|update profile readme)$/i.test(message);
}

export function recentCommits(...sources) {
  const distinct = new Map();
  for (const item of sources.flat()) {
    if (!distinct.has(item.sha)) distinct.set(item.sha, item);
  }
  return [...distinct.values()]
    .sort((a, b) => b.date.localeCompare(a.date) || a.sha.localeCompare(b.sha))
    .slice(0, limit);
}

export function branchCommits(username, repo, branches) {
  const owner = username.toLowerCase();
  const results = [];
  for (const { name, target } of branches) {
    for (const item of target?.history?.nodes ?? []) {
      const { oid: sha, author, committer, committedDate, messageHeadline } = item;
      if (repo.isFork && author?.user?.login?.toLowerCase() !== owner) continue;
      if ([author, committer, author?.user, committer?.user].some(isBot)) continue;
      const message = messageHeadline.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim();
      if (!message || workflowUpdate(repo.nameWithOwner, owner, message)) continue;
      results.push({
        sha,
        repo: repo.nameWithOwner,
        message,
        date: new Date(committedDate).toISOString(),
        branch: name,
      });
    }
  }
  return recentCommits(results);
}

export async function fetchActivity(username, token = '', request = fetch) {
  const owner = username.toLowerCase();
  const matches = user => user?.login?.toLowerCase() === owner;
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'profile-cards',
  };
  if (token) headers.Authorization = 'Bearer ' + token;

  async function get(path, optional = false) {
    const response = await request('https://api.github.com/' + path, {
      headers,
      signal: AbortSignal.timeout(15000),
    });
    if (optional && [403, 404, 409, 422].includes(response.status)) return null;
    if (!response.ok) throw new Error('GitHub activity API returned HTTP ' + response.status);
    return response.json();
  }

  const commits = new Map();
  const visibility = new Map();

  function add(item, repo, branch = null) {
    const { sha, author, committer, commit } = item;
    if (!isSha(sha) || !isRepo(repo) || (!branch && !matches(author))) return;
    if ([author, committer, commit?.author, commit?.committer].some(isBot)) return;
    const message = commit?.message?.split(/[\r\n]/, 1)[0]
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim();
    if (!message || !Number.isFinite(Date.parse(commit.committer?.date))) return;
    if (workflowUpdate(repo, owner, message)) return;
    const date = new Date(commit.committer.date).toISOString();
    commits.set(sha, { sha, repo, message, date, branch });
  }

  const query = encodeURIComponent(`author:${username} is:public`);
  for (let page = 1; page <= 3 && commits.size < limit; page++) {
    const result = await get(`search/commits?q=${query}&sort=committer-date&order=desc&per_page=30&page=${page}`);
    for (const item of result.items ?? []) {
      if (!isPublic(item.repository)) continue;
      const repo = item.repository.full_name;
      visibility.set(repo, true);
      add(item, repo, item.repository.default_branch ?? 'main');
    }
    if (page * 30 >= result.total_count || !result.items?.length) break;
  }

  const newest = () => [...commits.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
  const events = await get(`users/${encodeURIComponent(username)}/events/public?per_page=100`, true) ?? [];
  let missing = 0;
  const seen = new Set();
  for (const event of events) {
    if (event.type !== 'PushEvent' || event.public !== true || !matches(event.actor)) continue;
    const repo = event.repo?.name;
    const { ref, head } = event.payload ?? {};
    if (!isRepo(repo) || !ref?.startsWith('refs/heads/') || !isSha(head) || seen.has(head)) continue;
    seen.add(head);
    const branch = ref.slice('refs/heads/'.length);
    if (commits.has(head)) {
      if (commits.get(head).repo === repo) commits.get(head).branch = branch;
      continue;
    }
    if (commits.size >= limit && Date.parse(event.created_at) < Date.parse(newest().at(-1).date)) continue;
    if (missing++ >= 12) continue;
    if (!visibility.has(repo)) visibility.set(repo, isPublic(await get('repos/' + repo, true)));
    if (!visibility.get(repo)) continue;
    const item = await get(`repos/${repo}/commits/${head}`, true);
    if (item?.sha === head) add(item, repo, branch);
  }
  return newest();
}
