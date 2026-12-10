/* deckkit: navigation, step reveals, video, maths, presenter view, print.
   No dependencies (KaTeX auto-render is used if loaded). Works from file://. */
(() => {
  "use strict";

  const params = new URLSearchParams(location.search);
  const MODE = params.has("presenter") ? "presenter" : params.has("embed") ? "embed" : "main";
  const STILL = params.has("still");   // screenshots: videos replaced by their poster stills

  const deck = document.querySelector(".deck");
  const slides = [...deck.querySelectorAll(":scope > .slide")];
  let cur = 0, step = 0;           // step = number of revealed steps on the current slide
  let peer = null;                 // the other window (presenter <-> main)

  // ---------- maths ----------
  if (window.renderMathInElement) {
    renderMathInElement(deck, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false },
      ],
      ignoredClasses: ["notes", "nomath"],
      macros: window.DECK_MACROS || {},
      throwOnError: false,
    });
  }

  // ?still (./deck shot): swap each video for its poster, keeping classes so steps and stacks behave the same
  if (STILL) {
    for (const v of deck.querySelectorAll("video[poster]")) {
      const img = document.createElement("img");
      img.src = v.getAttribute("poster");
      img.className = v.className;
      img.style.cssText = v.style.cssText;
      Object.assign(img.dataset, v.dataset);
      v.replaceWith(img);
    }
  }

  // ---------- steps: elements with .fragment, grouped by data-step (default: DOM order) ----------
  const steps = slides.map((s) => {
    const frags = [...s.querySelectorAll(".fragment")];
    let auto = 0;
    const groups = new Map();
    for (const el of frags) {
      const given = el.dataset.step !== undefined && el.dataset.step.trim() !== "" && !isNaN(Number(el.dataset.step));
      const k = given ? Number(el.dataset.step) : ++auto;
      if (given) auto = Math.max(auto, k);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(el);
    }
    return [...groups.keys()].sort((a, b) => a - b).map((k) => groups.get(k));
  });

  // the last .swap in each .stack stays visible when printed
  for (const stack of deck.querySelectorAll(".stack")) {
    const sw = stack.querySelectorAll(":scope > .fragment.swap");
    if (sw.length) sw[sw.length - 1].classList.add("last-swap");
  }

  // footer: event and date from <div class="deck" data-event="…" data-date="…">, plus slide number
  const footText = [deck.dataset.event, deck.dataset.date].filter(Boolean).join(" · ");
  slides.forEach((s, i) => {
    if (footText) {
      const f = document.createElement("div");
      f.className = "foot";
      f.textContent = footText;
      s.appendChild(f);
    }
    const n = document.createElement("div");
    n.className = "num";
    n.textContent = i + 1;
    s.appendChild(n);
  });

  // videos: a still for print/PDF (from poster=), muted in previews
  for (const v of deck.querySelectorAll("video")) {
    v.playsInline = true;
    v.preload = "auto";
    if (v.poster) {
      const img = document.createElement("img");
      img.src = v.poster;
      img.className = "print-poster";
      img.style.cssText = "max-width:100%;max-height:100%;object-fit:contain";
      v.after(img);
    }
    if (MODE !== "main") v.muted = true;
    if (MODE === "presenter") { v.preload = "none"; v.removeAttribute("src"); v.querySelectorAll("source").forEach((x) => x.remove()); }
  }

  // ---------- render state ----------
  function show(i, f, { broadcast = true } = {}) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    f = Math.max(0, Math.min(steps[i].length, f));
    const changedSlide = i !== cur;
    if (changedSlide && slides[cur]) leave(slides[cur]);
    slides.forEach((s, k) => s.classList.toggle("current", k === i));
    steps[i].forEach((group, k) => {
      for (const el of group) {
        el.classList.toggle("visible", k < f);
        el.classList.toggle("past", k < f - 1);
        el.classList.toggle("now", k === f - 1);
      }
    });
    const enteredVideos = changedSlide || !slides[i].dataset.entered;
    cur = i; step = f;
    if (enteredVideos) enter(slides[i]);
    if (MODE !== "embed") playFragmentVideos(i, f);   // previews stay still
    const h = `#/${i + 1}` + (f ? `/${f}` : "");
    if (location.hash !== h) history.replaceState(null, "", h);
    if (broadcast && peer && !peer.closed) peer.postMessage({ deck: true, i, f }, "*");
    if (MODE === "presenter") updatePresenter();
  }

  function enter(s) {
    s.dataset.entered = "1";
    for (const v of s.querySelectorAll("video")) {
      if (v.closest(".fragment")) continue;              // fragment videos start when revealed
      v.currentTime = 0;
      if (v.hasAttribute("data-autoplay")) v.play().catch(() => {});
    }
  }
  function leave(s) {
    delete s.dataset.entered;
    for (const v of s.querySelectorAll("video")) { v.pause(); delete v.dataset.played; }   // replay on return
  }
  function playFragmentVideos(i, f) {
    steps[i].forEach((group, k) => {
      for (const el of group) {
        const vids = el.matches("video") ? [el] : [...el.querySelectorAll("video")];
        for (const v of vids) {
          if (k === f - 1 && v.paused && !v.dataset.played) { v.currentTime = 0; v.play().catch(() => {}); v.dataset.played = "1"; }
          if (k >= f) { v.pause(); delete v.dataset.played; }
        }
      }
    });
  }

  const next = () => { const n = nextState(cur, step); if (n) show(n[0], n[1]); };   // no-op at the very end
  const prev = () => (step > 0 ? show(cur, step - 1) : show(cur - 1, steps[cur - 1] ? steps[cur - 1].length : 0));
  const nextState = (i, f) => (f < steps[i].length ? [i, f + 1] : i + 1 < slides.length ? [i + 1, 0] : null);

  function fromHash() {
    const m = location.hash.match(/^#\/(\d+)(?:\/(\d+))?/);
    return m ? [Number(m[1]) - 1, Number(m[2] || 0)] : [0, 0];
  }

  // ---------- scale the 1920×1080 stage to the window ----------
  function fit() {
    if (document.body.classList.contains("overview")) return;
    const W = 1920, H = 1080;
    const s = Math.min(innerWidth / W, innerHeight / H);
    deck.style.transform = `translate(${-W * s / 2}px, ${-H * s / 2}px) scale(${s})`;
  }


  // ---------- key cheatsheet: press ? in a deck; also fills any [data-keys] element ----------
  const KEYS = [
    ["Move", [
      [["→", "Space", "PgDn"], "next step"],
      [["←", "PgUp"], "back one step"],
      [["click right", "click left"], "next / back"],
      [["Home", "End"], "first / last slide"],
      [["12", "Enter"], "go to slide 12"],
      [["O"], "overview (click a slide to jump)"],
    ]],
    ["Present", [
      [["S"], "presenter view (notes, timer)"],
      [["F"], "fullscreen"],
      [["B"], "black screen (toggle)"],
      [["R"], "reset the timer (presenter)"],
      [["?"], "show / hide these keys"],
    ]],
    ["Video", [
      [["K"], "play / pause (or V)"],
      [["J", "L"], "back / forward 2 s"],
      [["Shift", "J"], "restart the video"],
    ]],
  ];
  const KEY_NOTE = "B and the video keys act on the projected screen, even when pressed in the presenter view.";
  function keysHTML() {
    const kbd = (ks) => ks.map((k) => `<kbd>${k}</kbd>`).join(ks[0] === "Shift" ? "+" : " ");
    return `<div class="keys-grid">${KEYS.map(([g, rows]) =>
      `<section><h4>${g}</h4><dl>${rows.map(([ks, what]) => `<dt>${kbd(ks)}</dt><dd>${what}</dd>`).join("")}</dl></section>`
    ).join("")}</div><p class="keys-note">${KEY_NOTE}</p>`;
  }
  for (const el of document.querySelectorAll("[data-keys]")) el.innerHTML = keysHTML();
  let help = null;
  function toggleHelp() {
    if (help) { help.remove(); help = null; return; }
    help = document.createElement("div");
    help.className = "keys-overlay";
    help.innerHTML = `<div class="keys-card">${keysHTML()}<p class="keys-close">? or Esc to close</p></div>`;
    help.addEventListener("click", toggleHelp);
    document.body.appendChild(help);
  }

  // ---------- keyboard / mouse ----------
  let typed = "", typedAt = 0;
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;   // Caps Lock / Shift don't matter
    if (k === "?") return toggleHelp();
    if (help) { if (k === "Escape") toggleHelp(); return; }          // nothing acts behind the help sheet
    if (document.body.classList.contains("overview")) { if (k === "o" || k === "Escape") toggleOverview(); return; }
    if (k === " " && e.target.closest && e.target.closest("video[controls]")) return;   // native play/pause
    if (/^[0-9]$/.test(k)) { typed = (Date.now() - typedAt < 3000 ? typed : "") + k; typedAt = Date.now(); return; }
    if (k === "Enter" && typed && Date.now() - typedAt < 3000) { show(Number(typed) - 1, 0); typed = ""; return; }
    typed = "";
    if (["ArrowRight", "ArrowDown", " ", "PageDown", "n"].includes(k)) { e.preventDefault(); next(); }
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "p"].includes(k)) { e.preventDefault(); prev(); }
    else if (k === "Home") show(0, 0);
    else if (k === "End") show(slides.length - 1, steps[slides.length - 1].length);
    else if (k === "o" || k === "Escape") toggleOverview();
    else if (k === "s" && MODE === "main") openPresenter();
    else if (k === "f" && MODE === "main") (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
    else if (k === "b" || k === ".") remote({ cmd: "black" });
    else if (k === "v" || k === "k") remote({ cmd: "video", op: "toggle" });
    else if (k === "j" && e.shiftKey) remote({ cmd: "video", op: "restart" });
    else if (k === "j") remote({ cmd: "video", op: "seek", dt: -2 });
    else if (k === "l") remote({ cmd: "video", op: "seek", dt: 2 });
    else if (k === "r" && MODE === "presenter") resetTimer();
  }
  // black screen and video controls act on the projected window, wherever the key was pressed
  function remote(c) {
    if (MODE === "presenter") { if (peer && !peer.closed) peer.postMessage({ deckCmd: c }, "*"); }
    else runCmd(c);
  }
  function runCmd(c) {
    if (c.cmd === "black") return toggleBlack();
    // the visible video on this slide (the last revealed one, if several)
    const vids = [...slides[cur].querySelectorAll("video")].filter((v) => !v.closest(".fragment") || v.closest(".fragment").classList.contains("visible"));
    const v = vids[vids.length - 1];
    if (!v) return;
    if (c.op === "toggle") v.paused ? v.play().catch(() => {}) : v.pause();
    else if (c.op === "seek") v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + c.dt));
    else if (c.op === "restart") { v.currentTime = 0; v.play().catch(() => {}); }
  }

  let blackout = null;
  function toggleBlack() {
    if (blackout) { blackout.remove(); blackout = null; return; }
    blackout = document.createElement("div");
    blackout.style.cssText = "position:fixed;inset:0;background:#000;z-index:99";
    document.body.appendChild(blackout);
  }

  function toggleOverview() {
    const on = document.body.classList.toggle("overview");
    if (on) { deck.style.transform = ""; slides[cur].scrollIntoView({ block: "center" }); }
    else fit();
  }
  slides.forEach((s, i) => s.addEventListener("click", (e) => {
    if (document.body.classList.contains("overview")) { e.stopPropagation(); toggleOverview(); show(i, 0); }
  }));

  // ---------- presenter view (press S in the main window) ----------
  function openPresenter() {
    const url = location.href.split("#")[0].split("?")[0] + "?presenter" + location.hash;
    peer = window.open(url, "deck-presenter", "width=1600,height=900");
  }

  let timerStart = null, pEl = {};
  function resetTimer() { timerStart = Date.now(); }
  function buildPresenter() {
    document.body.classList.add("presenter");
    deck.style.display = "none";
    const base = location.href.split("#")[0].split("?")[0] + "?embed";
    const ui = document.createElement("div");
    ui.className = "pv";
    ui.innerHTML = `
      <style>
        body.presenter { background:#14171e; color:#e8ebf0; font-family:"Source Sans 3",sans-serif; overflow:hidden; }
        .pv { position:fixed; inset:0; display:grid; grid-template-columns: 62fr 38fr; grid-template-rows: 64px 1fr;
              gap:16px; padding:16px; }
        .pv-bar { grid-column: 1 / 3; display:flex; white-space:nowrap; overflow:hidden; gap:40px; align-items:center; font-size:30px; font-variant-numeric:tabular-nums; }
        .pv-bar .t { font-size:40px; font-weight:700; color:#29ABCA; cursor:pointer; }
        .pv-bar .hint { margin-left:auto; font-size:18px; color:#7f8896; }
        .pv-frame { position:relative; width:100%; aspect-ratio:16/9; background:#fff; border-radius:4px; overflow:hidden; }
        .pv-frame iframe { position:absolute; inset:0; width:100%; height:100%; border:0; pointer-events:none; }
        .pv-right { display:flex; flex-direction:column; gap:16px; min-height:0; }
        .pv-label { font-size:18px; color:#7f8896; text-transform:uppercase; letter-spacing:.1em; margin-bottom:4px; }
        .pv-notes { flex:1; overflow:auto; font-size:28px; line-height:1.4; background:#1d212b; border-radius:4px; padding:18px 24px; }
        .pv-notes:empty::before { content:"(no notes)"; color:#5c6370; }
        .pv-end { opacity:.4; }
      </style>
      <div class="pv-bar"><span class="t" title="click or R to reset">0:00</span><span class="clock"></span>
        <span class="count"></span><span class="hint">? all keys · R reset timer · B black · K/J/L video</span></div>
      <div><div class="pv-label">Now</div><div class="pv-frame"><iframe class="now" src="${base}"></iframe></div></div>
      <div class="pv-right"><div><div class="pv-label">Next</div><div class="pv-frame"><iframe class="next" src="${base}"></iframe></div></div>
        <div class="pv-label">Notes</div><div class="pv-notes"></div></div>`;
    document.body.appendChild(ui);
    pEl = { now: ui.querySelector(".now"), next: ui.querySelector(".next"), notes: ui.querySelector(".pv-notes"),
            t: ui.querySelector(".t"), clock: ui.querySelector(".clock"), count: ui.querySelector(".count") };
    pEl.t.onclick = resetTimer;
    setInterval(() => {
      const d = new Date();
      pEl.clock.textContent = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      if (timerStart) {
        const s = Math.floor((Date.now() - timerStart) / 1000);
        pEl.t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      }
    }, 500);
  }
  function updatePresenter() {
    if (!pEl.now) return;
    const base = pEl.now.src.split("#")[0];
    pEl.now.src = `${base}#/${cur + 1}/${step}`;
    const n = nextState(cur, step);
    pEl.next.src = n ? `${base}#/${n[0] + 1}/${n[1]}` : `${base}#/${cur + 1}/${step}`;
    pEl.next.parentElement.classList.toggle("pv-end", !n);
    const notes = slides[cur].querySelector("aside.notes");
    pEl.notes.innerHTML = notes ? notes.innerHTML : "";
    pEl.count.textContent = `${cur + 1} / ${slides.length}` + (steps[cur].length ? `  ·  step ${step}/${steps[cur].length}` : "");
    if (!timerStart && (cur > 0 || step > 0)) resetTimer();
  }

  window.addEventListener("message", (e) => {
    const d = e.data;
    if (!d || !(d.deck || d.deckCmd || d.deckHello)) return;
    if (d.deckHello) {
      if (MODE === "main" && peer !== e.source) { peer = e.source; peer.postMessage({ deck: true, i: cur, f: step }, "*"); }
      return;
    }
    if (!peer && e.source) peer = e.source;
    if (d.deck && d.i === cur && d.f === step) return;
    if (d.deckCmd) return runCmd(d.deckCmd);
    show(d.i, d.f, { broadcast: false });
  });

  // ---------- boot ----------
  if (MODE === "embed") {
    document.body.classList.add("embed", "no-anim");
    for (const v of deck.querySelectorAll("video")) v.removeAttribute("data-autoplay");
  } else {
    document.addEventListener("keydown", onKey);
    deck.addEventListener("click", (e) => {
      typed = "";
      if (document.body.classList.contains("overview") || e.target.closest("a, video[controls]")) return;
      e.clientX > innerWidth / 3 ? next() : prev();
    });
  }
  if (MODE === "presenter") {
    buildPresenter();
    peer = window.opener;
    const hello = () => { if (peer && !peer.closed) peer.postMessage({ deckHello: true }, "*"); };
    hello(); setInterval(hello, 1000);
  }
  addEventListener("hashchange", () => { const [i, f] = fromHash(); show(i, f); });   // URL edits, preview iframes
  addEventListener("resize", fit);
  fit();
  const [i0, f0] = fromHash();
  cur = -1;
  show(i0, f0, { broadcast: false });   // the presenter takes the main window's position from its hello reply
  if (MODE !== "presenter") window.deckReady = true;   // for the PDF exporter
})();
