import { shareApi } from "./tracker-share.mjs";
// Access key lock for the coach app (named keys supported).
// Set LOCKED back to true to require keys again; the COACH_KEYS secret and all key handling stay in place.
// Serves the coach prototype from ./www behind a server-side access key.
// Valid keys live in the COACH_KEYS secret (comma or line separated, KEY=Name per person). Nothing from ./www is returned
// without a valid key cookie, so the app files and code are not reachable by guessing URLs.
// On animemindset.com this Worker answers /arctracker*, so that prefix is stripped before
// looking up files; on workers.dev the files sit at the root.
const COOKIE = "cc_access";
const LOCKED = true;
const PREFIX = "/arctracker";

async function sha256(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
// Separate the browser storage namespace from the credential used by the gate.
const profileId = (sessionHash) => sha256("arc-tracker:browser-profile:v1:" + sessionHash);
async function validHashes(env) {
  // each entry is KEY or KEY=Name (the name is only a label for whoever was given that key)
  const keys = String(env.COACH_KEYS || "").split(/[,\n]/).map((e) => e.split("=")[0].trim().toUpperCase()).filter(Boolean);
  return Promise.all(keys.map(sha256));
}
async function ownerCoachAllowed(env, cookie) {
  // The deployment must explicitly configure exactly one existing owner label.
  const label = String(env.COACH_AI_OWNER_LABEL || "").trim();
  if (!label || !cookie) return false;
  const matches = String(env.COACH_KEYS || "").split(/[,\n]/).map(row=>{
    const split = row.indexOf("=");
    return split < 1 ? null : {key:row.slice(0,split).trim().toUpperCase(),label:row.slice(split+1).trim()};
  }).filter(x=>x?.key && x.label===label);
  return matches.length===1 && await sha256(matches[0].key)===cookie;
}
function cookieOf(request) {
  const m = (request.headers.get("Cookie") || "").match(new RegExp("(?:^|;\\s*)" + COOKIE + "=([a-f0-9]{64})"));
  return m ? m[1] : "";
}
function setCookie(hash) {
  return `${COOKIE}=${hash}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`;
}
function gate(action, error, status, switching = false) {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Arc Tracker</title>
<style>body{margin:0;background:#121826;color:#F4F7FB;font:16px Inter,system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center}#promo-slot:empty{display:none}
.b{width:100%;max-width:360px;padding:24px;text-align:center}h1{font-size:22px;margin:0 0 8px}p{color:#9AA7BD;margin:0 0 20px}
input{width:100%;box-sizing:border-box;padding:14px;border-radius:8px;border:1px solid #2BDCFF;background:#1D2638;color:#F4F7FB;font-size:16px;text-align:center}
button{width:100%;margin-top:10px;padding:14px;border-radius:8px;border:1px solid #2BDCFF;background:#17404f;color:#2BDCFF;font-weight:700;font-size:15px}
.request{margin:20px 0 0}.request a{color:#2BDCFF}.e{color:#ff8a8a;margin-top:12px;font-size:14px}</style></head><body><form class="b" method="POST" action="${action}">
<section id="promo-slot"><!-- promo video + highlights go here; public files live under /promo/ --></section>
<h1>${switching ? "Switch access key" : "Enter your access key"}</h1><p>${switching ? "Enter the access key for the tracker you want to open. Other trackers stay saved on this device." : "Arc Tracker is live. Enter your key to choose your Coach."}</p>
<input name="key" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" autofocus><button type="submit">Unlock</button>
${error ? '<div class="e">That key did not work.</div>' : ""}
<p class="request">Don't have a key yet? <a href="mailto:Contact@joinkaminari.com?subject=Arc%20Tracker%20access%20request">Request access</a>.</p></form></body></html>`;
  return new Response(html, { status: status || (error ? 401 : 200), headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const hasPrefix = url.pathname === PREFIX || url.pathname.startsWith(PREFIX + "/");
    const base = hasPrefix ? PREFIX : "";
    let path = hasPrefix ? url.pathname.slice(PREFIX.length) || "/" : url.pathname;
    const production = url.origin === 'https://animemindset.com' && hasPrefix;
    const cutover = production && env.ARCTRACKER_EMAIL_CUTOVER === 'true';
    const transfer = cutover || (production && env.ARCTRACKER_EMAIL_CUTOVER === 'recovery' && url.searchParams.get('legacy') === '1');
    const recoveryUrl = base + '/?legacy=1';
    // Only the ordinary entry changes. Existing Home Screen installs launch index.html on this origin.
    if (cutover && ['GET','HEAD'].includes(request.method)) {
      if (path === '/' && !url.searchParams.has('key') && url.searchParams.get('legacy') !== '1') {
        return new Response(null, {status:302,headers:{Location:'https://tracker.animemindset.com/', 'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
      }
    }
    if (transfer && path === '/index.html' && ['GET','HEAD'].includes(request.method)) path = '/';

    // Previously shared promo page URLs go to the in-page tour. Leave media and screenshots public at their existing paths.
    if (hasPrefix && (request.method === "GET" || request.method === "HEAD") &&
        (path === "/promo" || path === "/promo/" || path === "/promo/index.html" || path === "/promo/index")) {
      return new Response(null, { status: 302, headers: { Location: "/arc-tracker.html", "Cache-Control": "no-store" } });
    }
    let canonicalPath;
    try { canonicalPath = new URL(decodeURIComponent(path),url.origin).pathname; }
    catch { return new Response(null,{status:400}); }
    const computeAsset = /(?:^|\/)(?:coach-compute|coach-runtime)\.mjs\/?$/i.test(canonicalPath);
    let activeProfile, showRecoveryNote = false;
    if (LOCKED) {
    const hashes = await validHashes(env);
    // Read-only admin attestation. This checks enrollment in the existing key registry without
    // authenticating as the member or touching the member's copy. Omitted without its own secret.
    if (hasPrefix && path === "/__pilot_pin_check" && url.origin === "https://animemindset.com") {
      const token=request.headers.get("X-Arc-Admin-Check");
      if(request.method!=="GET" || !/^[a-f0-9]{64}$/.test(env.PILOT_PIN_CHECK_DIGEST||"") || !/^[-_A-Za-z0-9]{43}$/.test(token||"") || await sha256(token)!==env.PILOT_PIN_CHECK_DIGEST) return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
      const count=(await Promise.all(hashes.map(profileId))).filter(p=>p===env.PILOT_EXPECTED_PROFILE).length;
      return Response.json({uniquePin:count===1,pilotEnabled:env.PILOT_ENABLED==="true"},{headers:{"Cache-Control":"private, no-store"}});
    }


    // Sign out of this web session only. Never clear browser storage.
    if (hasPrefix && path === "/__logout") {
      if (request.method !== "POST") return new Response(null, {status:405, headers:{Allow:"POST","Cache-Control":"no-store"}});
      if (request.headers.get("Origin") !== url.origin) return new Response(null,{status:403,headers:{"Cache-Control":"no-store"}});
      return new Response(null,{status:303,headers:{Location:base+"/","Set-Cookie":`${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,"Cache-Control":"no-store"}});
    }

    // Explicit same-origin re-authentication. Opening this page never changes the current session.
    if (hasPrefix && path === "/switch-key") {
      const switchPath = base + "/switch-key";
      if (request.method === "GET" || request.method === "HEAD") return gate(switchPath, false, 200, true);
      if (request.method !== "POST") return new Response(null, {status:405, headers:{Allow:"GET, HEAD, POST"}});
      if (request.headers.get("Origin") !== url.origin) return new Response(null, {status:403,headers:{"Cache-Control":"no-store"}});
      let key = "";
      try { key = String((await request.formData()).get("key") || "").trim().toUpperCase(); } catch (e) {}
      const h = key && await sha256(key);
      if (!h || !hashes.includes(h)) return gate(switchPath, true, 401, true);
      return new Response(null,{status:303,headers:{Location:(cutover ? recoveryUrl : base+"/")+"#/chat","Set-Cookie":setCookie(h),"Cache-Control":"no-store"}});
    }

    // submit a key from the lock screen
    if (path === "/__unlock" && request.method === "POST") {
      let key = "";
      try { key = String((await request.formData()).get("key") || ""); } catch (e) {}
      const h = await sha256(key.trim().toUpperCase());
      if (key.trim() && hashes.includes(h)) {
        return new Response(null, { status: 303, headers: { Location: transfer ? recoveryUrl : base + "/", "Set-Cookie": setCookie(h), "Cache-Control": "no-store" } });
      }
      return gate(base + "/__unlock"+(transfer ? "?legacy=1" : ""), true);
    }
    // invite link: ?key=XXXX sets the cookie and drops the key from the address
    const qk = url.searchParams.get("key");
    if (qk) {
      const h = await sha256(qk.trim().toUpperCase());
      url.searchParams.delete("key");
      if (cutover && path === "/") url.searchParams.set("legacy","1");
      const to = url.pathname + (url.search || "");
      if (hashes.includes(h)) return new Response(null, { status: 303, headers: { Location: to, "Set-Cookie": setCookie(h), "Cache-Control": "no-store" } });
      return gate(base + "/__unlock"+(transfer ? "?legacy=1" : ""), true);
    }
    // Safari can fetch the install manifest and these three branded PNGs without cookies.
    if ((request.method === "GET" || request.method === "HEAD") &&
        (path === "/manifest.webmanifest" || /^\/assets\/(?:1-arc-anime-mindset-180|2-arc-anime-mindset-192|3-arc-anime-mindset-512)\.png$/.test(path))) {
      return env.ASSETS.fetch(new Request(new URL(path, url), request));
    }
    // Marketing assets are public; all app pages and app scripts need a key.
    const c = cookieOf(request);
    if (!path.startsWith("/promo/") && (!c || !hashes.includes(c))) {
      return gate(base + "/__unlock"+(transfer ? "?legacy=1" : ""), false, path === "/" ? 200 : 401);
    }
    if (path.startsWith("/__share/")) {
      const profile=await profileId(c), route=path.slice(8);
      try {
        if (env.PILOT_ENABLED !== "true" || profile !== env.PILOT_EXPECTED_PROFILE || !hasPrefix || url.origin !== "https://animemindset.com") throw 404;
        if (route === "/source/start" && request.method === "POST" && !/(?:^|;\s*)__Host-arc-share-copy=[-_A-Za-z0-9]{43}(?:;|$)/.test(request.headers.get("Cookie")||"")) {
          const token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
          const h=new Headers(request.headers);h.set("Cookie",(h.get("Cookie")||"")+"; __Host-arc-share-copy="+token);
          const response=await shareApi(new Request(request,{headers:h}),env,profile,route);
          response.headers.append("Set-Cookie","__Host-arc-share-copy="+token+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=31536000");
          return response;
        }
        return await shareApi(request, env, profile, route);
      }
      catch (x) { return Response.json({ error: "Not available" }, { status: typeof x === "number" ? x : 500, headers: { "Cache-Control": "private, no-store" } }); }
    }
    if ((path === "/" || path === "/index.html" || path === "/__profile_session") && c && hashes.includes(c)) activeProfile = await profileId(c);
    if (activeProfile && (path === "/" || path === "/index.html")) showRecoveryNote = await ownerCoachAllowed(env,c);
    if (path === "/__profile_session") {
      if (request.method !== "GET") return new Response(null,{status:405,headers:{Allow:"GET"}});
      return Response.json({ profile: activeProfile }, {headers:{"Cache-Control":"private, no-store"}});
    }
    if (path === "/__coach_flags") {
      if (request.method !== "GET") return new Response(null,{status:405,headers:{Allow:"GET"}});
      return Response.json({ localCoach: await ownerCoachAllowed(env,c) },{headers:{"Cache-Control":"private, no-store"}});
    }
    if (computeAsset && !(await ownerCoachAllowed(env,c))) {
      return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
    }
    } // end LOCKED

    const res = await env.ASSETS.fetch(new Request(new URL(path, url), request));
    // Safari probes progressive MP4 with a two-byte range. Static assets can return 200.
    // Handle single byte ranges for the promo video only, without changing app routes.
    const range = request.headers.get("Range");
    if ((path === "/promo/1-highlights4.mp4" || path === "/promo/1-arc-tracker-highlights-v5.mp4" || path === "/promo/1-arc-tracker-highlights-v6.mp4" || path === "/promo/1-arc-tracker-phone-tour-v7.mp4" || path === "/promo/1-arc-tracker-phone-tour-v8.mp4" || path === "/promo/1-arc-tracker-phone-tour-v9.mp4") && request.method === "GET" && res.status === 200 && range) {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
      if (match && (match[1] || match[2])) {
        const data = await res.arrayBuffer();
        const size = data.byteLength;
        const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
        const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
        const headers = new Headers({"Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "private, no-store"});
        if (start >= size || start > end) {
          headers.set("Content-Range", `bytes */${size}`);
          return new Response(null, {status: 416, headers});
        }
        headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
        headers.set("Content-Length", String(end - start + 1));
        return new Response(data.slice(start, end + 1), {status: 206, headers});
      }
    }
    const out = new Response(res.body, res);
    out.headers.set("Cache-Control", "private, no-store");
    if (computeAsset && res.ok) out.headers.set("Content-Type","text/javascript; charset=utf-8");
    if (computeAsset && /coach-compute\.mjs\/?$/i.test(canonicalPath) && res.ok) {
      // WebKit also checks worker-src for this module worker's static import.
      const runtime = new URL(base + "/coach-runtime.mjs", url.origin).href;
      out.headers.set("Content-Security-Policy", `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com; worker-src ${runtime}`);
    }
    // asset redirects (like /index.html to /) must keep the /arctracker prefix
    const loc = out.headers.get("Location");
    if (hasPrefix && loc && loc.startsWith("/") && !loc.startsWith("//")) out.headers.set("Location", base + loc);
    if (activeProfile && res.ok && (path === "/" || path === "/index.html") &&
        out.headers.get("Content-Type")?.includes("text/html")) {
      return new HTMLRewriter().on("head", {
        element(head) { head.prepend(`<meta name="arc-tracker-profile" content="${activeProfile}">${env.PILOT_ENABLED === "true" && activeProfile === env.PILOT_EXPECTED_PROFILE ? '<meta name="arc-private-sharing" content="enabled">' : ""}${transfer ? '<meta name="arc-key-transfer" content="enabled">' : ""}${showRecoveryNote ? '<meta name="arc-tracker-recovery-note" content="yes">' : ""}`, {html:true}); }
      }).transform(out);
    }
    return out;
  },
};
