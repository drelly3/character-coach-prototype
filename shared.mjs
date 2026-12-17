// Shared core for the Arc Tracker private one-pair share.
// Three deployment surfaces share one D1 database:
//  - tracker worker (animemindset.com/arctracker): sender data API, authed by the tracker's own
//    access-key cookie (same-origin, no third-party cookies, no extra tokens);
//  - sender Pages site (Access OTP admits only the sender email): person routes (redeem, bind start);
//  - viewer Pages site (Access OTP admits only the viewer email): read-only view + invites.
export const MAX = 2000000, CAP = 48000000, PART = 524288;
const te = new TextEncoder();
export const uuid = () => crypto.randomUUID();
export const now = () => Math.floor(Date.now() / 1000);
export const enc = a => { const b = new Uint8Array(a); if (b.toBase64) return b.toBase64({alphabet:'base64url',omitPadding:true}); let t=''; for (let i=0;i<b.length;i+=8192) t+=String.fromCharCode(...b.subarray(i,i+8192)); return btoa(t).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''); };
export const dec = s => Uint8Array.fromBase64 ? Uint8Array.fromBase64(s,{alphabet:'base64url'}) : Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0));
const str = s => JSON.parse(new TextDecoder().decode(dec(s)));
export const digest = async a => enc(await crypto.subtle.digest('SHA-256', a));
export const headers = {'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'",'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
export const json = (status, data, extra={}) => Response.json(data, {status, headers:{...headers,...extra}});
export const no = (status=404) => { throw status; };
export const date = s => typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
export const id = s => typeof s==='string' && /^[A-Za-z0-9._-]{1,96}$/.test(s);
export const opaque = s => typeof s==='string' && /^[0-9a-f-]{36}$/.test(s);
export const exact = (x,ks) => x && typeof x==='object' && !Array.isArray(x) && Object.keys(x).length===ks.length && ks.every(k=>Object.hasOwn(x,k));
export const zone = s => typeof s==='string' && s.length>2 && s.length<64 && /^[A-Za-z0-9_+\-/]+$/.test(s);
export const profileId = s => typeof s==='string' && /^[a-f0-9]{64}$/.test(s);

let certCache = new Map();
async function accessKeys(issuer, env){
 if (env.ACCESS_TEST_JWK) return [JSON.parse(env.ACCESS_TEST_JWK)];
 const hit = certCache.get(issuer); if (hit && hit.until > Date.now()) return hit.keys;
 const r = await fetch(issuer + '/cdn-cgi/access/certs'); if (!r.ok) no(401);
 const keys = (await r.json()).keys; if (!Array.isArray(keys)) no(401);
 certCache.set(issuer, {keys, until: Date.now()+300000}); return keys;
}
// Verify a Cloudflare Access assertion for one gated site and require one exact email.
export async function verifyAccess(token, env, expectedEmail){
 try {
  if (!token || token.length > 12000) no(401);
  const [head, body, sig, ...extra] = token.split('.'); if (extra.length || !sig) no(401);
  const h = str(head), p = str(body);
  if (h.alg !== 'RS256' || typeof h.kid !== 'string') no(401);
  const t = now();
  if (p.iss !== env.ACCESS_ISSUER || !Array.isArray(p.aud) || !p.aud.includes(env.ACCESS_AUD) || !Number.isSafeInteger(p.exp) || p.exp <= t || !Number.isSafeInteger(p.nbf) || p.nbf > t || !id(p.sub)) no(401);
  if (typeof p.email !== 'string' || p.email.toLowerCase() !== expectedEmail.toLowerCase()) no(401);
  const keys = await accessKeys(env.ACCESS_ISSUER, env);
  const jwk = keys.find(k => k.kid === h.kid && k.kty === 'RSA'); if (!jwk) no(401);
  const key = await crypto.subtle.importKey('jwk', jwk, {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, dec(sig), te.encode(head+'.'+body))) no(401);
  return {sub: p.sub, email: p.email.toLowerCase()};
 } catch (e) { if (typeof e === 'number') throw e; no(401); }
}

export const bin = async (req, max) => { const announced = req.headers.get('content-length'); if (announced !== null && (!/^\d+$/.test(announced) || +announced > max)) no(413); const rd = req.body?.getReader(); if (!rd) no(400); let size=0, chunks=[]; while (true) { const {done, value} = await rd.read(); if (done) break; if ((size += value.length) > max) { await rd.cancel(); no(413); } chunks.push(value); } const out = new Uint8Array(size); let i=0; for (const a of chunks) { out.set(a, i); i += a.length; } return out; };
export const input = async r => { if (r.headers.get('content-type')?.split(';')[0] !== 'application/json') no(415); try { return JSON.parse(new TextDecoder().decode(await bin(r, 8192))); } catch (e) { no(typeof e === 'number' ? e : 400); } };

let mediaKey;
const aes = env => mediaKey ??= crypto.subtle.importKey('raw', dec(env.PILOT_MEDIA_KEY_V2 || (env.ACCESS_TEST_JWK ? env.MEDIA_KEY : "")), 'AES-GCM', false, ['encrypt','decrypt']);
const alg = (iv, p, i) => ({name:'AES-GCM', iv, additionalData: te.encode(`arc-photo-v1:${p.share_id}:${p.id}:${i}`)});
export const encryptPart = async (env, photo, i, bytes) => { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = await crypto.subtle.encrypt(alg(iv, photo, i), await aes(env), bytes); return {nonce: enc(iv), ciphertext: enc(c)}; };
export const decryptPart = async (env, photo, i, nonce, ciphertext) => crypto.subtle.decrypt(alg(dec(nonce), photo, i), await aes(env), dec(ciphertext));

export async function sweep(env){
 const db = env.DB.withSession('first-primary'), n = now(), q = (s,...v) => db.prepare(s).bind(...v);
 await db.batch([
  q("UPDATE share SET state='revoked', plans=NULL WHERE state='pending' AND expires<=?", n),
  q('DELETE FROM invite WHERE expires<=?', n),
  q('DELETE FROM sender_handoff WHERE expires<=? OR used=1', n),
  q("DELETE FROM checkoff WHERE share_id IN(SELECT id FROM share WHERE state='revoked')"),
  q("DELETE FROM photo WHERE expires<=? OR share_id IN(SELECT id FROM share WHERE state='revoked')", n),
 ]);
}

// The sender's own tracker window, computed server-side from the zone recorded at bind time.
// Matches www/sharing-pilot-source.mjs trackerWindowAt so the client review and the server agree.
export function trackerWindowAt(at, sourceZone){
 if (!(at instanceof Date) || !Number.isFinite(at.getTime())) no(400);
 let parts;
 try { parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:sourceZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(at).map(p=>[p.type,p.value])); }
 catch { no(400); }
 const local = parts.year+'-'+parts.month+'-'+parts.day, today = at.toISOString().slice(0,10);
 const yesterday = new Date(Date.parse(local+'T00:00:00Z')-864e5).toISOString().slice(0,10);
 return {today, yesterday, anchor: today+'/'+local, collision: today===yesterday};
}

