// Just Bubbles site logic. Data lives in js/data.js, the database connection in config.js.
{
const CFG = window.JB_CONFIG || {};
const API = CFG.supabaseUrl && CFG.supabaseKey ? CFG.supabaseUrl.replace(/\/+$/, "") + "/rest/v1" : null;
const hdr = () => { const h = { apikey: CFG.supabaseKey, "Content-Type": "application/json" }; if (/^eyJ/.test(CFG.supabaseKey)) h.Authorization = "Bearer " + CFG.supabaseKey; return h; };
const apiErr = async r => { let m = ""; try { m = (await r.json()).message || ""; } catch (e) {} const e = new Error(m); e.status = r.status; return e; };
const api = {
  async reviews() {
    const r = await fetch(API + "/reviews?select=id,op,who,site,dive_date,answers,txt,created_at&order=created_at.desc&limit=5000", { headers: hdr() });
    if (!r.ok) throw await apiErr(r);
    return r.json();
  },
  async post(row) {
    const r = await fetch(API + "/reviews", { method: "POST", headers: { ...hdr(), Prefer: "return=minimal" }, body: JSON.stringify(row) });
    if (!r.ok) throw await apiErr(r);
  },
  async report(review_id, reason) {
    const r = await fetch(API + "/reports", { method: "POST", headers: { ...hdr(), Prefer: "return=minimal" }, body: JSON.stringify({ review_id, reason }) });
    if (!r.ok && r.status !== 409) throw await apiErr(r);
  }
};

const KEY = "jb-reviews-v2", REPKEY = "jb-reported", MINEKEY = "jb-mine";
const slug = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const REAL = SHOPS.map(s => ({ id: "r-" + slug(s[0]), n: s[0], w: s[1], tag: "Cozumel dive center", real: true, aka: Object.keys(MERGED).filter(k => MERGED[k] === s[0]), web: /^https:\/\//.test(s[5]) ? s[5] : "" }));
const ALLOPS = REAL;
const ALIAS = Object.fromEntries(Object.entries(MERGED).map(([o, k]) => ["r-" + slug(o), "r-" + slug(k)]));
const canon = id => Object.hasOwn(ALIAS, id) ? ALIAS[id] : id;
const findOp = id => ALLOPS.find(o => o.id === id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const getLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch (e) { return d; } };
const setLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let REMOTE = [], DBSTATE = API ? "loading" : "off";
const clean = d => {
  if (d && typeof d.op === "string") d = { ...d, op: canon(d.op) };
  if (!d || typeof d.answers !== "string" || !/^[ynu]{5}$/.test(d.answers) || !findOp(d.op) || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.dive_date))) return null;
  const s = (v, n) => String(v ?? "").trim().slice(0, n);
  const mine = getLS(MINEKEY, []);
  return { id: d.id, op: d.op, who: s(d.who, 60) || "A diver", d: d.dive_date, site: s(d.site, 80) || "Unnamed site", a: d.answers, txt: s(d.txt, 2000) || "No comment added.", remote: true, mine: mine.includes(d.id) };
};
const all = () => REMOTE.concat(API ? [] : getLS(KEY, []).map(r => ({ ...r, op: canon(r.op) })));
const deductions = a => C.map((c, i) => { const v = a[i]; const hit = c.good ? v === "n" : v === "y"; return hit ? c.w : 0; });
const score = a => Math.max(0, Math.round((5 - deductions(a).reduce((x, y) => x + y, 0)) * 2) / 2);
const opStats = id => { const rs = all().filter(r => r.op === id); const avg = rs.length ? rs.reduce((s, r) => s + score(r.a), 0) / rs.length : null; return { rs, avg }; };
const star = (fill, i, uid) => { const p = Math.max(0, Math.min(1, fill)); const id = "c" + uid + "-" + i; return `<svg viewBox="-32 -32 64 64" aria-hidden="true"><defs><clipPath id="${id}"><rect x="-32" y="-32" width="${64 * p}" height="64"/></clipPath></defs><use href="#ssi" fill="color-mix(in srgb,currentColor 18%,transparent)"/><g clip-path="url(#${id})"><use href="#ssi" fill="var(--star)"/><use href="#ssd" fill="#ffe0c8" opacity=".8"/></g></svg>`; };
let uid = 0;
const stars = (v, max = 5) => { uid++; let h = ""; for (let i = 0; i < max; i++) h += star(v - i, i, uid); return h; };
const starsBlock = (v, s = 20) => `<span class="stars" style="--s:${s}px" role="img" aria-label="${v == null ? "No reviews yet" : v.toFixed(1) + " of 5 sea stars"}">${stars(v ?? 0)}</span>`;
const fmtD = d => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); };
const PROB = { correct: "Guide Didn't Step In When Divers Made Contact" };
const prob = c => PROB[c.k] || c.t;
const GOODSAID = { correct: "said the guide stepped in" };
const chips = a => C.map((c, i) => { const v = a[i]; if (v === "u") return ""; if (c.good) return v === "y" ? `<span class="chip g">${c.t}</span>` : `<span class="chip b">${prob(c)}</span>`; return v === "y" ? `<span class="chip b">${c.t}</span>` : ""; }).join("");
const view = document.getElementById("view");
const defs = document.createElementNS("http://www.w3.org/2000/svg", "svg");
defs.setAttribute("width", "0"); defs.setAttribute("height", "0"); defs.style.position = "absolute";
defs.innerHTML = '<path id="ssi" d="M-5.6,-5.7C-4.2,-15.0 -2.3,-19.9 -3.2,-28.0A3.2,3.2 0 0 1 3.2,-28.0C2.3,-19.9 4.2,-15.0 5.6,-5.7C15.5,-6.2 20.7,-5.5 28.3,-8.4A3.2,3.2 0 0 1 29.9,-2.2C21.8,-1.1 17.5,2.0 8.8,5.6C14.0,12.5 15.6,17.6 21.4,23.3A3.2,3.2 0 0 1 16.4,27.3C12.0,20.5 7.4,17.9 0.5,11.5C-7.4,17.9 -12.0,20.5 -16.4,27.3A3.2,3.2 0 0 1 -21.4,23.3C-15.6,17.6 -14.0,12.5 -9.2,4.5C-17.5,2.0 -21.8,-1.1 -29.9,-2.2A3.2,3.2 0 0 1 -28.3,-8.4C-20.7,-5.5 -15.5,-6.2 -6.1,-5.3Z"/><g id="ssd"><circle cx="0.0" cy="-5.0" r="2.1"/><circle cx="0.0" cy="-11.0" r="1.8"/><circle cx="0.0" cy="-17.0" r="1.5"/><circle cx="0.0" cy="-22.5" r="1.1"/><circle cx="6.8" cy="0.3" r="2.1"/><circle cx="12.6" cy="-1.1" r="1.8"/><circle cx="18.4" cy="-2.6" r="1.5"/><circle cx="23.8" cy="-3.9" r="1.1"/><circle cx="4.4" cy="7.4" r="2.1"/><circle cx="8.2" cy="12.1" r="1.8"/><circle cx="12.0" cy="16.8" r="1.5"/><circle cx="15.4" cy="21.0" r="1.1"/><circle cx="-4.4" cy="7.4" r="2.1"/><circle cx="-8.2" cy="12.1" r="1.8"/><circle cx="-12.0" cy="16.8" r="1.5"/><circle cx="-15.4" cy="21.0" r="1.1"/><circle cx="-6.8" cy="0.3" r="2.1"/><circle cx="-12.6" cy="-1.1" r="1.8"/><circle cx="-18.4" cy="-2.6" r="1.5"/><circle cx="-23.8" cy="-3.9" r="1.1"/><circle cx="0" cy="2" r="2.6"/></g>';
document.body.prepend(defs);

