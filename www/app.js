/* Arc Tracker - interactive prototype (no backend, no checkout).
   All state lives in localStorage. Placeholder original characters only. */
"use strict";

const TAGS = {
  gym:   { label: "Gym",   color: "#ff5d5d" },
  train: { label: "Train", color: "#4da3ff" },
  study: { label: "Study", color: "#3ddc97" },
};

const GOALS = ["Get stronger", "Level up a skill", "Master my studies"];

const HABIT_PRESETS = [
  { name: "Work out",        tag: "gym" },
  { name: "10k steps",       tag: "gym" },
  { name: "Stretch 10 min",  tag: "gym" },
  { name: "Practice 30 min", tag: "train" },
  { name: "Drill fundamentals", tag: "train" },
  { name: "Read 20 pages",   tag: "study" },
  { name: "Review notes",    tag: "study" },
  { name: "Flashcards",      tag: "study" },
];

const QUIZ = [
  {
    q: "It's day 40 of your plan. You're sore, tired, and busy. What happens?",
    a: [
      ["I train anyway. Rest comes after.", "relentless"],
      ["I adjust the plan and keep the streak efficient.", "prodigy"],
      ["I do something fun that still counts.", "freespirit"],
    ],
  },
  {
    q: "Pick a training partner.",
    a: [
      ["A rival who beats me and makes me chase them.", "relentless"],
      ["A mentor ten steps ahead of me.", "prodigy"],
      ["A friend who turns it into a game.", "freespirit"],
    ],
  },
  {
    q: "What actually gets you to show up?",
    a: [
      ["Proving I can outlast everyone.", "relentless"],
      ["Watching the numbers move.", "prodigy"],
      ["Keeping it fun.", "freespirit"],
    ],
  },
];

const COACHES = {
  relentless: {
    name: "Axel", archetype: "Relentless", c1: "#ff5d5d", c2: "#ff9a3d", img: "assets/coach-axel.png",
    tagline: "The rival who never lets you quit",
    why: "You push hardest when something pushes back. Axel is that wall - he keeps your fire aimed at one target.",
    intro: "So you're the one who wants to get stronger. Good. I don't do easy, and neither do you. Show up tomorrow and we'll see what you're made of.",
    daily: [
      "One more day. That's all I ever ask. Show up.",
      "You don't need motivation. You need reps. Let's go.",
      "Everyone else is finding an excuse today. Not you.",
      "Your future self is watching. Don't make it wince.",
      "Hard days count double. You know that by now.",
    ],
    complete: [
      "That's how it's done. Again tomorrow.",
      "Checked off. I expected nothing less.",
      "Good. Now the streak knows you're serious.",
    ],
    miss: [
      "You went quiet on me yesterday. That the rival I picked? Get today's done.",
      "Missed a day. Fine. Champions lose rounds - they don't skip the next one.",
    ],
    down: "Listen. Everyone who got strong had a day exactly like this one. Feel it, then do one small rep anyway. I'll be here.",
  },
  prodigy: {
    name: "Mira", archetype: "Prodigy", c1: "#4da3ff", c2: "#7c5cff", img: "assets/coach-mira.png",
    tagline: "The strategist ten steps ahead",
    why: "You improve fastest when the plan is smart, not loud. Mira reads your patterns and keeps you efficient.",
    intro: "I ran the numbers on you. High ceiling, inconsistent inputs. That's fixable. Follow the plan and your curve gets steep, fast.",
    daily: [
      "Small inputs, compounding daily. Today's input is waiting.",
      "Your trend line looks good. Don't interrupt it.",
      "Consistency beats intensity. One check-in at a time.",
      "The plan accounts for today. All you do is execute.",
      "Data point by data point, you're becoming undeniable.",
    ],
    complete: [
      "Logged. Your completion rate just ticked up.",
      "Efficient. Exactly as planned.",
      "Another data point in your favor.",
    ],
    miss: [
      "You missed yesterday. One gap is noise - two is a trend. Let's keep it at one.",
      "Your streak reset, but your progress didn't. Resume the protocol today.",
    ],
    down: "Off days are part of every dataset I've ever seen. Shrink the task, not the goal: one rep, one page, one minute. Then log it.",
  },
  freespirit: {
    name: "Puck", archetype: "Free Spirit", c1: "#3ddc97", c2: "#4da3ff", img: "assets/coach-puck.png",
    tagline: "The friend who makes it a game",
    why: "You stick with things when they stay fun. Puck turns your habits into a game you actually want to play.",
    intro: "Hey hey! So we're doing this! Rules are simple: we play every day, we keep score, and I get to be extremely smug when you win. Deal?",
    daily: [
      "New day, new side quest. You in?",
      "The streak is alive! Keep the little guy fed.",
      "Today's mission is tiny. That's the trick. Go.",
      "I polished your XP bar this morning. It misses you.",
      "Fun fact: showing up is 90% of the game. The other 10% is snacks.",
    ],
    complete: [
      "DING! That's XP in the bank.",
      "You did the thing! I did a little dance.",
      "Checked off! The streak grows stronger.",
    ],
    miss: [
      "You good? Yesterday got away from you. No guilt - today's quest is still on the board.",
      "Hey, the streak took one for the team. New one starts today - I'll even count to three for you.",
    ],
    down: "Hey, rough days happen to the best players. Here's the cheat code: do the tiniest version of the habit and call it a win. Because it is one.",
  },
};

