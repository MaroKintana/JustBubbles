// Just Bubbles admin page: sign in by email link, then hide or restore reviews.
{
const CFG = window.JB_CONFIG || {}, BASE = (CFG.supabaseUrl || "").replace(/\/+$/, ""), KEY = CFG.supabaseKey || "";
const app = document.getElementById("app"), SK = "jb-admin-session";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slug = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const NAMES = Object.fromEntries(SHOPS.map(s => ["r-" + slug(s[0]), s[0]]).concat(Object.entries(MERGED).map(([o, k]) => ["r-" + slug(o), k])));
const score = a => Math.max(0, Math.round((5 - C.reduce((t, c, i) => t + ((c.good ? a[i] === "n" : a[i] === "y") ? c.w : 0), 0)) * 2) / 2);
let sess = null; try { sess = JSON.parse(localStorage.getItem(SK) || "null"); } catch (e) {}
const save = s => { sess = s; try { s ? localStorage.setItem(SK, JSON.stringify(s)) : localStorage.removeItem(SK); } catch (e) {} };
const here = location.origin + location.pathname;

// Coming back from the email link: tokens arrive in the address after #
const h = new URLSearchParams(location.hash.slice(1));
let note = "";
if (h.get("access_token")) {
  save({ at: h.get("access_token"), rt: h.get("refresh_token"), exp: Date.now() / 1000 + (+h.get("expires_in") || 3600) });
  history.replaceState(null, "", here);
} else if (h.get("error")) {
  note = (h.get("error_description") || "That sign-in link didn't work.").replace(/\+/g, " ") + " Please request a new link.";
  history.replaceState(null, "", here);
}

async function token() {
  if (!sess) return null;
  if (Date.now() / 1000 < sess.exp - 60) return sess.at;
  const r = await fetch(BASE + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: sess.rt }) });
  if (!r.ok) { save(null); return null; }
  const d = await r.json(); save({ at: d.access_token, rt: d.refresh_token, exp: Date.now() / 1000 + (d.expires_in || 3600) }); return sess.at;
}
async function api(path, opt = {}) {
  const t = await token(); if (!t) throw new Error("signed-out");
  const r = await fetch(BASE + "/rest/v1/" + path, { ...opt, headers: { apikey: KEY, Authorization: "Bearer " + t, "Content-Type": "application/json", ...(opt.headers || {}) } });
  if (!r.ok) { let m = ""; try { m = (await r.json()).message; } catch (e) {} throw new Error(m || "HTTP " + r.status); }
  return r.status === 204 ? null : r.json();
}

function signInView() {
  app.innerHTML = `<header><h1>Just Bubbles Admin</h1><a href="./">← Back to Site</a></header>
  <p>Enter your admin email and we'll send you a sign-in link.</p>${note ? `<div class="msg">${esc(note)}</div>` : ""}
  <form class="si" id="si"><label class="fld" style="flex:1 1 260px;margin:0">Email<input id="em" type="email" required autocomplete="email"></label><button class="btn" type="submit">Email Me a Link</button></form><div id="out" role="status"></div>`;
  app.querySelector("#si").addEventListener("submit", async e => {
    e.preventDefault(); const out = app.querySelector("#out"), b = e.target.querySelector("button"); b.disabled = true; out.innerHTML = "";
    const r = await fetch(BASE + "/auth/v1/otp?redirect_to=" + encodeURIComponent(here), { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: app.querySelector("#em").value.trim(), create_user: true }) }).catch(() => null);
    b.disabled = false;
    out.innerHTML = `<div class="msg">${r && r.ok ? "Check your email and tap the sign-in link. Open it on this same device and browser." : "Couldn't send the link. Wait a minute and try again (Supabase limits how many emails it sends)."}</div>`;
  });
}