// ---------- Map (Leaflet + OpenStreetMap tiles) ----------
const PINNED = SHOPS.filter(sh => sh[2] != null && sh[3] != null), UNPINNED = SHOPS.filter(sh => sh[2] == null || sh[3] == null);
const VIEWS = { town: [[20.486, -86.968], [20.524, -86.932]], island: [[20.255, -87.05], [20.612, -86.715]] };
let mv = "town", map = null, cluster = null;
const shopLine = sh => {
  const id = "r-" + slug(sh[0]), n = opStats(id).rs.length;
  return `${sh[5] ? `<a href="${esc(sh[5])}" target="_blank" rel="noopener">${esc(sh[0])}</a>` : esc(sh[0])}${sh[1] || sh[4] ? `<span>${[esc(sh[1]), sh[4] ? "pinned at its departure marina" : ""].filter(Boolean).join(" · ")}</span>` : ""}<span>${n ? `<a href="#op-${id}">${n} review${n > 1 ? "s" : ""}</a> · ` : ""}<a href="#review-${id}">Review This Shop</a></span>`;
};
function mapList() {
  const ul = document.getElementById("mshops"), hd = document.getElementById("mhead"); if (!ul || !map) return;
  const b = map.getBounds(), inView = PINNED.filter(sh => b.contains([sh[2], sh[3]])).sort((a, b) => a[0].localeCompare(b[0]));
  hd.textContent = inView.length === PINNED.length ? "" : inView.length + " dive center" + (inView.length === 1 ? "" : "s") + " in view";
  ul.innerHTML = (inView.map(sh => `<li>${shopLine(sh)}</li>`).join("") || `<li>Zoom out or drag the map to find dive centers.</li>`)
    + (UNPINNED.length ? `<li class="nopin"><strong>No Map Pin Yet</strong></li>` + UNPINNED.slice().sort((a, b) => a[0].localeCompare(b[0])).map(sh => `<li>${shopLine(sh)}</li>`).join("") : "");
}
function mapInit() {
  const el = document.getElementById("map");
  if (map) { map.remove(); map = null; }
  if (!el || !window.L) return;
  map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, zoomControl: false });
  L.control.zoom({ position: "topright" }).addTo(map);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  const bubble = (n, on) => L.divIcon({ className: "jb-bub" + (on ? " on" : ""), html: `<span>${n}</span>`, iconSize: [0, 0] });
  cluster = L.markerClusterGroup ? L.markerClusterGroup({ maxClusterRadius: 38, showCoverageOnHover: false, spiderfyOnMaxZoom: true,
    iconCreateFunction: c => { const n = c.getChildCount(), r = Math.round(Math.min(60, 26 + Math.sqrt(n) * 8)); const i = bubble(n); i.options.iconSize = [r, r]; return i; } }) : L.layerGroup();
  PINNED.forEach(sh => {
    const m = L.marker([sh[2], sh[3]], { icon: L.divIcon({ className: "jb-bub one", html: "<span></span>", iconSize: [22, 22] }), title: sh[0], alt: sh[0], keyboard: true });
    m.bindPopup(`<div class="pop">${shopLine(sh)}</div>`);
    cluster.addLayer(m);
  });
  cluster.addTo(map);
  map.fitBounds(VIEWS[mv]);
  map.on("moveend", mapList);
  el.querySelectorAll(".mtog button").forEach(b => b.addEventListener("click", e => {
    e.stopPropagation(); mv = b.dataset.v; el.querySelectorAll(".mtog button").forEach(x => x.setAttribute("aria-pressed", x === b)); map.fitBounds(VIEWS[mv]);
  }));
  L.DomEvent.disableClickPropagation(el.querySelector(".mtog"));
  mapList();
}