/* rank, name, colors, unlock rule. All original placeholder characters. */
const ROSTER = [
  { id: "starter", rank: "C", name: null, unlock: { type: "starter" } },
  { id: "b1", rank: "B", name: "Rin",  c1: "#4da3ff", c2: "#3ddc97", unlock: { type: "earned", label: "3-day streak" } },
  { id: "b2", rank: "B", name: "Theo", c1: "#ff9a3d", c2: "#ff5d5d", unlock: { type: "earned", label: "150 XP" } },
  { id: "b3", rank: "B", name: "Juno", c1: "#b39dff", c2: "#7c5cff", unlock: { type: "paid", label: "Paid unlock" } },
  { id: "a1", rank: "A", name: "Kaze", c1: "#3ddc97", c2: "#121826", unlock: { type: "earned", label: "7-day streak" } },
  { id: "a2", rank: "A", name: "Vera", c1: "#ff5d5d", c2: "#7c5cff", unlock: { type: "earned", label: "500 XP" } },
  { id: "a3", rank: "A", name: "Oren", c1: "#4da3ff", c2: "#121826", unlock: { type: "paid", label: "Paid unlock" } },
  { id: "s1", rank: "S", name: "???",  c1: "#ffb347", c2: "#ff5d5d", unlock: { type: "earned", label: "30-day streak" } },
  { id: "s2", rank: "S", name: "???",  c1: "#7c5cff", c2: "#121826", unlock: { type: "paid", label: "Paid unlock" } },
];

