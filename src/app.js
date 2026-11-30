/* Field Medicine Handbook — app logic. Content is injected at build time as window.FMH. */
(function () {
  "use strict";
  var D = window.FMH;
  var SRC = {};
  D.sources.forEach(function (s) { SRC[s.id] = s; });
  var CARDS = {};
  D.chapters.forEach(function (ch) { ch.cards.forEach(function (c) { c.chapter = ch; CARDS[c.id] = c; }); });

  /* ---------- storage (device only) ---------- */
  var KEY = "fmh.v1";
  var mem = { accepted: false, stars: [], recent: [], people: [], kit: {} };
  function load() {
    try { var raw = localStorage.getItem(KEY); if (raw) mem = Object.assign(mem, JSON.parse(raw)); } catch (e) {}
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {}
  }
  load();

  /* ---------- helpers ---------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function refs(list) {
    return '<span class="refs">[' + list.map(function (r) {
      var p = r.split(":"); return esc(p[0] + (p[1] ? " §" + p[1] : ""));
    }).join("; ") + "]</span>";
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function stamp(ts) { var d = new Date(ts); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function dayLabel(ts) { var d = new Date(ts); return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function toast(msg) {
    var t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1800);
  }

  function ask(msg, opts) {
    opts = opts || {};
    return new Promise(function (res) {
      var g = document.createElement("div"); g.className = "gate modal";
      g.innerHTML = '<div class="inner panel"><p style="font-weight:650;margin-top:0">' + esc(msg) + "</p>" +
        (opts.input ? '<div class="field"><input id="askin" maxlength="40" placeholder="' + esc(opts.input) + '"></div>' : "") +
        '<div class="cardfoot"><button class="btn ' + (opts.danger ? "signal" : "solid") + '" id="askok">' + esc(opts.ok || "OK") + '</button><button class="btn" id="askno">Cancel</button></div></div>';
      document.body.appendChild(g);
      var inp = g.querySelector("#askin"); if (inp) inp.focus();
      function done(v) { g.remove(); res(v); }
      g.querySelector("#askok").onclick = function () { done(inp ? inp.value.trim() : true); };
      g.querySelector("#askno").onclick = function () { done(null); };
    });
  }
  var NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  var CAN_PRINT = !NATIVE && window.self === window.top;
  function shareText(title, txt) {
    if (navigator.share) { navigator.share({ title: title, text: txt }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast("Copied"); }, function () { toast("Copy not available"); });
  }
  function cardPlain(c) {
    var L = [c.title.toUpperCase() + " (Field Medicine Handbook, ch " + c.chapter.num + ")"];
    [["look", "RECOGNIZE"], ["call", "CALL"], ["steps", "DO"], ["avoid", "AVOID"]].forEach(function (k) {
      if (c[k[0]].length) { L.push(k[1]); c[k[0]].forEach(function (i, n) { L.push((k[0] === "steps" ? (n + 1) + ". " : "- ") + i[0] + " [" + i[1].join("; ") + "]"); }); }
    });
    return L.join("\n");
  }

  /* ---------- routing ---------- */
  var view = { tab: "book", chapter: null, card: null, q: "" };
  var main = $("#main");
  function go(patch) { Object.assign(view, patch); render(); window.scrollTo(0, 0); }

  function render() {
    document.querySelectorAll("nav.tabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === view.tab); });
    if (view.tab === "book") return view.card ? renderCard(CARDS[view.card]) : view.chapter ? renderChapter(view.chapter) : renderIndex();
    if (view.tab === "log") return renderLog();
    if (view.tab === "kit") return renderKit();
    if (view.tab === "saved") return renderSaved();
    if (view.tab === "about") return renderAbout();
  }

  /* ---------- handbook ---------- */
  function renderIndex() {
    var h = '<h1>Field Medicine Handbook</h1><p class="sub">Evidence-based care for when help is delayed. Tap a chapter.</p>';
    h += '<input class="search" id="q" type="search" placeholder="Search: tourniquet, burn, snake, CO…" value="' + esc(view.q) + '" aria-label="Search">';
    h += '<div id="results"></div><div id="chapters">';
    var part = "";
    D.chapters.forEach(function (ch) {
      if (ch.part !== part) { if (part) h += "</ul>"; part = ch.part; h += '<div class="part">' + esc(part) + '</div><ul class="ledger">'; }
      h += '<li><button data-ch="' + ch.id + '"><span class="n">' + ch.num + '</span><span class="t">' + esc(ch.title) +
        '<span class="l">' + esc(ch.lead) + '</span></span><span class="arrow">›</span></button></li>';
    });
    h += "</ul></div>";
    main.innerHTML = h;
    main.querySelectorAll("[data-ch]").forEach(function (b) { b.onclick = function () { go({ chapter: b.dataset.ch }); }; });
    var q = $("#q");
    q.oninput = function () { view.q = q.value; search(); };
    if (view.q) search();
  }
  function cardText(c) {
    var t = [c.title, c.chapter.title];
    ["look", "call", "steps", "avoid"].forEach(function (k) { c[k].forEach(function (i) { t.push(i[0]); }); });
    return t.join(" ").toLowerCase();
  }
  function search() {
    var q = view.q.trim().toLowerCase(), box = $("#results"), chs = $("#chapters");
    if (!q) { box.innerHTML = ""; chs.style.display = ""; return; }
    chs.style.display = "none";
    var words = q.split(/\s+/);
    var hits = Object.keys(CARDS).map(function (k) { return CARDS[k]; }).filter(function (c) {
      var t = cardText(c); return words.every(function (w) { return t.indexOf(w) >= 0; });
    });
    box.innerHTML = hits.length ? '<ul class="ledger">' + hits.map(function (c) {
      return '<li><button data-card="' + c.id + '"><span class="n">' + c.chapter.num + '</span><span class="t">' + esc(c.title) +
        '<span class="l">' + esc(c.chapter.title) + '</span></span><span class="arrow">›</span></button></li>';
    }).join("") + "</ul>" : '<p class="empty">No match. Try a simpler word.</p>';
    box.querySelectorAll("[data-card]").forEach(function (b) { b.onclick = function () { openCard(b.dataset.card); }; });
  }
  function openCard(id) { var c = CARDS[id]; go({ tab: "book", chapter: c.chapter.id, card: id }); }
  function renderChapter(id) {
    var ch = D.chapters.filter(function (x) { return x.id === id; })[0];
    var h = '<button class="back" id="back">‹ All chapters</button><div class="part">Chapter ' + ch.num + " · " + esc(ch.part) + "</div>";
    h += "<h1>" + esc(ch.title) + '</h1><p class="sub">' + esc(ch.lead) + "</p>";
    h += ch.cards.map(cardHTML).join("");
    main.innerHTML = h;
    $("#back").onclick = function () { go({ chapter: null, card: null }); };
    wireCards();
  }
  function renderCard(c) {
    remember(c.id);
    var h = '<button class="back" id="back">‹ ' + esc(c.chapter.title) + "</button>" + cardHTML(c);
    main.innerHTML = h;
    $("#back").onclick = function () { go({ card: null }); };
    wireCards();
  }
  function list(items, tag, cls) {
    return "<" + tag + ' class="' + cls + '">' + items.map(function (i) { return "<li><span>" + esc(i[0]) + " " + refs(i[1]) + "</span></li>"; }).join("") + "</" + tag + ">";
  }
  function cardHTML(c) {
    var on = mem.stars.indexOf(c.id) >= 0;
    var h = '<article class="cardx" id="card-' + c.id + '"><div class="cardhead"><h2>' + esc(c.title) + "</h2>" +
      '<button class="star' + (on ? " on" : "") + '" data-star="' + c.id + '" aria-label="Save card">' + (on ? "★" : "☆") + "</button></div>";
    if (c.look.length) h += '<div class="sec look">Recognize</div>' + list(c.look, "ul", "plain");
    if (c.call.length) h += '<div class="sec call">Call for help</div><div class="callbox">' + c.call.map(function (i) { return "<p>" + esc(i[0]) + " " + refs(i[1]) + "</p>"; }).join("") + "</div>";
    if (c.steps.length) h += '<div class="sec do">Do</div>' + list(c.steps, "ol", "steps");
    if (c.avoid.length) h += '<div class="sec no">Avoid</div>' + list(c.avoid, "ul", "plain nobox");
    if (c.log) h += '<p class="logtip">' + esc(c.log) + "</p>";
    h += '<div class="cardfoot"><button class="btn small" data-logcard="' + c.id + '">Log this in Care Log</button><button class="btn small" data-sharecard="' + c.id + '">Share card</button></div></article>';
    return h;
  }
  function wireCards() {
    main.querySelectorAll("[data-star]").forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.star, i = mem.stars.indexOf(id);
        if (i >= 0) mem.stars.splice(i, 1); else mem.stars.unshift(id);
        save(); b.classList.toggle("on"); b.textContent = b.classList.contains("on") ? "★" : "☆";
      };
    });
    main.querySelectorAll("[data-logcard]").forEach(function (b) {
      b.onclick = function () { pendingNote = "Followed card: " + CARDS[b.dataset.logcard].title; go({ tab: "log" }); };
    });
    main.querySelectorAll("[data-sharecard]").forEach(function (b) { b.onclick = function () { shareText(CARDS[b.dataset.sharecard].title, cardPlain(CARDS[b.dataset.sharecard])); }; });
  }
  function remember(id) {
    mem.recent = [id].concat(mem.recent.filter(function (x) { return x !== id; })).slice(0, 8); save();
  }

  /* ---------- saved & recent ---------- */
  function renderSaved() {
    var h = "<h1>Saved</h1><p class=\"sub\">Starred cards and the ones you opened last. Print them for your kit.</p>";
    function rows(ids) {
      ids = ids.filter(function (i) { return CARDS[i]; });
      if (!ids.length) return '<p class="empty">Nothing here yet.</p>';
      return '<ul class="ledger">' + ids.map(function (i) { var c = CARDS[i];
        return '<li><button data-card="' + i + '"><span class="n">' + c.chapter.num + '</span><span class="t">' + esc(c.title) + '<span class="l">' + esc(c.chapter.title) + '</span></span><span class="arrow">›</span></button></li>'; }).join("") + "</ul>";
    }
    h += '<div class="part">Starred</div>' + rows(mem.stars);
    h += '<div class="part">Recently opened</div>' + rows(mem.recent);
    if (CAN_PRINT) h += '<div class="cardfoot"><button class="btn" id="printstar">Print starred cards</button><button class="btn" id="printall">Print all cards</button></div>';
    main.innerHTML = h;
    main.querySelectorAll("[data-card]").forEach(function (b) { b.onclick = function () { openCard(b.dataset.card); }; });
    if (CAN_PRINT) {
      $("#printstar").onclick = function () { if (!mem.stars.length) return toast("Star a card first"); printCards(mem.stars); };
      $("#printall").onclick = function () { printCards(Object.keys(CARDS)); };
    }
  }
  function printCards(ids) {
    var prev = main.innerHTML;
    main.innerHTML = ids.map(function (i) { return '<div class="printcard"><div class="part">Field Medicine Handbook · Ch ' + CARDS[i].chapter.num + "</div>" + cardHTML(CARDS[i]) + "</div>"; }).join("");
    setTimeout(function () { window.print(); main.innerHTML = prev; render(); }, 50);
  }

  /* ---------- care log ---------- */
  var pendingNote = "";
  var activePerson = null;
  var EV = [
    ["vitals", "Vitals check"], ["tq", "Tourniquet on"], ["bleed", "Bleeding check"], ["dressing", "Dressing change"],
    ["med", "Medicine given"], ["fluid", "Drink / fluids"], ["urine", "Urine passed"], ["temp", "Warming / cooling"], ["note", "Note"]
  ];
  function evName(k) { for (var i = 0; i < EV.length; i++) if (EV[i][0] === k) return EV[i][1]; return k; }
  function person() { return mem.people.filter(function (p) { return p.id === activePerson; })[0]; }
  function renderLog() {
    if (!activePerson && mem.people.length) activePerson = mem.people[0].id;
    var p = person();
    var h = '<h1>Care Log</h1><p class="sub">Keep a timed record over hours or days. Show it to responders when they arrive.</p>';
    h += '<div class="people">' + mem.people.map(function (x) {
      return '<button class="chip' + (x.id === activePerson ? " on" : "") + '" data-person="' + x.id + '">' + esc(x.name) + "</button>";
    }).join("") + '<button class="chip" id="addp">+ Person</button></div>';
    if (!p) {
      h += '<p class="empty">Add the injured or sick person to start a log.</p>';
      main.innerHTML = h; wireLog(); return;
    }
    h += '<div class="panel">' +
      '<div class="field"><label for="ev">What happened</label><select id="ev">' + EV.map(function (e) { return '<option value="' + e[0] + '">' + e[1] + "</option>"; }).join("") + "</select></div>" +
      '<div class="field" style="margin-top:10px"><label for="at">Time</label><input id="at" type="datetime-local"></div>' +
      '<div id="vit" class="grid2" style="margin-top:10px">' +
      '<div class="field"><label for="pulse">Pulse /min</label><input id="pulse" inputmode="numeric" maxlength="3"></div>' +
      '<div class="field"><label for="resp">Breaths /min</label><input id="resp" inputmode="numeric" maxlength="3"></div>' +
      '<div class="field"><label for="temp">Temp °F</label><input id="temp" inputmode="decimal" maxlength="5"></div>' +
      '<div class="field"><label for="avpu">Alertness</label><select id="avpu"><option value="">—</option><option>Alert</option><option>Responds to voice</option><option>Responds to pain only</option><option>Unresponsive</option></select></div></div>' +
      '<div class="field" style="margin-top:10px"><label for="note">Details</label><textarea id="note" placeholder="What you saw, what you did, product name and amount exactly as written on the label…">' + esc(pendingNote) + "</textarea></div>" +
      '<div class="cardfoot"><button class="btn solid" id="addev">Add to log</button></div></div>';
    h += '<div class="cardfoot noprint"><button class="btn" id="share">Share / copy for responders</button>' + (CAN_PRINT ? '<button class="btn" id="printlog">Print log</button>' : '') + '<button class="btn" id="delp">Remove person</button></div>';
    h += timelineHTML(p);
    main.innerHTML = h;
    pendingNote = "";
    var now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    $("#at").value = now.toISOString().slice(0, 16);
    var ev = $("#ev"), vit = $("#vit");
    ev.onchange = function () { vit.style.display = ev.value === "vitals" ? "" : "none"; };
    ev.onchange();
    wireLog();
  }
  function timelineHTML(p) {
    if (!p.events.length) return '<p class="empty">No entries yet.</p>';
    var evs = p.events.slice().sort(function (a, b) { return b.t - a.t; }), h = "", day = "";
    evs.forEach(function (e) {
      var d = dayLabel(e.t);
      if (d !== day) { if (day) h += "</ul>"; day = d; h += '<div class="day">' + esc(d) + '</div><ul class="timeline">'; }
      h += '<li class="ev-' + e.k + '"><button class="del" data-del="' + e.id + '" aria-label="Delete entry">✕</button><div class="when">' + stamp(e.t) + '</div><div class="what">' + esc(evName(e.k)) + "</div>" + (e.v ? "<div>" + esc(e.v) + "</div>" : "") + (e.n ? "<div>" + esc(e.n) + "</div>" : "") + "</li>";
    });
    return h + "</ul>";
  }
  function wireLog() {
    main.querySelectorAll("[data-person]").forEach(function (b) { b.onclick = function () { activePerson = b.dataset.person; render(); }; });
    $("#addp").onclick = function () {
      ask("Who is this log for?", { input: "Dad, Neighbor, Patient 1", ok: "Add" }).then(function (name) {
        if (!name) return;
        var p = { id: uid(), name: name.slice(0, 40), events: [] }; mem.people.push(p); activePerson = p.id; save(); render();
      });
    };
    var add = $("#addev");
    if (!add) return;
    add.onclick = function () {
      var k = $("#ev").value, t = new Date($("#at").value).getTime() || Date.now(), v = "";
      if (k === "vitals") {
        var parts = [];
        if ($("#pulse").value) parts.push("Pulse " + $("#pulse").value);
        if ($("#resp").value) parts.push("Breaths " + $("#resp").value);
        if ($("#temp").value) parts.push("Temp " + $("#temp").value + "°F");
        if ($("#avpu").value) parts.push($("#avpu").value);
        v = parts.join(" · ");
      }
      var n = $("#note").value.trim().slice(0, 600);
      if (!v && !n && k === "note") return toast("Write a note first");
      person().events.push({ id: uid(), k: k, t: t, v: v, n: n }); save(); toast("Logged " + stamp(t)); render();
    };
    main.querySelectorAll("[data-del]").forEach(function (b) {
      b.onclick = function () {
        ask("Delete this entry?", { ok: "Delete", danger: true }).then(function (y) { if (!y) return;
          var p = person(); p.events = p.events.filter(function (e) { return e.id !== b.dataset.del; }); save(); render(); });
      };
    });
    $("#delp").onclick = function () {
      ask("Remove this person and their whole log from this device?", { ok: "Remove", danger: true }).then(function (y) { if (!y) return;
        mem.people = mem.people.filter(function (x) { return x.id !== activePerson; }); activePerson = null; save(); render(); });
    };
    $("#share").onclick = function () {
      var p = person(), lines = ["CARE LOG: " + p.name];
      p.events.slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (e) {
        lines.push(dayLabel(e.t) + " " + stamp(e.t) + "  " + evName(e.k) + (e.v ? " — " + e.v : "") + (e.n ? " — " + e.n : ""));
      });
      var txt = lines.join("\n");
      shareText("Care Log", txt);
    };
    if ($("#printlog")) $("#printlog").onclick = function () { window.print(); };
  }

  /* ---------- kit ---------- */
  function renderKit() {
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var soon = new Date(today.getTime() + 30 * 864e5);
    var have = 0, exp = 0, near = 0;
    var rows = D.kit.map(function (it) {
      var st = mem.kit[it.id] || {}, badge = "";
      if (st.have) have++;
      if (st.exp) {
        var d = new Date(st.exp + "T00:00:00");
        if (d < today) { exp++; badge = '<span class="badge exp">EXPIRED</span>'; }
        else if (d <= soon) { near++; badge = '<span class="badge soon">≤30 DAYS</span>'; }
      }
      var used = it.for.filter(function (f) { return CARDS[f]; }).map(function (f) { return CARDS[f].title; }).join(", ");
      return '<div class="kitrow"><input type="checkbox" data-have="' + it.id + '"' + (st.have ? " checked" : "") + ' aria-label="Have ' + esc(it.name) + '">' +
        '<div><span class="nm">' + esc(it.name) + "</span>" + badge + '<span class="for">Used in: ' + esc(used) + "</span></div>" +
        '<input type="date" data-exp="' + it.id + '" value="' + esc(st.exp || "") + '" aria-label="Expiry date for ' + esc(it.name) + '"></div>';
    }).join("");
    main.innerHTML = '<h1>Home Kit</h1><p class="sub">Check what you have and enter expiry dates. Items are linked to the cards that use them.</p>' +
      '<div class="summary"><span>HAVE ' + have + "/" + D.kit.length + '</span><span style="color:var(--signal)">EXPIRED ' + exp + '</span><span style="color:var(--warn)">SOON ' + near + "</span></div>" + rows;
    main.querySelectorAll("[data-have]").forEach(function (b) {
      b.onchange = function () { var s = mem.kit[b.dataset.have] = mem.kit[b.dataset.have] || {}; s.have = b.checked; save(); renderKit(); };
    });
    main.querySelectorAll("[data-exp]").forEach(function (b) {
      b.onchange = function () { var s = mem.kit[b.dataset.exp] = mem.kit[b.dataset.exp] || {}; s.exp = b.value; save(); renderKit(); };
    });
  }

  /* ---------- about ---------- */
  function renderAbout() {
    main.innerHTML = "<h1>About</h1>" +
      '<div class="disclaim"><b>Not medical advice.</b> This handbook gives general first aid information from published guidelines. It does not diagnose and does not replace a doctor, 911, or Poison Help (1-800-222-1222). In an emergency, call 911 first. Get hands-on training (first aid, CPR, STOP THE BLEED).</div>' +
      '<div class="part">Sources</div><p class="sub">Every step in this app shows its source in brackets. Content checked against these sources on ' + esc(D.checked) + ".</p>" +
      D.sources.map(function (s) { return '<div class="src"><b>' + esc(s.id) + "</b> — " + esc(s.citation) + "<br><span class=\"refs\">" + esc(s.url) + "</span></div>"; }).join("") +
      '<div class="part">Privacy</div><p>No account. No tracking. No data leaves this device. Your Care Log and Kit are stored only on this phone and are erased if you delete the app.</p>' +
      '<p><a href="privacy.html">Privacy policy</a></p>' +
      '<div class="part">App</div><p>Version ' + esc(D.version) + "<br>HAKOYA LLC dba Auravyx Systems</p>" +
      '<div class="cardfoot"><button class="btn" id="wipe">Erase all data on this device</button></div>';
    $("#wipe").onclick = function () {
      ask("Erase Care Log, Kit and saved cards from this device?", { ok: "Erase", danger: true }).then(function (y) { if (!y) return;
        mem = { accepted: true, stars: [], recent: [], people: [], kit: {} }; save(); toast("Erased"); render(); });
    };
  }

  /* ---------- first-run notice ---------- */
  function gate() {
    if (mem.accepted) return;
    var g = document.createElement("div"); g.className = "gate";
    g.innerHTML = '<div class="inner"><h1>Before you use this handbook</h1>' +
      '<div class="disclaim"><p><b>In an emergency, call 911 first.</b> For poisoning, call Poison Help: 1-800-222-1222.</p>' +
      "<p>This app gives general first aid steps from published guidelines (American Heart Association and American Red Cross, American College of Surgeons STOP THE BLEED, CDC). It is not a diagnosis and not a substitute for medical care or training.</p>" +
      "<p>Everything you enter stays on this device.</p></div>" +
      '<div class="cardfoot"><button class="btn signal" id="ok">I understand</button></div></div>';
    document.body.appendChild(g);
    $("#ok").onclick = function () { mem.accepted = true; save(); g.remove(); };
  }

  /* ---------- offline indicator ---------- */
  function net() { var o = $("#off"); if (o) o.textContent = navigator.onLine ? "" : "OFFLINE · READY"; }
  window.addEventListener("online", net); window.addEventListener("offline", net);

  document.querySelectorAll("nav.tabs button").forEach(function (b) {
    b.onclick = function () { go({ tab: b.dataset.tab, chapter: null, card: null, q: "" }); };
  });
  if (!NATIVE && "serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
  net(); render(); gate();
})();
