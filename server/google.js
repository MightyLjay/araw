// The part of Google sign-in that needs the client secret: trading a code for a key, and a key for
// a pass that lasts an hour.
import { GOOGLE_CLIENT_ID } from '../public/js/config.js';
import { fingerprint } from './vault.js';

const SCOPES = [
  'openid', 'email',
  'https://www.googleapis.com/auth/calendar.events.owned',
  'https://www.googleapis.com/auth/gmail.metadata',
].join(' ');

/** Google's addresses. A stand-in can be used on your own computer, and only there. */
function addresses(env, url) {
  const pretend = url.hostname === 'localhost' && env.PRETEND_GOOGLE;
  return pretend
    ? { window: `${pretend}/auth`, token: `${pretend}/token`, revoke: `${pretend}/revoke` }
    : { window: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke' };
}
const comeBackTo = (url) => `${url.origin}/api/google/callback`;

/** Where to send the browser. `ask` shows Google's permission boxes again, which also brings a new key. */
export async function signInAddress(env, url, { state, verifier, ask }) {
  return `${addresses(env, url).window}?${new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID, redirect_uri: comeBackTo(url), response_type: 'code', scope: SCOPES,
    access_type: 'offline', state, code_challenge: await fingerprint(verifier), code_challenge_method: 'S256', ...(ask && { prompt: 'consent' }),
  })}`;
}

async function token(env, url, fields) {
  const response = await fetch(addresses(env, url).token, {
    method: 'POST', signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...fields }),
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(`Google answered ${response.status} ${answer.error ?? ''}`.trim()), { code: answer.error });
  return answer;
}
export const tradeCode = (env, url, code, verifier) => token(env, url, { grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: comeBackTo(url) });
export const renew = (env, url, key) => token(env, url, { grant_type: 'refresh_token', refresh_token: key });
export const revoke = (env, url, key) => fetch(addresses(env, url).revoke, { method: 'POST', signal: AbortSignal.timeout(10000), body: new URLSearchParams({ token: key }) });

/** Who signed in. The note came straight from Google, so its contents are checked but not its signature. */
export function whoIs(note, now) {
  const part = note?.split('.')[1]?.replaceAll('-', '+').replaceAll('_', '/');
  if (!part) return null;
  let claims;
  try { claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0)))); } catch { return null; }
  const fromGoogle = ['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) && claims.aud === GOOGLE_CLIENT_ID && claims.exp * 1000 > now;
  return fromGoogle && claims.sub && claims.email_verified === true ? { id: claims.sub, email: String(claims.email).toLowerCase() } : null;
}