// ---------- Pages ----------
let st = { q: "", sort: "score" }, drawLists = null;
function home() {
  view.innerHTML = `<section class="finder" aria-label="Find a dive center"><label for="find" class="fl">Find a Dive Center to Review</label>
 <div class="fbox"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input id="find" type="search" autocomplete="off" placeholder="Type a dive center's name" role="combobox" aria-expanded="false" aria-controls="fres" aria-autocomplete="list"></div>
 <ul id="fres" class="fres" role="listbox" hidden></ul></section>
 <section class="mapsec" aria-label="Map of dive centers"><div class="mapgrid"><div class="fig map" id="map"><div class="mtog"><button type="button" data-v="town" aria-pressed="${mv === "town"}">San Miguel</button><button type="button" data-v="island" aria-pressed="${mv === "island"}">Whole Island</button></div></div>
 <div class="mlist"><h2>Cozumel Dive Centers</h2><p style="margin:4px 0 0;color:var(--mut);font-size:14px">Tap a bubble to zoom in, or a single shop to review it. <strong id="mhead" style="display:block;color:var(--ink);margin-top:8px"></strong></p><ul id="mshops"></ul></div></div></section>
 <section class="sec"><h2>Reviewed Dive Centers</h2><p class="lead">Cozumel shops rated by divers.</p>
 <div class="tools"><label class="q">Search<input id="q" type="search" placeholder="Shop name or area" value="${esc(st.q)}"></label>
 <label>Sort by<select id="sort"><option value="score">Highest score</option><option value="reviews">Most reviews</option><option value="name">Name</option></select></label></div>
 <div class="list" id="list"></div></section>`;
  const q = view.querySelector("#q"), so = view.querySelector("#sort");
  so.value = st.sort;
  const card = o => `<a class="op" href="#op-${o.id}"><div><h3>${esc(o.n)}</h3><div class="where">${esc(o.w)}</div></div>
  <div class="sc"><div class="big">${o.avg == null ? "–" : o.avg.toFixed(1)}</div>${starsBlock(o.avg, 28)}<div class="where n">${o.rs.length} review${o.rs.length === 1 ? "" : "s"}</div></div>
  <div class="chips">${topIssue(o.rs)}</div></a>`;
  drawLists = () => {
    st = { q: q.value, sort: so.value }; const t = st.q.trim().toLowerCase();
    let ops = ALLOPS.map(o => ({ ...o, ...opStats(o.id) })).filter(o => o.rs.length && (!t || (o.n + " " + o.aka.join(" ") + " " + o.w).toLowerCase().includes(t)));
    ops.sort((a, b) => st.sort === "name" ? a.n.localeCompare(b.n) : st.sort === "reviews" ? b.rs.length - a.rs.length : (b.avg ?? -1) - (a.avg ?? -1));
    view.querySelector("#list").innerHTML = ops.length ? ops.map(card).join("") : `<div class="empty">${t ? "No reviewed shops match that search yet. Use the search at the top to review one." : DBSTATE === "loading" ? "Loading reviews…" : DBSTATE === "error" ? "Reviews couldn't load right now. Please refresh in a minute." : "No reviews yet. Search for a dive center above and be the first to review it."}</div>`;
    mapList();
  };
  q.addEventListener("input", drawLists); so.addEventListener("change", drawLists);
  finder();
  mapInit(); drawLists();
}
const norm = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function finder() {
  const inp = document.getElementById("find"), ul = document.getElementById("fres"); if (!inp) return;
  let hits = [], act = -1;
  const show = () => {
    const t = norm(inp.value);
    if (!t) { ul.hidden = true; inp.setAttribute("aria-expanded", "false"); return; }
    hits = REAL.map(o => { const n = norm(o.n); return { o, k: n.startsWith(t) ? 0 : n.split(" ").some(w => w.startsWith(t)) ? 1 : n.includes(t) || o.aka.some(a => norm(a).includes(t)) ? 2 : norm(o.w).includes(t) ? 3 : 9 }; })
      .filter(x => x.k < 9).sort((a, b) => a.k - b.k || a.o.n.localeCompare(b.o.n)).slice(0, 8).map(x => x.o);
    act = hits.length ? 0 : -1;
    ul.innerHTML = hits.length ? hits.map((o, i) => { const n = opStats(o.id).rs.length; return `<li role="option" id="fr${i}" aria-selected="${i === act}"><a class="fmain" href="#review-${o.id}"><strong>${esc(o.n)}</strong>${o.w ? `<span>${esc(o.w)}</span>` : ""}${o.aka.length ? `<span>Also listed as ${esc(o.aka.join(", "))}</span>` : ""}</a><span class="fact">${n ? `<a href="#op-${o.id}">${n} review${n > 1 ? "s" : ""}</a>` : ""}<a class="btn sm" href="#review-${o.id}">Review</a></span></li>`; }).join("")
      : `<li class="fnone">No dive center by that name yet. Check the spelling, or find it on the map below.</li>`;
    ul.hidden = false; inp.setAttribute("aria-expanded", "true"); mark();
  };
  const mark = () => { ul.querySelectorAll("[role=option]").forEach((li, i) => li.setAttribute("aria-selected", i === act)); if (act >= 0) inp.setAttribute("aria-activedescendant", "fr" + act); else inp.removeAttribute("aria-activedescendant"); };
  inp.addEventListener("input", show);
  inp.addEventListener("focus", show);
  inp.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" && hits.length) { act = (act + 1) % hits.length; mark(); e.preventDefault(); }
    else if (e.key === "ArrowUp" && hits.length) { act = (act - 1 + hits.length) % hits.length; mark(); e.preventDefault(); }
    else if (e.key === "Enter" && act >= 0) { e.preventDefault(); location.hash = "review-" + hits[act].id; }
    else if (e.key === "Escape") { ul.hidden = true; inp.setAttribute("aria-expanded", "false"); }
  });
  document.addEventListener("click", e => { if (!e.target.closest(".finder")) ul.hidden = true; });
}
function rate(rs, i) { const c = C[i]; const seen = rs.filter(r => r.a[i] !== "u"); if (!seen.length) return null; const bad = seen.filter(r => c.good ? r.a[i] === "n" : r.a[i] === "y").length; return { bad, seen: seen.length }; }
function topIssue(rs) {
  const iss = C.map((c, i) => ({ c, r: rate(rs, i) })).filter(x => x.r && x.r.bad > 0).sort((a, b) => b.r.bad * b.c.w - a.r.bad * a.c.w);
  if (!iss.length) return "";
  return iss.slice(0, 1).map(x => `<span class="chip b">${prob(x.c)} · ${x.r.bad} of ${x.r.seen}</span>`).join("");
}
const REASONS = ["Fake or spam", "Offensive or personal", "Wrong dive center", "Something else"];
function reportBox(r) {
  if (!r.remote) return "";
  if (getLS(REPKEY, []).includes(r.id)) return `<div class="rep done">Reported. Thanks, we'll take a look.</div>`;
  return `<details class="rep" data-id="${esc(r.id)}"><summary>Report</summary><div class="repf"><label class="fld">What's wrong with this review?<select>${REASONS.map(x => `<option>${x}</option>`).join("")}</select></label><button type="button" class="btn ghost sm">Send Report</button><span class="repmsg" role="status"></span></div></details>`;
}
function opPage(id) {
  const o = findOp(id); if (!o) { home(); return; }
  const { rs, avg } = opStats(id);
  const n = rs.length, fmtLoss = x => x === 0 ? "0" : "−" + (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const rows = C.map((c, i) => {
    const bad = rs.filter(r => c.good ? r.a[i] === "n" : r.a[i] === "y").length;
    const unseen = rs.filter(r => r.a[i] === "u").length, ok = n - bad - unseen;
    const loss = n ? c.w * bad / n : 0;
    const seg = (k, v) => v ? `<i class="${k}" style="flex:${v}"></i>` : "";
    const parts = [bad ? `<b class="sb">${bad} reported it</b>` : "", ok ? `${ok} ${GOODSAID[c.k] || "said no"}` : ""].filter(Boolean).join(" · ");
    return `<div class="lrow${bad ? " hit" : ""}"><div class="lt"><span>${prob(c)}</span><b title="Average sea stars lost per review">${fmtLoss(loss)}</b></div>
     <div class="sbar" aria-hidden="true">${seg("bad", bad)}${seg("ok", ok)}</div><div class="lc">${parts || "No answers yet"}</div></div>`;
  }).join("");
  const lost = n ? 5 - avg : 0;  const list = rs.slice().sort((a, b) => b.d.localeCompare(a.d)).map(r => `<div class="rev"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><strong>${esc(r.site)}</strong>${starsBlock(score(r.a), 24)}</div>
  <div class="meta">${esc(r.who)} · dived ${fmtD(r.d)}${r.mine ? " · your review" : ""}</div><p>${esc(r.txt)}</p><div class="chips">${chips(r.a)}</div>${reportBox(r)}</div>`).join("");
  view.innerHTML = `<a class="back" href="#home">← All Operators</a>
 <div class="opgrid"><div class="card"><h1 style="font-size:clamp(28px,3.6vw,40px)">${esc(o.n)}</h1><div class="where" style="color:var(--mut);margin:4px 0 14px">${[esc(o.w), o.web ? `<a href="${esc(o.web)}" target="_blank" rel="noopener">Website</a>` : ""].filter(Boolean).join(" · ")}</div>
  <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><span class="big">${avg == null ? "–" : avg.toFixed(1)}</span><div>${starsBlock(avg, 40)}<div style="color:var(--mut);font-size:14px">Average of ${rs.length} review${rs.length === 1 ? "" : "s"}</div></div></div>
  <h2 style="margin-top:24px">Where Stars Were Lost</h2><p style="color:var(--mut);font-size:14px;margin:0 0 12px">${n ? `Every review starts at 5 sea stars. On average, reviews of this shop lost ${fmtLoss(lost).replace("−", "")} star${Math.abs(lost - 1) < .05 ? "" : "s"}. The number beside each issue is its average cost per review.` : "Every review starts at 5 sea stars and loses stars for each problem a diver reports."}</p>
  <div class="lkey" aria-hidden="true"><span><i class="bad"></i>Reported</span><span><i class="ok"></i>Didn't happen</span></div>
  <div class="lrows">${rows}</div>
  <p style="margin-top:18px"><a class="btn" href="#review-${o.id}">Review This Operator</a></p></div>
 <div class="card"><h2>Reviews</h2>${list || `<div class="empty">${DBSTATE === "loading" ? "Loading reviews…" : `No reviews yet. <a href="#review-${o.id}">Be the first to review ${esc(o.n)}.</a>`}</div>`}</div></div>`;
  view.querySelectorAll(".rep[data-id] button").forEach(b => b.addEventListener("click", async () => {
    const box = b.closest(".rep"), id = box.dataset.id, msg = box.querySelector(".repmsg");
    b.disabled = true; msg.textContent = "Sending…";
    try {
      await api.report(id, box.querySelector("select").value);
      const done = getLS(REPKEY, []); done.push(id); setLS(REPKEY, done);
      box.outerHTML = `<div class="rep done">Reported. Thanks, we'll take a look.</div>`;
    } catch (e) { b.disabled = false; msg.textContent = /Too many/.test(e.message) ? e.message : "That didn't go through. Please try again later."; }
  }));
}
function form(pre) {
  const op1 = o => `<option value="${o.id}"${o.id === pre ? " selected" : ""}>${esc(o.n)}</option>`;
  const opts = REAL.slice().sort((a, b) => a.n.localeCompare(b.n)).map(op1).join("");
  const now = new Date(); const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  view.innerHTML = `<a class="back" href="${pre ? "#op-" + pre : "#home"}">← Back</a><h1 style="font-size:clamp(30px,4vw,44px);margin-bottom:6px">Review an Operator's Reef Manners</h1>
 <p style="color:var(--mut);margin:0 0 18px;max-width:62ch">Answer only what you saw yourself. "Not seen" never counts for or against the operator.</p>
 <form class="f" id="rf"><div><div class="two"><label class="fld">Operator<select id="f-op" required><option value="">Choose…</option>${opts}</select></label>
 <label class="fld">Dive site<input id="f-site" required maxlength="80" placeholder="e.g. Palancar Gardens"></label>
 <label class="fld">Date of the dive<input id="f-date" type="date" required min="2000-01-01" max="${today}" value="${today}"></label>
 <label class="fld">Your name or initials<input id="f-who" required maxlength="60" placeholder="e.g. Sam K."></label></div>
 <label class="hp" aria-hidden="true">Leave this empty<input id="f-web" tabindex="-1" autocomplete="off"></label>
 ${C.map((c, i) => `<div class="q1"><div class="ql">${c.t}</div><div class="qh">${c.q}</div><div class="seg" role="radiogroup" aria-label="${c.t}">${["y", "n", "u"].map(v => `<label><input type="radio" name="c${i}" id="c${i}-${v}" value="${v}"${v === "u" ? " checked" : ""}>${ANS[v]}</label>`).join("")}</div></div>`).join("")}
 <label class="fld" style="margin-top:14px">What happened (optional)<textarea id="f-txt" rows="4" maxlength="2000" placeholder="Describe the moment that shaped your answers."></textarea></label>
 <label class="cert"><input type="checkbox" id="f-cert" required> <span>I certify that this review is directly from my own experience and I am in no way affiliated with this operator</span></label>
 <div id="err" role="alert" style="color:var(--bad);min-height:1.5em"></div>
 <p id="dbst" style="font-size:14px;color:var(--mut);margin:0 0 12px">${API ? `Your review will be public. Only review dives you took yourself, and leave out people's full names and contact details. <a href="#privacy">Guidelines &amp; Privacy</a>` : "Reviews posted here are saved only in this browser for now."}</p><button class="btn" type="submit" id="post">Post Review</button> <button class="btn ghost" type="reset">Clear Answers</button></div>
 <aside class="card live"><h2>This Review Scores</h2><div style="display:flex;align-items:center;gap:12px"><span class="big" id="lv">5.0</span><span id="ls"></span></div><ul class="sum" id="lsum"></ul>
 <p style="font-size:14px;color:var(--mut);margin:10px 0 0">Starts at 5. Each harmful act or missing good practice takes stars away; the result rounds to the nearest half star.</p></aside></form>`;
  const f = view.querySelector("#rf");
  const ans = () => C.map((c, i) => (f.querySelector(`input[name=c${i}]:checked`) || {}).value || "u").join("");
  const upd = () => {
    const a = ans(), d = deductions(a), s = score(a); view.querySelector("#lv").textContent = s.toFixed(1); view.querySelector("#ls").innerHTML = starsBlock(s, 32);
    const lines = C.map((c, i) => d[i] ? `<li><span>${prob(c)}</span><span>−${d[i]}</span></li>` : "").join("");
    view.querySelector("#lsum").innerHTML = `<li><span>Starting score</span><span>5</span></li>${lines || '<li><span>Nothing reported against them</span><span>−0</span></li>'}<li><strong>Score</strong><strong>${s.toFixed(1)}</strong></li>`;
  };
  f.addEventListener("change", upd); f.addEventListener("reset", () => setTimeout(upd, 0)); upd();
  f.addEventListener("submit", async e => {
    e.preventDefault(); const err = view.querySelector("#err");
    const op = f.querySelector("#f-op").value, site = f.querySelector("#f-site").value.trim().slice(0, 80), who = f.querySelector("#f-who").value.trim().slice(0, 60), d = f.querySelector("#f-date").value;
    const a = ans(); if (!op || !site || !who || !d) { err.textContent = "Pick an operator and fill in the site, date and your name."; return; }
    if (/^u+$/.test(a)) { err.textContent = "Answer at least one question with yes or no."; return; }
    if (!f.querySelector("#f-cert").checked) { err.textContent = "Please tick the box to certify this review is from your own experience."; return; }
    if (d > today) { err.textContent = "The dive date can't be in the future."; return; }
    const txt = f.querySelector("#f-txt").value.trim().slice(0, 2000);
    if (f.querySelector("#f-web").value) { location.hash = "op-" + op; return; } // bot trap
    if (!API) { const mine = getLS(KEY, []); mine.push({ op, who, d, site, a, txt: txt || "No comment added.", mine: true }); setLS(KEY, mine); location.hash = "op-" + op; return; }
    const b = view.querySelector("#post"); b.disabled = true; b.textContent = "Posting…"; err.textContent = "";
    try {
      await api.post({ op, who, site, dive_date: d, answers: a, txt });
      await load(); location.hash = "op-" + op;
    } catch (x) {
      b.disabled = false; b.textContent = "Post Review";
      err.textContent = /Too many|short break/.test(x.message) ? x.message : "This review couldn't be posted. Please check your answers and try again in a minute.";
    }
  });
}
function how() {
  view.innerHTML = `<a class="back" href="#home">← All Operators</a><div class="opgrid"><div><h1 style="font-size:clamp(30px,4vw,44px);margin-bottom:12px">How Sea Stars Are Counted</h1>
 <p>Each review starts at 5 sea stars. Reviewers answer five yes, no or not-seen questions about what the crew did. Harmful acts by staff take away the most; a guide who lets divers touch the reef takes away less. A review cannot go below 0, and an operator's score is the average of its reviews.</p>
 <details><summary>Answers That Never Count</summary><p>"Not seen" has no effect, so a diver who saw no contact doesn't punish the shop. Things divers do on their own only count if the guide failed to step in.</p></details></div>
 <div class="card"><h2>Weights per Question</h2><div class="rows">${C.map(c => `<div class="row"><span>${c.good ? "Answered no: " + c.t.toLowerCase() : "Answered yes: " + c.t.toLowerCase()}</span><b>−${c.w}</b><div class="bar"><i style="width:${c.w / 1.5 * 100}%;background:var(--star)"></i></div></div>`).join("")}</div></div></div>`;
}
function privacy() {
  view.innerHTML = `<a class="back" href="#home">← All Operators</a><div style="max-width:62ch"><h1 style="font-size:clamp(30px,4vw,44px);margin-bottom:12px">Guidelines &amp; Privacy</h1>
 <h2 style="font-size:24px;margin:24px 0 8px">Review Guidelines</h2>
 <ul>
  <li>Only review dives you took yourself, with the operator you name.</li>
  <li>Stick to what the crew did around the reef and marine life. Prices, food and boat comfort belong on other review sites.</li>
  <li>Describe what happened, not who people are. No insults, and no full names, photos or contact details of guides or other divers.</li>
  <li>One review per dive trip. Don't review a shop you own, work for or compete with.</li>
 </ul>
 <p>Any visitor can report a review. Reviews that break these guidelines may be hidden by the site owner. Reviews reported by several visitors are hidden automatically until they are checked.</p>
 <h2 style="font-size:24px;margin:28px 0 8px">Privacy</h2>
 <p>Just Bubbles has no visitor accounts and sets no tracking or advertising cookies.</p>
 <h3 style="font-size:18px;margin:20px 0 6px">What we store</h3>
 <p><strong>Your review.</strong> Everything you type in the review form (name or initials, dive site, date, answers and comment) is stored and shown publicly, so that other divers can read it. Use initials if you prefer.</p>
 <p><strong>A spam-protection code.</strong> When you post or report a review, the site turns your internet (IP) address into a scrambled code and keeps it for about two days, so it can limit how often one visitor posts or reports. Your actual IP address is not stored.</p>
 <p><strong>Reports.</strong> If you report a review, the reason you pick is kept so the site owner can check it.</p>
 <p><strong>Backups.</strong> Public reviews are backed up twice a week, and each backup copy is kept for up to 90 days.</p>
 <h3 style="font-size:18px;margin:20px 0 6px">Services that see your IP address</h3>
 <p>Like any website, loading this one means your browser sends your IP address to the services it uses: GitHub Pages (hosts the site), Supabase (stores reviews), OpenStreetMap (map images) and Cloudflare Web Analytics (counts visits without cookies, recording things like pages viewed, country and device type). The site's fonts are served from the site itself.</p>
 <h3 style="font-size:18px;margin:20px 0 6px">Why</h3>
 <p>We use this information only to run the site: to show reviews, prevent spam and abuse, and understand roughly how many people visit. We don't sell it or use it for advertising.</p>
 <h3 style="font-size:18px;margin:20px 0 6px">Your choices</h3>
 <p>To see, correct or remove your review or anything else we hold about you, or with any other question, email <a href="mailto:justbubblescozumel@gmail.com">justbubblescozumel@gmail.com</a>.</p></div>`;
}
const route = quiet => {
  const h = location.hash.slice(1); uid = 0; drawLists = null; if (map && !(h === "" || h === "home" || h === "about")) { map.remove(); map = null; }
  if (h.startsWith("op-")) opPage(canon(h.slice(3))); else if (h.startsWith("review-")) form(canon(h.slice(7))); else if (h === "write") form(""); else if (h === "how") how(); else if (h === "privacy") privacy(); else home();
  if (quiet === true) return; if (h === "about") document.getElementById("about").scrollIntoView(); else if (h && h !== "home") window.scrollTo(0, document.querySelector("main").offsetTop - 8);
};
const refresh = () => { const h = location.hash.slice(1); if (drawLists) drawLists(); else if (h.startsWith("op-")) { const y = window.scrollY; opPage(canon(h.slice(3))); window.scrollTo(0, y); } };
async function load() {
  if (!API) return;
  try { REMOTE = (await api.reviews()).map(clean).filter(Boolean); DBSTATE = "ok"; } catch (e) { DBSTATE = "error"; }
  refresh();
}
window.addEventListener("hashchange", () => route()); route(); load();
}
