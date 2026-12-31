// A tiny static server for local use. It doesn't save anything online: server/ does that.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRepos } from '../server/github.js';
import { readProjects } from './projects.js';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const port = Number(process.env.PORT) || 4173;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.webmanifest': 'application/manifest+json',
};

/** With a GitHub key in .dev.vars, projects that aren't on this computer show up too: { repos, problem } */
let last = { at: 0 };
async function onGitHub() {
  const GITHUB_KEY = (await readFile(new URL('../.dev.vars', import.meta.url), 'utf8').catch(() => '')).match(/^GITHUB_KEY="?([^"\r\n]+)/m)?.[1];
  if (!GITHUB_KEY) return {};
  // Two pages that ask at the same time wait for the same answer. A new key is tried at once.
  if (last.key !== GITHUB_KEY || Date.now() - last.at > 120000) {
    last = { key: GITHUB_KEY, at: Date.now(), answer: readRepos({ GITHUB_KEY }).then((repos) => ({ repos }), (error) => { console.error(error.message); return { problem: error.says }; }) };
  }
  return last.answer;
}

/** Your project list is for this page only. Other sites open in the browser can't ask for it. */
const isOurs = ({ headers }) => [`localhost:${port}`, `127.0.0.1:${port}`].includes(headers.host) && ['same-origin', undefined].includes(headers['sec-fetch-site']);

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path === '/local/projects.json') {
      if (!isOurs(req)) { res.writeHead(403, { 'content-type': 'text/plain' }); return res.end('Not allowed'); }
      const [projects, github] = await Promise.all([readProjects(), onGitHub()]);
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'cross-origin-resource-policy': 'same-origin' });
      return res.end(JSON.stringify({ projects, ...github }));
    }
    if (path === '/api/me') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"server":false}'); }
    const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(normalize(root).replace(/[\\/]$/, '') + sep)) throw new Error('outside root');
    const page = extname(file) ? file : `${file}.html`; // "/about" is about.html, as it is online
    const body = await readFile(page);
    res.writeHead(200, { 'content-type': types[extname(page)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    const body = await readFile(join(root, '404.html')).catch(() => 'Not found');
    res.writeHead(404, { 'content-type': types['.html'] });
    res.end(body);
  }
}).listen(port, '127.0.0.1', () => console.log(`Araw is running at http://localhost:${port}`));
