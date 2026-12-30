// Asks for the server's secrets and keeps them in .dev.vars, which git ignores. What you paste is
// never shown on screen. "node scripts/secrets.js github" asks only for the key to your projects.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = process.env.SECRETS_FILE ?? fileURLToPath(new URL('../.dev.vars', import.meta.url));
const { stdin, stdout } = process;

let waiting = ''; // typed or pasted, but not read yet
let ended = false;
let wake = () => {};
stdin.setEncoding('utf8');
stdin.on('data', (chunk) => { waiting += chunk; wake(); });
stdin.on('end', () => { ended = true; wake(); });

/** One line from the keyboard. A hidden one shows a dot for each character. */
async function ask(question, hidden) {
  stdout.write(question);
  let typed = '';
  for (;;) {
    // Some terminals wrap what you paste in markers.
    waiting = waiting.replace(/\x1b\[[0-9;]*[A-Za-z~]/g, '');
    const c = waiting[0];
    if (c === undefined) {
      if (ended) { stdout.write('\nStopped. Nothing was saved.\n'); process.exit(1); }
      await new Promise((resolve) => { wake = resolve; });
      continue;
    }
    waiting = waiting.slice(c === '\r' && waiting[1] === '\n' ? 2 : 1);
    if (c === '\u0003') { stdout.write('\nStopped. Nothing was saved.\n'); process.exit(1); }
    if (c === '\r' || c === '\n') { stdout.write('\n'); return typed.trim(); }
    if (c === '\b' || c === '\u007f') {
      if (typed) { typed = typed.slice(0, -1); stdout.write('\b \b'); }
    } else if (c >= ' ') { typed += c; stdout.write(hidden ? '•' : c); }
  }
}
async function until(question, hidden, right, hint) {
  for (;;) {
    const answer = await ask(question, hidden);
    if (right(answer)) return answer;
    stdout.write(`${hint}\n\n`);
  }
}

stdin.setRawMode?.(true);
const kept = existsSync(FILE) ? Object.fromEntries(readFileSync(FILE, 'utf8').split(/\r?\n/).map((line) => line.match(/^(\w+)="?(.*?)"?$/)?.slice(1)).filter(Boolean)) : {};

const write = (values) => writeFileSync(FILE, `${Object.entries(values).map(([name, value]) => `${name}="${value}"`).join('\n')}\n`, { mode: 0o600 });

if (process.argv[2] === 'github') {
  stdout.write('\nThis key lets Araw look at your projects on GitHub. It stays in a private file on this computer.\n\n');
  const GITHUB_KEY = await until('Paste the token from GitHub, then Enter: ', true, (s) => /^github_pat_\w{40,}$/.test(s), 'A fine-grained token starts with github_pat_. Copy it again from GitHub and paste it here.');
  write({ ...kept, GITHUB_KEY });
  stdout.write('\nSaved. You can close this and go back to the chat.\n');
  process.exit(0);
}

stdout.write('\nAraw needs two things. They stay in a private file on this computer.\n\n');
const email = await until('1. The Google account you use with Araw, then Enter: ', false, (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s), "That doesn't look like an email address. Try again.");
const secret = await until('2. Paste the client secret from Google, then Enter: ', true, (s) => /^GOCSPX-[\w-]{20,}$/.test(s), 'A client secret starts with GOCSPX-. Copy it again from Google and paste it here.');

// The key that locks the Google sign-in is made here once. A new one would sign every device out.
write({ ...kept, GOOGLE_CLIENT_SECRET: secret, OWNER_EMAIL: email, VAULT_KEY: kept.VAULT_KEY || randomBytes(32).toString('base64') });
stdout.write('\nSaved. You can close this and go back to the chat.\n');
process.exit(0);
