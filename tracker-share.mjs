// Tracker-side share API, mounted inside the existing tracker worker at /arctracker/__share/*.
// Auth is the tracker's own access-key cookie: the worker resolves the verified profile and every
// route requires the share bound to exactly that profile. Same-origin; no tokens in the client.
import {MAX,CAP,PART,uuid,now,enc,headers,json,no,date,id,opaque,exact,zone,profileId,input,bin,digest,encryptPart,sweep,trackerWindowAt,validateItems} from './shared.mjs';

export async function shareApi(req, env, profile, rest){
 if (!profileId(profile) || profile !== env.PILOT_EXPECTED_PROFILE || env.PILOT_ENABLED !== 'true') no();
 if (!['GET','HEAD'].includes(req.method) && req.headers.get('origin') !== new URL(req.url).origin) no(403);
 const key = /(?:^|;\s*)__Host-arc-share-copy=([-_A-Za-z0-9]{43})(?:;|$)/.exec(req.headers.get('cookie')||'')?.[1];
 if (!key) no();
 const copyHash = await digest(new TextEncoder().encode(key));
 const db = env.DB.withSession('first-primary'); const q = (s,...v) => db.prepare(s).bind(...v);
 const share = async states => {
  const s = await q(`SELECT * FROM share WHERE profile=? AND state IN(${states}) AND (expires IS NULL OR expires>?) AND id IN (SELECT share_id FROM source_copy WHERE profile=? AND nonce_hash=? AND connected=1)`, profile, now(),profile,copyHash).first();
  if (!s) no(); return s;
 };
 const windowOf = s => trackerWindowAt(new Date(), s.zone);
 const guard = (s, anchor) => { const w = windowOf(s); if (typeof anchor !== 'string' || anchor !== w.anchor) no(409); return w; };
 let m;

 if (rest === '/source/start' && req.method === 'POST') {
  const b = await input(req);
  if (!exact(b, ['zone','anchor']) || !zone(b.zone)) no(400);
  if (trackerWindowAt(new Date(), b.zone).anchor !== b.anchor) no(409);
  const ref = enc(crypto.getRandomValues(new Uint8Array(12))), t = now();
  await db.batch([
   q('DELETE FROM source_copy WHERE connected=0 AND expires<=?', t),
   q('INSERT INTO source_copy(ref,profile,nonce_hash,zone,expires) VALUES(?,?,?,?,?)',ref,profile,copyHash,b.zone,t+600),
  ]);
  return json(201,{ref,expires:t+600});
 }
 if (rest === '/source/finish' && req.method === 'POST') {
  const b = await input(req);
  if (!exact(b, ['ref']) || !/^[-_A-Za-z0-9]{16}$/.test(b.ref)) no(400);
  const t = now();
  const [bound] = await db.batch([
    q("UPDATE source_copy SET connected=1 WHERE ref=? AND profile=? AND nonce_hash=? AND expires>? AND connected=0 AND share_id IN (SELECT id FROM share WHERE state='pending' AND expires>? AND profile='') RETURNING share_id,zone",b.ref,profile,copyHash,t,t),
    q("UPDATE share SET profile=?,zone=(SELECT zone FROM source_copy WHERE ref=?) WHERE id=(SELECT share_id FROM source_copy WHERE ref=? AND profile=? AND nonce_hash=? AND connected=1 AND expires>?) AND state='pending' AND expires>? AND profile=''",profile,b.ref,b.ref,profile,copyHash,t,t),
  ]);
  if (!bound.results?.length) no();
  return json(200,{state:'pending'});
 }

 if (rest === '/state' && req.method === 'GET') {
  const s = await share("'pending','active'");
  const w = windowOf(s);
  const [items, photos] = await db.batch([
   q('SELECT day,habit,kind,event,added FROM item_consent WHERE share_id=? ORDER BY added LIMIT 100', s.id),
   q('SELECT id,event,day,habit,length,media_type,ready FROM photo WHERE share_id=? ORDER BY day LIMIT 100', s.id),
  ]);
  return json(200, {share:s.id, state:s.state, policy:s.photo_policy, anchor:w.anchor, collision:w.collision, dayPhotoEnabled: env.ALLOW_DAY_PHOTO === 'true', items:items.results, photos:photos.results});
 }

 if (rest === '/consent' || rest === '/add-items') {
  if (req.method !== 'POST') no();
  const initial = rest === '/consent';
  const s = await share(initial ? "'pending'" : "'active'");
  const b = await input(req); if (!exact(b, ['anchor','items'])) no(400);
  const w = guard(s, b.anchor);
  validateItems(b.items, w, env);
  if (initial && env.APPROVED_PHOTO_RETENTION !== 'manual') no(409);
  const n=now(), pairs=[];
  for(const item of b.items){
   // Store only the name that was part of the sender's review; no complete habit list.
   if(item.kind==='checkoff')pairs.push(q("INSERT OR IGNORE INTO item_label SELECT id,?,?,? FROM share WHERE id=? AND profile=? AND state='active' AND NOT EXISTS (SELECT 1 FROM item_consent WHERE share_id=? AND day=? AND habit=? AND kind='checkoff')",item.day,item.habit,item.label,s.id,profile,s.id,item.day,item.habit));
   pairs.push(q("INSERT OR IGNORE INTO item_consent SELECT id,?,?,?,?,? FROM share WHERE id=? AND profile=? AND state='active'",item.day,item.habit,item.kind,item.event,n,s.id,profile));
  }
  const results = await db.batch(initial ? [q("UPDATE share SET state='active', started=?, expires=NULL, photo_policy=? WHERE id=? AND profile=? AND state='pending' AND expires>?",n,env.APPROVED_PHOTO_RETENTION,s.id,profile,n),...pairs] : pairs);
  if(initial && results[0].meta.changes !== 1)no();
  const total=results.slice(initial?1:0).reduce((a,r)=>a+r.meta.changes,0);if(!total)no(409);
  return json(200, {state:'active'});
 }

 if (rest === '/checkoff' && req.method === 'POST') {
  const s = await share("'active'"); const w = windowOf(s);
  const b = await input(req);
  if (!exact(b, ['day','habit','event','checked','revision']) || (b.day !== w.today && b.day !== w.yesterday) || !id(b.habit) || !id(b.event) || typeof b.checked !== 'boolean' || !Number.isSafeInteger(b.revision) || b.revision < 1) no(400);
  if (!await q("SELECT 1 AS ok FROM item_consent WHERE share_id=? AND day=? AND habit=? AND kind='checkoff'", s.id, b.day, b.habit).first()) no();
  const r = await q("INSERT INTO checkoff SELECT id,?,?,?,?,? FROM share WHERE id=? AND state='active' ON CONFLICT(share_id,day,habit) DO UPDATE SET event=excluded.event, checked=excluded.checked, revision=excluded.revision WHERE excluded.revision>checkoff.revision", b.event, b.day, b.habit, +b.checked, b.revision, s.id).run();
  if (r.meta.changes !== 1) no(); return json(200, {saved:true});
 }

 if (rest === '/photos' && req.method === 'POST') {
  const s = await share("'active'"); const w = windowOf(s);
  const b = await input(req);
  if (!exact(b, ['day','habit','event','taken','mime','length','digests']) || (b.day !== w.today && b.day !== w.yesterday) || !id(b.habit) || !id(b.event) || !Number.isSafeInteger(b.taken) || b.taken > now() || !['image/jpeg','image/png'].includes(b.mime) || !Number.isSafeInteger(b.length) || b.length < 1 || b.length > MAX || !Array.isArray(b.digests) || b.digests.length !== Math.ceil(b.length/PART) || !b.digests.every(d => /^[-_A-Za-z0-9]{43}$/.test(d))) no(400);
  const expectedEvent=await digest(new TextEncoder().encode(JSON.stringify([b.day,b.habit,b.mime,b.length,b.digests])));
  if(b.event!==expectedEvent)no(400);
  const permit = await q("SELECT 1 AS ok FROM item_consent WHERE share_id=? AND day=? AND habit=? AND event=? AND (kind='existing-photo' OR (kind='day-photo' AND ?=1)) LIMIT 1",s.id,b.day,b.habit,b.event,env.ALLOW_DAY_PHOTO==='true'?1:0).first();
  if (!permit) no();
  if (b.habit === '_day' && (await q("SELECT COUNT(*) AS n FROM photo WHERE share_id=? AND day=? AND habit='_day'", s.id, b.day).first()).n >= 6) no(409);
  const rid = uuid(), n = now();
  const r = await q("INSERT OR IGNORE INTO photo(id,share_id,event,day,habit,length,media_type,expected,expires) SELECT ?,id,?,?,?,?,?,?,? FROM share WHERE id=? AND state='active' AND (SELECT COALESCE(SUM(length),0) FROM photo WHERE share_id=? AND (expires IS NULL OR expires>?))+?<=?", rid, b.event, b.day, b.habit, b.length, b.mime, JSON.stringify(b.digests), n+600, s.id, s.id, n, b.length, CAP).run();
  if (r.meta.changes !== 1) no(409); return json(201, {photo:rid});
 }

 if ((m = rest.match(/^\/photos\/([^/]+)(?:\/(\d|publish))?$/))) {
  const [, pid, part] = m; if (!opaque(pid)) no();
  const s = await share("'active'");
  if (req.method === 'DELETE' && !part) {
   const r = await q("DELETE FROM photo WHERE id=? AND share_id=? AND EXISTS(SELECT 1 FROM share WHERE id=? AND state='active')", pid, s.id, s.id).run();
   if (!r.meta.changes) no(); return json(200, {removed:true});
  }
  if (req.method === 'PUT' && /^\d$/.test(part||'')) {
   const p = await q('SELECT * FROM photo WHERE id=? AND share_id=? AND ready=0 AND expires>?', pid, s.id, now()).first(), i = Number(part);
   if (!p || i*PART >= p.length) no();
   const bytes = await bin(req, PART), expected = Math.min(PART, p.length - i*PART);
   const sha = await digest(bytes); if (bytes.length !== expected || sha !== JSON.parse(p.expected)[i]) no(422);
   const {nonce, ciphertext} = await encryptPart(env, p, i, bytes);
   const r = await q("INSERT OR IGNORE INTO part SELECT p.id,?,?,?,? FROM photo p JOIN share s ON p.share_id=s.id WHERE p.id=? AND p.ready=0 AND p.expires>? AND s.state='active'", i, nonce, ciphertext, sha, pid, now()).run();
   if (r.meta.changes !== 1 && !await q("SELECT 1 AS ok FROM part t JOIN photo p ON p.id=t.photo_id JOIN share s ON s.id=p.share_id WHERE t.photo_id=? AND t.ix=? AND t.digest=? AND p.ready=0 AND p.expires>? AND s.state='active'", pid, i, sha, now()).first()) no();
   return new Response(null, {status:204, headers});
  }
  if (req.method === 'POST' && part === 'publish') {
   const n = now();
   const r = await q("UPDATE photo SET ready=1, expires=NULL WHERE id=? AND share_id=? AND ready=0 AND expires>? AND EXISTS(SELECT 1 FROM share WHERE id=? AND state='active') AND (SELECT COUNT(*) FROM part WHERE photo_id=?)=CAST((length+?-1)/? AS INTEGER)", pid, s.id, n, s.id, pid, PART, PART).run();
   if (r.meta.changes !== 1) no(409); return json(200, {published:true});
  }
  no();
 }

 if (rest === '/revoke' && req.method === 'POST') {
  const s = await share("'active'");
  await db.batch([
   q("UPDATE share SET state='revoked', plans=NULL WHERE id=? AND profile=?", s.id, profile),
   q('DELETE FROM item_consent WHERE share_id=?', s.id),
   q('DELETE FROM item_label WHERE share_id=?',s.id),
   q('DELETE FROM checkoff WHERE share_id=?', s.id),
   q('DELETE FROM photo WHERE share_id=?', s.id),
  ]);
  return json(200, {revoked:true});
 }

 no();
}