/* ---------------- state ---------------- */
const KEY = "cc-state-v1";
let S = load();
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { return fresh(); }
}
function fresh() {
  return {
    onboarded: false, goal: null, habits: [], archetype: null,
    xp: 0, log: {}, /* "2026-12-05": {habitIndex: true} */
    chat: [], unread: 0, missedNotedFor: null, textsOn: false,
    weekly: [], notes: [],
  };
}
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
function coach() { return COACHES[S.archetype] || COACHES.relentless; }
function todayStr(d) { d = d || new Date(); return d.toISOString().slice(0, 10); }
function yesterdayStr() { const d = new Date(); d.setDate(d.getDate() - 1); return todayStr(d); }
function streak() {
  let n = 0; const d = new Date();
  if (!allDone(todayStr(d))) d.setDate(d.getDate() - 1); /* today still in progress */
  while (allDone(todayStr(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function allDone(ds) {
  const day = S.log[ds];
  if (!day || !S.habits.length) return false;
  return S.habits.every((h, i) => day[i]);
}
function dayOfYear() { const d = new Date(); return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5); }

function pushCoachMsg(text) {
  S.chat.push({ who: "coach", text, t: Date.now() });
  S.unread++;
  save();
  showBanner(text);
}

/* iOS-style banner + optional real notification (text-message feel). */
function showBanner(text) {
  if (location.hash === "#/chat") return;
  const c = coach();
  const b = document.getElementById("notif-banner");
  b.innerHTML = `<div class="avatar sm"><img src="${c.img}" alt="${c.name}"></div>
    <div><div class="nb-app">Arc Tracker - ${c.name}</div><div class="nb-text">${text}</div></div>`;
  b.classList.remove("hidden");
  b.onclick = () => { b.classList.add("hidden"); go("chat"); };
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => b.classList.add("hidden"), 4500);
  if (S.textsOn && "Notification" in window && Notification.permission === "granted") {
    try { new Notification(`${c.name}`, { body: text, icon: c.img }); } catch (e) {}
  }
}

/* On app open: if yesterday was incomplete, the coach notices once. */
function checkMiss() {
  if (!S.onboarded || !S.habits.length) return;
  const y = yesterdayStr();
  const day = S.log[y];
  const anyDoneYesterday = day && S.habits.some((h, i) => day[i]);
  const allDoneYesterday = day && S.habits.every((h, i) => day[i]);
  const everLogged = Object.keys(S.log).length > 0;
  if (everLogged && !allDoneYesterday && S.missedNotedFor !== y && anyDoneYesterday !== undefined) {
    S.missedNotedFor = y;
    pushCoachMsg(pick(coach().miss));
  }
}
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function escapeHtml(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }

/* ---------------- rendering ---------------- */
const screen = document.getElementById("screen");
const tabbar = document.getElementById("tabbar");

function avatarHTML(c, size, silhouette) {
  if (silhouette) {
    return `<div class="avatar ${size} silhouette" style="width:${size === "md" ? 52 : 64}px;height:${size === "md" ? 52 : 64}px">?</div>`;
  }
  return `<div class="avatar ${size}"><img src="${c.img}" alt="${c.name}"><span class="ph">PLACEHOLDER</span></div>`;
}
function go(route) { location.hash = "#/" + route; }
function setHeader() {
  const el = document.getElementById("headerBadge"); if (!el) return;
  if (!S.onboarded) { el.textContent = "Pick your coach"; return; }
  const c = coach();
  el.innerHTML = `<b>${c.name}</b> &nbsp;&middot;&nbsp; <span class="flame"><svg class="fl" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 2c1 4-3 6-3 10a3 3 0 0 0 6 0c0-1-.4-2-1-3 3 1 5 4 5 7a7 7 0 0 1-14 0c0-6 6-8 7-14z"/></svg> ${streak()}</span>`;
}
function setTabs(active) {
  setHeader();
  tabbar.classList.remove("hidden");
  document.querySelectorAll(".tab").forEach((b) => {
    b.classList.toggle("on", b.dataset.route === active);
    b.onclick = () => go(b.dataset.route);
  });
  const badge = document.getElementById("chat-badge");
  if (S.unread > 0) { badge.textContent = S.unread; badge.classList.remove("hidden"); }
  else badge.classList.add("hidden");
}
function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

/* ----- onboarding ----- */
let ob = { step: 0, goal: null, habits: [], answers: [] };
function renderOnboarding() {
  setHeader();
  tabbar.classList.add("hidden");
  const dots = `<div class="step-dots">${[0, 1, 2].map((i) => `<i class="${ob.step >= i ? "on" : ""}"></i>`).join("")}</div>`;
  if (ob.step === 0) {
    screen.innerHTML = `${dots}
      <h1>What's the quest?</h1>
      <p class="sub">Pick your main goal. Your coach builds everything around it.</p>
      <div class="chip-row" id="goals">${GOALS.map((g) => `<button class="chip ${ob.goal === g ? "sel" : ""}">${g}</button>`).join("")}</div>
      <button class="btn" id="next" ${ob.goal ? "" : "disabled"}>Continue</button>`;
    document.querySelectorAll("#goals .chip").forEach((c) => (c.onclick = () => { ob.goal = c.textContent; renderOnboarding(); }));
    document.getElementById("next").onclick = () => { ob.step = 1; renderOnboarding(); };
  } else if (ob.step === 1) {
    screen.innerHTML = `${dots}
      <h1>Choose your habits</h1>
      <p class="sub">One to three daily habits. Tags track your week - Gym, Train, Study.</p>
      <div class="chip-row" id="habits">${HABIT_PRESETS.map((h, i) =>
        `<button class="chip ${ob.habits.includes(i) ? "sel" : ""}" data-i="${i}"><span class="tag-dot" style="background:${TAGS[h.tag].color}"></span>${h.name}</button>`).join("")}</div>
      <button class="btn" id="next" ${ob.habits.length ? "" : "disabled"}>Continue (${ob.habits.length}/3)</button>`;
    document.querySelectorAll("#habits .chip").forEach((c) => (c.onclick = () => {
      const i = +c.dataset.i;
      if (ob.habits.includes(i)) ob.habits = ob.habits.filter((x) => x !== i);
      else if (ob.habits.length < 3) ob.habits.push(i);
      renderOnboarding();
    }));
    document.getElementById("next").onclick = () => { ob.step = 2; renderOnboarding(); };
  } else {
    const qi = ob.answers.length;
    if (qi < QUIZ.length) {
      const q = QUIZ[qi];
      screen.innerHTML = `${dots}
        <h1>Quick quiz</h1>
        <p class="sub">Question ${qi + 1} of ${QUIZ.length} - this matches you with your coach.</p>
        <div class="card"><b>${q.q}</b></div>
        ${q.a.map((a, i) => `<button class="btn ghost" data-i="${i}" style="text-align:left">${a[0]}</button>`).join("")}`;
      document.querySelectorAll(".btn.ghost").forEach((b) => (b.onclick = () => {
        ob.answers.push(q.a[+b.dataset.i][1]);
        renderOnboarding();
      }));
    } else {
      const tally = { relentless: 0, prodigy: 0, freespirit: 0 };
      ob.answers.forEach((a) => tally[a]++);
      S.archetype = Object.keys(tally).sort((x, y) => tally[y] - tally[x])[0];
      S.goal = ob.goal;
      S.habits = ob.habits.map((i) => HABIT_PRESETS[i]);
      S.onboarded = true;
      S.chat = [{ who: "coach", text: coach().intro, t: Date.now() }];
      S.unread = 1;
      save();
      go("reveal");
    }
  }
}

/* ----- reveal ----- */
function renderReveal() {
  tabbar.classList.add("hidden");
  const c = coach();
  screen.innerHTML = `
    <div class="reveal-hero">
      <div class="reveal-arch">Your archetype: ${c.archetype}</div>
      ${avatarHTML(c, "lg")}
      <div class="reveal-name">${c.name}</div>
      <div class="reveal-tag">${c.tagline}</div>
      <div class="voice-card">${c.intro}</div>
      <p class="sub" style="margin-top:10px">${c.why}</p>
      <button class="btn" id="meet">Meet your coach</button>
    </div>`;
  document.getElementById("meet").onclick = () => go("home");
}

/* ----- home: Today + Progress combined (Arc Tracker layouts) ----- */
const RANK_MS = [0, 10, 25, 50, 100];
const ARC = {
  relentless: { title: "The Relentless", hue: 14, ranks: ["Recruit", "Grinder", "Warhorse", "Berserker", "Juggernaut"] },
  prodigy: { title: "The Prodigy", hue: 205, ranks: ["Novice", "Climber", "Riser", "Breakthrough", "Prodigy"] },
  freespirit: { title: "The Free Spirit", hue: 150, ranks: ["Free Radical", "Jester", "Trickster", "Wildcard", "Nomad"] },
};
const TRAITS = [
  { key: "discipline", name: "Discipline", from: "your first habit" },
  { key: "consistency", name: "Consistency", from: "full clears and streaks" },
  { key: "courage", name: "Courage", from: "coming back after a miss" },
  { key: "focus", name: "Focus", from: "your other habits" },
];
function arcOf() { return ARC[S.archetype] || ARC.relentless; }
function fullClearCount() { return Object.keys(S.log).filter(allDone).length; }
function longestStreak() {
  const days = Object.keys(S.log).filter(allDone).sort();
  let best = 0, run = 0, prev = null;
  days.forEach((ds) => {
    run = prev && Math.round((new Date(ds) - new Date(prev)) / 864e5) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = ds;
  });
  return best;
}
function ringMeter(frac, size, stroke, hue, inner) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
  return `<div class="ring-meter" style="width:${size}px;height:${size}px;--hue:${hue}">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
      <circle class="rm-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
      ${f > 0 ? `<circle class="rm-fill" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${c.toFixed(2)}" style="--c:${c.toFixed(2)};stroke-dashoffset:${(c * (1 - f)).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>` : ""}
    </svg><div class="rm-inner">${inner}</div></div>`;
}
function rankCardHTML(c) {
  const a = arcOf(), total = fullClearCount();
  let idx = 0; RANK_MS.forEach((m, i) => { if (total >= m) idx = i; });
  const next = RANK_MS[idx + 1];
  const frac = next ? (total - RANK_MS[idx]) / (next - RANK_MS[idx]) : 1;
  const line1 = next ? `${Math.round(frac * 100)}% to <b>${a.ranks[idx + 1]}</b>` : "Top rank \u00b7 holding";
  const line2 = next ? `${next - total} more full clears` : "Keep clearing days to hold it";
  const emblems = a.ranks.map((n, i) => {
    const reached = i <= idx;
    return `<div class="emblem-wrap"><div class="emblem" data-tier="${reached ? i : 0}" style="--hue:${a.hue}">
      <div class="ring ring-outer"></div><div class="ring ring-mid"></div><div class="glow"></div>
      <div class="icon"><img src="${c.img}" alt=""></div></div>
      <div class="emblem-name${reached ? " reached" : ""}${reached && i === 4 ? " top" : ""}">${n}</div></div>`;
  }).join("");
  return `<div class="card accent rank-card"><div class="rank-head">
    ${ringMeter(frac, 104, 8, a.hue, `<img class="rm-face" src="${c.img}" alt="">`)}
    <div><div class="card-kicker">${a.title}</div><div class="rank-name">${a.ranks[idx]}</div>
    <div class="rank-line">${line1}</div><div class="rank-sub">${line2}</div></div></div>
    <div class="emblem-row">${emblems}</div></div>`;
}
function heatHTML(n) {
  let out = ""; const t = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(t); d.setDate(d.getDate() - i);
    const ds = todayStr(d), day = S.log[ds];
    let lvl = 0;
    if (day && S.habits.length) {
      const got = S.habits.filter((h, k) => day[k]).length;
      lvl = got === S.habits.length ? 3 : got ? Math.min(2, Math.ceil(got / S.habits.length * 3)) : 0;
    }
    out += `<div class="cell" data-lvl="${lvl}" title="${ds}"></div>`;
  }
  return out;
}
const traitLevel = (p) => Math.floor((1 + Math.sqrt(1 + 8 * p / 5)) / 2);
const traitFloor = (n) => 5 * n * (n - 1) / 2;
function profileRows() {
  const total = { discipline: 0, consistency: 0, courage: 0, focus: 0 }, week = { ...total };
  const wf = new Date(); wf.setDate(wf.getDate() - 6); const wfs = todayStr(wf);
  const days = Object.keys(S.log).sort();
  days.forEach((ds) => {
    const day = S.log[ds], p = { discipline: 0, consistency: 0, courage: 0, focus: 0 };
    if (day[0]) p.discipline += 1;
    if (allDone(ds)) p.consistency += 1;
    p.focus += Math.min(2, S.habits.filter((h, k) => k > 0 && day[k]).length) * 0.5;
    const prev = new Date(ds); prev.setDate(prev.getDate() - 1);
    if (day[0] && !S.log[todayStr(prev)]) p.courage += 1;
    Object.keys(p).forEach((k) => { total[k] += p[k]; if (ds >= wfs) week[k] += p[k]; });
  });
  return TRAITS.map((t) => {
    const p = total[t.key], lv = traitLevel(p), lo = traitFloor(lv), hi = traitFloor(lv + 1);
    return { ...t, level: lv, frac: (p - lo) / (hi - lo), gained: Math.round(week[t.key] * 10) / 10 };
  });
}
function profileHTML() {
  const a = arcOf();
  return `<div class="card char-profile"><div class="card-kicker">Character profile</div>
    <p class="card-note">Shaped by what you actually do. It grows every day you show up.</p>
    ${profileRows().map((r) => `<div class="trait"><div class="trait-top"><b>${r.name}</b><span>Level ${r.level}</span></div>
      <div class="trait-bar" style="--hue:${a.hue}"><i style="width:${Math.round(r.frac * 100)}%"></i></div>
      <div class="trait-sub"><span>From ${r.from}</span>${r.gained > 0 ? `<span class="up">+${r.gained} this week</span>` : "<span>No change this week</span>"}</div></div>`).join("")}</div>`;
}
function renderHome() {
  setTabs("home");
  const c = coach();
  const ds = todayStr();
  const day = S.log[ds] || {};
  const line = streak() >= 7 ? "Seven straight. You're becoming the person everyone else talks about." : c.daily[dayOfYear() % c.daily.length];
  const week = weekDates();
  screen.innerHTML = `
    <div class="daily-quote"><p class="q">\u201c${line}\u201d</p><div class="by">${c.name} \u00b7 your coach</div></div>
    ${rankCardHTML(c)}
    <div class="stat-row">
      <div class="stat"><div class="num"><svg class="fl" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2c1 4-3 6-3 10a3 3 0 0 0 6 0c0-1-.4-2-1-3 3 1 5 4 5 7a7 7 0 0 1-14 0c0-6 6-8 7-14z"/></svg> ${streak()}</div><div class="lbl">Current streak</div></div>
      <div class="stat"><div class="num">${longestStreak()}</div><div class="lbl">Longest streak</div></div>
      <div class="stat"><div class="num">${fullClearCount()}</div><div class="lbl">Full clears</div></div>
    </div>
    <div class="card"><div class="heat-cap">Last 30 days \u2014 brighter means more of what was due got done</div>
      <div class="heatgrid">${heatHTML(30)}</div></div>
    ${profileHTML()}
    <h2>Today's habits</h2>
    ${S.habits.map((h, i) => `
      <div class="habit ${day[i] ? "done" : ""}" data-i="${i}">
        <div class="box">&#10003;</div>
        <div class="name">${h.name}</div>
        <span class="pill" style="background:${TAGS[h.tag].color}22;color:${TAGS[h.tag].color}">${TAGS[h.tag].label}</span>
      </div>`).join("")}
    <div class="card" style="margin-top:16px">
      <div class="xp-row"><span><b>${S.xp} XP</b></span><span>${S.goal || ""}</span></div>
      <div class="xp-bar"><i style="width:${Math.min(100, S.xp % 200 / 2)}%"></i></div>
    </div>
    <div class="card">
      <h2>This week</h2>
      <div class="week">${week.map((w) => `
        <div class="day ${w.ds === ds ? "today" : ""}">
          <div class="d">${w.label}</div>
          <div class="dots">${(S.log[w.ds] ? S.habits.map((h, i) => S.log[w.ds][i] ? `<i style="background:${TAGS[h.tag].color}"></i>` : "") : []).join("")}</div>
        </div>`).join("")}</div>
    </div>
    <button class="btn ghost" id="widgetbtn">Preview home-screen widget</button>
    <div class="card">
      <div class="set-row">
        <div class="txt">Coach check-ins
          <small>Your coach texts you in their own voice. On iPhone: Share &gt; Add to Home Screen first, then allow notifications. Timed sends need the native app; this shows the feel.</small>
        </div>
        <button class="toggle ${S.textsOn ? "on" : ""}" id="texttoggle" aria-label="toggle texts"><i></i></button>
      </div>
    </div>
    ${galleryHTML()}
    ${weeklyReviewHTML()}
    ${notesHTML()}`;
  document.querySelectorAll(".habit").forEach((el) => (el.onclick = () => {
    const i = +el.dataset.i;
    S.log[ds] = S.log[ds] || {};
    S.log[ds][i] = !S.log[ds][i];
    if (S.log[ds][i]) {
      S.xp += 10;
      pushCoachMsg(pick(c.complete));
    }
    save();
    renderHome();
  }));
  document.getElementById("widgetbtn").onclick = () => go("widget");
  document.getElementById("texttoggle").onclick = () => flipTexts(renderHome);
  document.getElementById("wrSave").onclick = () => {
    const went = document.getElementById("wr_went").value.trim().slice(0, 400);
    const advice = document.getElementById("wr_advice").value.trim().slice(0, 400);
    const adjust = document.getElementById("wr_adjust").value.trim().slice(0, 400);
    if (!went && !advice && !adjust) { toast("Write something first"); return; }
    S.weekly = S.weekly || [];
    S.weekly.push({ t: Date.now(), went, advice, adjust });
    save(); toast("Review saved"); renderHome();
  };
  document.getElementById("noteSave").onclick = () => {
    const text = document.getElementById("noteNew").value.trim().slice(0, 2000);
    if (!text) { toast("Write something first"); return; }
    S.notes = S.notes || [];
    S.notes.push({ id: Date.now().toString(36), text, t: Date.now() });
    save(); toast("Note saved"); renderHome();
  };
}
function galleryHTML() {
  const days = Object.keys(S.log).filter((ds) => S.habits.some((h, i) => S.log[ds][i])).sort().reverse();
  const tiles = days.map((ds) => {
    const i = S.habits.findIndex((h, j) => S.log[ds][j]);
    const col = TAGS[S.habits[i].tag].color;
    const label = new Date(ds + "T12:00:00").toLocaleDateString([], { month: "short", day: "numeric" });
    return `<div class="gal-tile" style="--gc:${col}"><span>${label}</span></div>`;
  }).join("");
  return `<h2>Your arc in pictures</h2>
    <p class="gal-sub">Proof photos from your check-ins land here, so you can scroll back and see how far you have come. In this demo, colored tiles stand in for photos.</p>
    <div class="gal-grid">${tiles}</div>`;
}
function weeklyReviewHTML() {
  const past = (S.weekly || []).slice().reverse().map((w) =>
    `<div class="wr-past"><b>${new Date(w.t).toLocaleDateString([], { month: "short", day: "numeric" })}</b><p>${escapeHtml(w.went)}</p></div>`).join("");
  return `<h2>Weekly Arc Review</h2>
    <p class="gal-sub">Your report says what happened. This is where you work out why, every Sunday.</p>
    <div class="card">
      <label class="fld">What worked this week?<textarea id="wr_went" rows="3"></textarea></label>
      <label class="fld">What got in the way, and what will you do about it?<textarea id="wr_advice" rows="3"></textarea></label>
      <label class="fld">Next week's commitments: does a habit need to get easier, harder, or swapped?<textarea id="wr_adjust" rows="3"></textarea></label>
      <button class="btn" id="wrSave">Save this week's review</button>
    </div>
    ${past ? `<div class="card">${past}</div>` : ""}`;
}
function notesHTML() {
  const list = (S.notes || []).slice().sort((a, b) => b.t - a.t).map((n) =>
    `<div class="note-row"><b>${escapeHtml(n.text.split("\n")[0])}</b><span>${new Date(n.t).toLocaleDateString([], { month: "short", day: "numeric" })}</span></div>`).join("");
  return `<h2>Notes</h2>
    <div class="card">
      <p class="gal-sub">Plans, lessons, ideas. Free write whatever does not fit anywhere else.</p>
      <div id="noteList">${list || '<p class="gal-sub">No notes yet.</p>'}</div>
      <textarea id="noteNew" rows="4" placeholder="Write what is on your mind..."></textarea>
      <button class="btn ghost" id="noteSave">Save note</button>
    </div>`;
}
async function flipTexts(rerender) {
  if (!S.textsOn && "Notification" in window && Notification.permission === "default") {
    try { await Notification.requestPermission(); } catch (e) {}
  }
  S.textsOn = !S.textsOn;
  save();
  if (S.textsOn) setTimeout(() => pushCoachMsg(pick(coach().daily)), 800);
  rerender();
}
/* ----- setup ----- */
const setupOpen = new Set(); /* which folded Setup groups are open, kept across redraws */
function renderSetup() {
  setTabs("setup");
  const group = (key, icon, title, hint, body) =>
    `<details class="set-group" data-group="${key}"${setupOpen.has(key) ? " open" : ""}><summary><span class="sg-icon">${icon}</span><span class="sg-title">${title}<small>${hint}</small></span></summary><div class="sg-body">${body}</div></details>`;
  const more = (title, body) => `<details class="guide-more"><summary>${title}</summary><p>${body}</p></details>`;
  screen.innerHTML = `
    <h1>Setup</h1>
    <div class="sub">Everything about your arc, in one place.</div>
    <h2>Your habits</h2>
    <div class="card">
      ${S.habits.map((h, i) => `<div class="hab-edit"><input type="text" data-habit="${i}" value="${escapeHtml(h.name)}" maxlength="60" placeholder="Name this habit"><span class="pill" style="background:${TAGS[h.tag].color}22;color:${TAGS[h.tag].color}">${TAGS[h.tag].label}</span></div>`).join("")}
      ${S.habits.length < 6 ? `<button class="btn ghost" id="addHabit">+ Add a habit</button>` : ""}
      <button class="btn" id="saveHabits">Save habits</button>
    </div>
    ${group("start", "\u{1F4D6}", "Start here", "How the whole thing works", `
      <p class="guide-lead">Pick your coach, check off your habits every day, and let your rank, XP and character grow from what you actually do.</p>
      <h2>Get started</h2>
      <ol>
        <li><b>Pick your coach</b><p>On <b>Roster</b>. Each coach has their own voice, ranks and quotes.</p></li>
        <li><b>Check off today's habits</b><p>On <b>Progress</b>, under Today's habits.</p></li>
        <li><b>Keep your streak</b><p>Clear everything due before the day ends.</p></li>
      </ol>
      <h2>Every day</h2>
      <ol>
        <li>Tap each habit you did on <b>Progress</b>.</li>
        <li>Earn XP for every check-off.</li>
        <li>Clear them all to keep your streak alive.</li>
      </ol>
      <h2>How it works</h2>
      ${more("Ranks", "Full-clear days move you up your coach's ranks. The ring on Progress shows how close you are to the next one.")}
      ${more("XP and levels", "Every check-off earns XP. The XP bar on Progress fills as you go.")}
      ${more("Your character", "Discipline, Consistency, Courage and Focus grow from what you do, not what you plan.")}
      ${more("Your coach", "Your coach texts you in their own voice on Chat and reacts when you check in. Switch coaches any time on Roster.")}
    `)}
    ${group("reminders", "\u{1F514}", "Coach check-ins", "Texts from your coach", `
      <div class="set-row">
        <div class="txt">Coach check-ins
          <small>Your coach texts you in their own voice. On iPhone: Share &gt; Add to Home Screen first, then allow notifications. Timed sends need the native app; this shows the feel.</small>
        </div>
        <button class="toggle ${S.textsOn ? "on" : ""}" id="texttoggle-setup" aria-label="toggle texts"><i></i></button>
      </div>
    `)}
    ${group("more", "\u2699\uFE0F", "More", "Start the demo over", `
      <p>This prototype runs on demo data stored on this device.</p>
      <button class="btn ghost" id="resetdemo">Reset demo data</button>
    `)}
  `;
  document.querySelectorAll("#screen details.set-group").forEach((d) =>
    d.addEventListener("toggle", () => { d.open ? setupOpen.add(d.dataset.group) : setupOpen.delete(d.dataset.group); }));
  document.getElementById("texttoggle-setup").onclick = () => flipTexts(renderSetup);
  document.getElementById("resetdemo").onclick = () => { seedDemo(); toast("Demo data reset"); renderSetup(); };
  document.getElementById("saveHabits").onclick = () => {
    document.querySelectorAll("[data-habit]").forEach((inp) => {
      const i = +inp.dataset.habit;
      if (!S.habits[i]) return;
      const name = inp.value.trim();
      S.habits[i].name = name || S.habits[i].name || "New habit";
    });
    save(); toast("Habits saved"); renderSetup();
  };
  const addHabitBtn = document.getElementById("addHabit");
  if (addHabitBtn) addHabitBtn.onclick = () => {
    S.habits.push({ name: "", tag: "train" });
    save(); renderSetup();
    const inputs = document.querySelectorAll("[data-habit]");
    if (inputs.length) inputs[inputs.length - 1].focus();
  };
}
function weekDates() {
  const out = []; const d = new Date();
  const dow = (d.getDay() + 6) % 7; /* Monday = 0 */
  d.setDate(d.getDate() - dow);
  for (let i = 0; i < 7; i++) {
    out.push({ ds: todayStr(d), label: "MTWTFSS"[i] });
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/* ----- chat ----- */
function renderChat() {
  setTabs("chat");
  S.unread = 0; save();
  setTabs("chat");
  const c = coach();
  screen.innerHTML = `
    <div class="card coach-line" style="margin-bottom:16px">
      ${avatarHTML(c, "sm")}
      <div><b>${c.name}</b><div class="sub" style="margin:0;font-size:12px">Texts like a friend. Reacts to your check-ins.</div></div>
    </div>
    <div class="thread" id="thread">
      ${S.chat.map((m) => m.who === "me"
        ? `<div class="msg me">${m.text}<span class="t">${new Date(m.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></div>`
        : `<div class="msg-row"><div class="avatar sm" style="width:28px;height:28px"><img src="${coach().img}" alt=""></div><div class="msg coach">${m.text}<span class="t">${new Date(m.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></div></div>`).join("")}
    </div>
    <div id="typing"></div>`;
  const composer = document.createElement("div");
  composer.className = "composer";
  composer.innerHTML = `<input id="cin" placeholder="Message ${c.name}..." autocomplete="off"><button id="csend">Send</button>`;
  screen.appendChild(composer);
  screen.scrollTop = screen.scrollHeight;
  const send = () => {
    const inp = document.getElementById("cin");
    const text = inp.value.trim();
    if (!text) return;
    S.chat.push({ who: "me", text, t: Date.now() });
    save();
    inp.value = "";
    renderChat();
    document.getElementById("typing").innerHTML = `<div class="typing">${c.name} is typing...</div>`;
    setTimeout(() => {
      pushCoachMsg(coachReply(text));
      S.unread = 0; save();
      renderChat();
    }, 900 + Math.random() * 900);
  };
  document.getElementById("csend").onclick = send;
  document.getElementById("cin").addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
}
function coachReply(text) {
  const t = text.toLowerCase();
  const c = coach();
  if (/(tired|exhausted|sore|busy|overwhelmed)/.test(t)) return "Rest is part of training, not the enemy of it. Do the small version today and call it honest work.";
  if (/(sad|down|depressed|bad day|rough|hard|give up|quit)/.test(t)) return c.down;
  if (/(thank|thanks|thx)/.test(t)) return pick(["Anytime. That's what a coach is for.", "You did the work. I just watched.", "Thank yourself tomorrow by showing up again."]);
  if (/(skip|miss|later|tomorrow)/.test(t)) return "Tomorrow is where streaks go to die. Five minutes, right now. Then you can tell me about it.";
  if (/(done|finished|completed|did it)/.test(t)) return pick(c.complete);
  if (/(who are you|your name)/.test(t)) return `I'm ${c.name}. ${c.tagline}. And yes, I'm a placeholder - the real roster comes later.`;
  return pick([
    "Noted. Now - how are today's habits looking?",
    "I hear you. One check-in at a time.",
    `Good talk. The ${S.goal ? "quest for \"" + S.goal + "\"" : "quest"} continues.`,
  ]);
}

/* ----- roster ----- */
function renderRoster() {
  setTabs("roster");
  const ranks = ["S", "A", "B", "C"];
  screen.innerHTML = `
    <h1>Roster</h1>
    <p class="sub">New coaches unlock as you earn them - or as paid upgrades later. Locked silhouettes keep the mystery. All placeholder characters.</p>
    ${ranks.map((r) => {
      const cards = ROSTER.filter((x) => x.rank === r);
      if (!cards.length) return "";
      return `<div class="rank-h"><b>${r}</b> rank</div><div class="grid">${cards.map((x) => {
        if (x.id === "starter") {
          return `<div class="rcard owned">${avatarHTML(coach(), "md")}<div class="n">${coach().name}</div><div class="u">Your coach</div></div>`;
        }
        return `<div class="rcard" data-id="${x.id}">
          ${avatarHTML(x, "md", true)}
          <div class="n">${x.name === "???" ? "???" : x.name}</div>
          <div class="u">${x.unlock.type === "paid" ? "&#128274; " : "&#11088; "}${x.unlock.label}</div>
        </div>`;
      }).join("")}</div>`;
    }).join("")}`;
  document.querySelectorAll(".rcard[data-id]").forEach((el) => (el.onclick = () => {
    const x = ROSTER.find((r) => r.id === el.dataset.id);
    if (x.unlock.type === "paid") toast("Paid unlocks come later - no checkout in this prototype.");
    else toast(`Locked. Earn it: ${x.unlock.label}.`);
  }));
}

/* ----- widget preview ----- */
function renderWidget() {
  setTabs("home");
  const c = coach();
  const line = c.daily[dayOfYear() % c.daily.length];
  const week = weekDates();
  screen.innerHTML = `
    <h1>Home-screen widget</h1>
    <p class="sub">This is the mock-up of the real iPhone widget: your coach's daily line plus your week at a glance, so he's in front of you without opening the app.</p>
    <div class="phone-frame">
      <div class="widget-mock">
        <div class="w-head">
          ${avatarHTML(c, "sm")}
          <div><div class="w-name">${c.name}</div><div class="w-line">${line}</div></div>
        </div>
        <div class="week">${week.map((w) => `
          <div class="day ${w.ds === todayStr() ? "today" : ""}">
            <div class="d">${w.label}</div>
            <div class="dots">${(S.log[w.ds] ? S.habits.map((h, i) => S.log[w.ds][i] ? `<i style="background:${TAGS[h.tag].color}"></i>` : "") : []).join("")}</div>
          </div>`).join("")}</div>
      </div>
    </div>
    <p class="note">A real widget needs the native iOS build - this shows the look and the info it carries.</p>
    <button class="btn ghost" id="back">Back to home</button>`;
  document.getElementById("back").onclick = () => go("home");
}

/* ---------------- router ---------------- */
function route() {
  const r = (location.hash || "#/home").replace("#/", "");
  if (!S.onboarded && r !== "onboarding") return renderOnboarding();
  if (r === "onboarding") return renderOnboarding();
  if (r === "reveal") return renderReveal();
  if (r === "chat") return renderChat();
  if (r === "roster") return renderRoster();
  if (r === "setup") return renderSetup();
  if (r === "widget") return renderWidget();
  return renderHome();
}

/* Demo seeding for screenshots/testing: open index.html?demo=1#/home etc. */
function seedDemo() {
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return todayStr(x); };
  S = {
    onboarded: true, goal: "Get stronger", archetype: "relentless",
    habits: [HABIT_PRESETS[0], HABIT_PRESETS[3], HABIT_PRESETS[5]],
    xp: 240,
    log: {
      [d(6)]: { 0: true, 1: true, 2: true },
      [d(5)]: { 0: true, 1: true },
      [d(4)]: { 0: true, 1: true, 2: true },
      [d(3)]: { 0: true, 1: true, 2: true },
      [d(2)]: { 1: true },
      [d(1)]: { 0: true, 1: true, 2: true },
    },
    chat: [
      { who: "coach", text: COACHES.relentless.intro, t: Date.now() - 86400000 * 3 },
      { who: "me", text: "Just finished day 3. Legs are dead.", t: Date.now() - 86400000 * 2 },
      { who: "coach", text: "Checked off. I expected nothing less.", t: Date.now() - 86400000 * 2 + 60000 },
      { who: "coach", text: "You went quiet on me yesterday. That the rival I picked? Get today's done.", t: Date.now() - 3600000 },
    ],
    unread: 1, missedNotedFor: d(1),
    weekly: [
      { t: Date.now() - 86400000 * 7, went: "Mornings before work stuck. Three full clears.", advice: "Evenings fell apart. Move reading to lunch.", adjust: "Keep the gym at 6 AM, swap the reading slot." },
    ],
    notes: [
      { id: "n1", text: "Morning routine idea: gym bag packed the night before. Fewer excuses at 6 AM.", t: Date.now() - 86400000 * 2 },
    ],
  };
  save();
}

const params = new URLSearchParams(location.search);
if (params.get("demo")) seedDemo();
if (params.get("reset")) { S = fresh(); save(); }
checkMiss();
window.addEventListener("hashchange", route);
route();