let ALL = [], tab = "flagged";
async function load() {
  try {
    const ok = await api("rpc/jb_is_admin", { method: "POST", body: "{}" });
    if (!ok) { app.innerHTML = `<header><h1>Just Bubbles Admin</h1></header><div class="msg">You're signed in, but this email isn't on the admin list. Add it in Supabase (see admin.sql).</div><p><button class="btn ghost" id="so">Sign Out</button></p>`; app.querySelector("#so").onclick = () => { save(null); signInView(); }; return; }
    ALL = await api("reviews?select=id,op,who,site,dive_date,answers,txt,created_at,hidden,cleared_at,reports(reason,created_at)&order=created_at.desc&limit=1000");
    draw();
  } catch (e) {
    if (e.message === "signed-out") { signInView(); return; }
    app.innerHTML = `<div class="msg">Couldn't load reviews: ${esc(e.message)}. Has admin.sql been run in Supabase?</div>`;
  }
}
const openReports = r => (r.reports || []).filter(p => !r.cleared_at || p.created_at > r.cleared_at);
function draw() {
  const flagged = ALL.filter(r => openReports(r).length), hidden = ALL.filter(r => r.hidden);
  const list = tab === "flagged" ? flagged : tab === "hidden" ? hidden : ALL;
  app.innerHTML = `<header><h1>Just Bubbles Admin</h1><span><a href="./">View Site</a> · <button class="btn ghost sm" id="so">Sign Out</button></span></header>
  <div class="tabs"><button data-t="flagged" aria-pressed="${tab === "flagged"}">Flagged (${flagged.length})</button><button data-t="all" aria-pressed="${tab === "all"}">All Reviews (${ALL.length})</button><button data-t="hidden" aria-pressed="${tab === "hidden"}">Hidden (${hidden.length})</button></div>
  ${list.map(r => { const reps = openReports(r); return `<div class="ar${r.hidden ? " hid" : ""}${reps.length ? " flag" : ""}" data-id="${esc(r.id)}"><div class="top2"><div><strong>${esc(NAMES[r.op] || r.op)}</strong>${r.hidden ? '<span class="tag h">Hidden</span>' : ""}${reps.length ? `<span class="tag f">Flagged ×${reps.length}</span>` : ""}
   <div class="meta">${esc(r.who)} · ${esc(r.site)} · dived ${esc(r.dive_date)} · posted ${esc(new Date(r.created_at).toLocaleString())} · ${score(r.answers).toFixed(1)} sea stars</div></div>
   <button class="btn${r.hidden ? "" : " ghost"} sm" data-act="${r.hidden ? "show" : "hide"}">${r.hidden ? "Restore" : "Hide"}</button></div>
   <p>${esc(r.txt) || "<em>No comment.</em>"}</p>${reps.length ? `<div class="reps">Reports: ${reps.map(p => esc(p.reason)).join(", ")}</div>` : ""}
   ${reps.length && !r.hidden ? `<button class="btn ghost sm" data-act="clear" style="margin-top:8px">Looks Fine, Clear Flags</button>` : ""}</div>`; }).join("") || `<div class="msg">${tab === "flagged" ? "Nothing flagged right now." : "No reviews here."}</div>`}`;
  app.querySelector("#so").onclick = () => { save(null); signInView(); };
  app.querySelectorAll(".tabs button").forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
  app.querySelectorAll("[data-act]").forEach(b => b.onclick = async () => {
    const id = b.closest(".ar").dataset.id, act = b.dataset.act; b.disabled = true;
    const body = act === "hide" ? { hidden: true } : { hidden: false, cleared_at: new Date().toISOString() };
    try {
      const rows = await api("reviews?id=eq." + encodeURIComponent(id) + "&select=id,hidden,cleared_at", { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
      if (!rows || !rows.length) throw new Error("not allowed");
      Object.assign(ALL.find(r => r.id === id), rows[0]); draw();
    } catch (e) { b.disabled = false; alert("That didn't save: " + e.message); }
  });
}
if (!BASE || !KEY) app.innerHTML = `<div class="msg">The database isn't connected (config.js).</div>`;
else if (sess) load(); else signInView();
}