// Consent item validation shared by consent and add-items. Day photos stay disabled in production
// until the separate scoped review; the category exists for synthetic coverage only.
export function validateItems(items, window, env){
 if (!Array.isArray(items) || items.length < 1 || items.length > 24) no(400);
 const seen = new Set();
 for (const d of items) {
  if (!exact(d, d?.kind==='checkoff'?['day','mode','habit','kind','event','label']:['day','mode','habit','kind','event']) || !['today','yesterday'].includes(d.mode) || d.day !== window[d.mode] || (window.collision && d.mode === 'yesterday') || !id(d.habit)) no(400);
  if (!['checkoff','existing-photo','day-photo'].includes(d.kind)) no(400);
  if (d.kind === 'day-photo' && env.ALLOW_DAY_PHOTO !== 'true') no(400);
  if ((d.kind === 'day-photo') !== (d.habit === '_day')) no(400);
  // Day photos and existing habit photos are consented individually, by their exact event id.
  if ((d.kind === 'existing-photo' || d.kind === 'day-photo') ? !id(d.event) : d.event !== '') no(400);
  if(d.kind==='checkoff' && (typeof d.label!=='string'||d.label.trim()!==d.label||!d.label.length||d.label.length>60||/[\x00-\x1f\x7f]/.test(d.label)))no(400);
  const union = [d.day, d.habit, d.kind, d.event].join(':'); if (seen.has(union)) no(400); seen.add(union);
 }
}
