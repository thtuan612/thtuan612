// Fetches public GitHub data with the GraphQL API and saves it to profile/data/github.json.
// Without GITHUB_TOKEN it prints a message and exits cleanly (render.mjs then uses sample data).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(fs.readFileSync(path.join(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping fetch. render.mjs will use sample data.');
  process.exit(0);
}

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(`GitHub API errors: ${JSON.stringify(json.errors)}`);
  return json.data;
}

const login = config.username;

// 1) profile basics + counts
const basics = await gql(
  `query($login:String!){ user(login:$login){
     login name createdAt
     followers{ totalCount }
     pullRequests{ totalCount }
     issues{ totalCount }
     repositories(ownerAffiliations:OWNER, privacy:PUBLIC){ totalCount }
   } }`,
  { login },
);
const user = basics.user;
if (!user) throw new Error(`User ${login} not found`);

// 2) stars + languages from own, non-fork public repos (paginated)
let stars = 0;
const langs = new Map();
let cursor = null;
for (let page = 0; page < 20; page++) {
  const d = await gql(
    `query($login:String!,$after:String){ user(login:$login){
       repositories(ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false, first:100, after:$after){
         pageInfo{ hasNextPage endCursor }
         nodes{ stargazerCount languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } } }
       } } }`,
    { login, after: cursor },
  );
  const repos = d.user.repositories;
  for (const r of repos.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) {
      const cur = langs.get(e.node.name) || { name: e.node.name, color: e.node.color, size: 0 };
      cur.size += e.size;
      langs.set(e.node.name, cur);
    }
  }
  if (!repos.pageInfo.hasNextPage) break;
  cursor = repos.pageInfo.endCursor;
}

// 3) contributions, one calendar per year (API limit: 1 year per range)
const startYear = new Date(user.createdAt).getUTCFullYear();
const nowYear = new Date().getUTCFullYear();
const now = new Date();
let q = '';
for (let y = startYear; y <= nowYear; y++) {
  const from = `${y}-01-01T00:00:00Z`;
  const to = y === nowYear ? now.toISOString() : `${y}-12-31T23:59:59Z`;
  q += `y${y}: contributionsCollection(from:"${from}", to:"${to}"){
          totalCommitContributions restrictedContributionsCount
          contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } }
        }\n`;
}
const contrib = await gql(`query($login:String!){ user(login:$login){ ${q} } }`, { login });
let commits = 0;
const days = new Map();
for (let y = startYear; y <= nowYear; y++) {
  const c = contrib.user[`y${y}`];
  commits += c.totalCommitContributions + c.restrictedContributionsCount;
  for (const w of c.contributionCalendar.weeks)
    for (const d of w.contributionDays) days.set(d.date, d.contributionCount);
}

const out = {
  generatedAt: now.toISOString(),
  login: user.login,
  followers: user.followers.totalCount,
  commits,
  prs: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  stars,
  repos: user.repositories.totalCount,
  languages: [...langs.values()].sort((a, b) => b.size - a.size),
  days: [...days.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, c]) => [d, c]),
};

fs.mkdirSync(path.join(here, 'data'), { recursive: true });
fs.writeFileSync(path.join(here, 'data', 'github.json'), JSON.stringify(out));
console.log(`Saved profile/data/github.json (${out.days.length} days, ${out.languages.length} languages).`);
