// Reads your projects from GitHub: when you last pushed, your latest change, and each PROGRESS.md.
// It uses a key that can only look, and nothing it reads is kept on the server. The files are sent
// on as they are, and the browser finds the steps in them, so the server hardly has to work.

const REPOS = 50;
const LONGEST = 200000; // characters of a file that are sent on
const FILES = ['PROGRESS.md', 'progress.md', 'docs/PROGRESS.md', 'TODO.md'];
const MACHINE = /^(?:dependabot|renovate)\/|^gh-pages$/; // branches that programs push to
const DAY = 864e5;

const LIST = `{ viewer { repositories(first: ${REPOS}, ownerAffiliations: OWNER, isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) { nodes {
  id databaseId name nameWithOwner url homepageUrl isArchived pushedAt defaultBranchRef { ...branch }
  refs(refPrefix: "refs/heads/", first: 100) { nodes { ...branch } }
} } } }
fragment branch on Ref { name target { oid ... on Commit { committedDate messageHeadline } } }`;

/** What went wrong, in words for the log and in words for the page. */
const problem = (message, bad) => Object.assign(new Error(message), { status: bad ? 409 : 502, says: bad ? "GitHub doesn't accept Araw's key any more, so it needs a new one." : "GitHub can't be reached right now." });

async function ask(env, url, query) {
  // A stand-in can be used on your own computer, and only there.
  const at = (url?.hostname === 'localhost' && env.PRETEND_GITHUB) || 'https://api.github.com/graphql';
  const response = await fetch(at, {
    method: 'POST', signal: AbortSignal.timeout(12000), body: JSON.stringify({ query }),
    headers: { authorization: `Bearer ${env.GITHUB_KEY}`, 'content-type': 'application/json', 'user-agent': 'araw' },
  }).catch((error) => { throw problem(`GitHub didn't answer: ${error.message}`); });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer?.data) throw problem(`GitHub answered ${response.status} ${answer?.message ?? answer?.errors?.[0]?.message ?? ''}`.trim(), response.status === 401);
  return answer.data;
}

/** "flood-map" reads better as "Flood map". A name with capitals is left as it was written. */
function tidy(name) {
  const words = name.replace(/[-_.]+/g, ' ').trim() || name;
  return words === words.toLowerCase() ? words[0].toUpperCase() + words.slice(1) : words;
}
const web = (address) => (/^https?:\/\//i.test(address ?? '') ? address : undefined);

/** The branch you worked on last, which is where the newest steps are. */
function latest(repo) {
  // The main one is asked for by name, since a project with very many branches doesn't list them all.
  const branches = [repo.defaultBranchRef, ...(repo.refs?.nodes ?? [])].filter((b) => b?.target?.committedDate);
  const yours = branches.filter((b) => !MACHINE.test(b.name));
  const main = repo.defaultBranchRef?.name;
  return (yours.length ? yours : branches).sort((a, b) => Date.parse(b.target.committedDate) - Date.parse(a.target.committedDate) || (b.name === main) - (a.name === main))[0];
}

export async function readRepos(env, { url, now = Date.now() } = {}) {
  const repos = ((await ask(env, url, LIST)).viewer?.repositories?.nodes ?? []).filter((r) => r && latest(r)); // an empty one has nothing to show
  if (!repos.length) return [];
  // A second question for the files, from the latest branch first and then from the main one.
  const places = (r) => [latest(r).target.oid, ...(latest(r).name === r.defaultBranchRef?.name ? [] : ['HEAD'])].flatMap((at) => FILES.map((file) => [at, file]));
  const found = await ask(env, url, `{ ${repos.map((r, i) => `r${i}: node(id: ${JSON.stringify(r.id)}) { ... on Repository { ${
    places(r).map(([at, file], k) => `f${k}: object(expression: ${JSON.stringify(`${at}:${file}`)}) { ...words }`).join(' ')} } }`).join('\n')} }
    fragment words on Blob { text }`);
  return repos.map((r, i) => {
    const { name: branch, target } = latest(r);
    const k = places(r).findIndex((_, n) => found[`r${i}`]?.[`f${n}`]?.text);
    const last = Date.parse(target.committedDate) || Date.parse(r.pushedAt);
    return {
      id: `gh-${r.databaseId}`, repo: r.nameWithOwner, name: tidy(r.name), last,
      // The newest eight are always out at sea. Older ones wait under "not shown".
      shown: !r.isArchived && (i < 8 || now - last < 30 * DAY),
      archived: r.isArchived || undefined,
      ...(k >= 0 && { file: places(r)[k][1], text: found[`r${i}`][`f${k}`].text.slice(0, LONGEST) }),
      change: { text: target.messageHeadline, branch: branch === r.defaultBranchRef?.name ? undefined : branch },
      url: web(r.url), site: web(r.homepageUrl),
    };
  }).sort((a, b) => b.last - a.last);
}
