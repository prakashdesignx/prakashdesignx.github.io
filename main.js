// Header: transparent at top, frosted glass after 50px of scroll
function initHeader() {
  const header = document.getElementById("siteHeader");
  if (!header) return;
  const update = () => {
    header.classList.toggle("scrolled", window.scrollY > 50);
    // Past most of the hero, the name in the header becomes a "Let's talk" shortcut
    header.classList.toggle("past-hero", window.scrollY > window.innerHeight * 0.6);
  };
  window.addEventListener("scroll", update, { passive: true });
  update();
}

// Menu: click toggles the glass dropdown; click outside or on an item closes it
function initMenu() {
  const btn = document.getElementById("menuBtn");
  const dropdown = document.getElementById("headerDropdown");
  const header = document.getElementById("siteHeader");
  if (!btn || !dropdown || !header) return;

  const close = () => {
    dropdown.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
  };

  btn.addEventListener("click", () => {
    const isOpen = dropdown.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(isOpen));
  });
  dropdown.addEventListener("click", (e) => {
    if (e.target.closest(".header-dropdown-item")) close();
  });
  document.addEventListener("click", (e) => {
    if (!header.contains(e.target)) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
}

// Theme: circular reveal from the toggle using the View Transitions API
function initThemeToggle() {
  const toggle = document.getElementById("themeToggle");
  if (!toggle) return;

  try {
    if (localStorage.getItem("theme") === "light") document.body.classList.add("light-mode");
  } catch (e) {}

  const apply = () => {
    document.body.classList.toggle("light-mode");
    try {
      localStorage.setItem("theme", document.body.classList.contains("light-mode") ? "light" : "dark");
    } catch (e) {}
    window.dispatchEvent(new Event("themechange"));
  };

  toggle.addEventListener("click", () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) {
      apply();
      return;
    }
    const { left, top, width, height } = toggle.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    const vt = document.startViewTransition(apply);
    vt.finished.catch(() => {});
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 800, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }
      );
    }).catch(() => {});
  });
}

// Copy email
function initCopyEmail() {
  const btn = document.getElementById("copyEmail");
  const hint = document.getElementById("copyHint");
  if (!btn || !hint) return;
  let timer;
  btn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.email);
    } catch (e) {
      return;
    }
    hint.textContent = "Copied";
    hint.classList.add("copied");
    clearTimeout(timer);
    timer = setTimeout(() => {
      hint.textContent = "Click to copy";
      hint.classList.remove("copied");
    }, 1800);
  });
}

// Fade-up on scroll
function initReveal() {
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    }),
    { threshold: 0.15 }
  );
  items.forEach((el) => io.observe(el));
}

// Hero: the word drawn as dots that react to the cursor; a scan line re-forms it into the next word
function initParticles() {
  const hero = document.querySelector(".hero");
  const title = hero && hero.querySelector(".display-xl");
  if (!title) return () => {};
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const phrases = (title.dataset.phrases || title.textContent).split("|").map((p) => p.trim()).filter(Boolean);

  // Phones: no dot canvas (lighter on battery) — the plain word wipes to the next one with the same left-to-right motion
  if (window.matchMedia("(max-width: 734px)").matches) {
    if (phrases.length < 2) return () => {};
    let i = 0;
    const ease = "cubic-bezier(0.65, 0, 0.35, 1)";
    const wipe = setInterval(() => {
      if (document.hidden) return;
      title.animate([{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 0 100%)" }], { duration: 380, easing: ease, fill: "forwards" })
        .finished.then(() => {
          i = (i + 1) % phrases.length;
          title.textContent = phrases[i];
          return title.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 520, easing: ease, fill: "forwards" }).finished;
        })
        .catch(() => {});
    }, 3600);
    return () => {
      clearInterval(wipe);
      title.getAnimations().forEach((a) => a.cancel());
      title.textContent = phrases[0];
    };
  }

  const cfg = { step: 4, dot: 1.6, repelRadius: 90, repelStrength: 28, spring: 0.18, damping: 0.72, hold: 3600 };
  const canvas = document.createElement("canvas");
  canvas.className = "hero-particles";
  canvas.setAttribute("aria-hidden", "true");
  title.insertAdjacentElement("afterend", canvas);
  hero.classList.add("has-particles");
  const ctx = canvas.getContext("2d");
  const ac = new AbortController(), sig = { signal: ac.signal };

  let particles = [], targets = [], current = 0, w = 0, h = 0, timer = null;
  let mx = -9999, my = -9999, raf = null, visible = true;
  let color = getComputedStyle(document.body).getPropertyValue("--on-dark").trim() || "#fff";
  // Dark dots on a light page read thinner than light dots on dark, so light mode gets bigger, solid dots
  let isLight = document.body.classList.contains("light-mode");

  // Sample one phrase into dot positions, centred in a w × h box
  function sample(text, font, tracking, asc) {
    const off = document.createElement("canvas");
    off.width = w; off.height = h;
    const o = off.getContext("2d");
    o.font = font; o.textBaseline = "alphabetic"; o.fillStyle = "#fff";
    let tw = 0;
    for (const ch of text) tw += o.measureText(ch).width + tracking;
    tw -= tracking;
    let x = (w - tw) / 2;
    for (const ch of text) { o.fillText(ch, x, asc); x += o.measureText(ch).width + tracking; }
    const data = o.getImageData(0, 0, w, h).data, pts = [];
    for (let y = 0; y < h; y += cfg.step) {
      for (let px = 0; px < w; px += cfg.step) {
        if (data[(y * w + px) * 4 + 3] > 128) pts.push([px, y]);
      }
    }
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return pts;
  }

  async function build() {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) {}
    }
    const style = getComputedStyle(title);
    const m = document.createElement("canvas").getContext("2d");
    const baseSize = parseFloat(style.fontSize);
    const baseTrack = parseFloat(style.letterSpacing) || 0;
    // Fit the longest phrase to the screen by lowering the font size (keeps the dot grid crisp)
    m.font = `${style.fontWeight} ${baseSize}px ${style.fontFamily}`;
    const widest = Math.max(...phrases.map((p) => m.measureText(p).width + baseTrack * (p.length - 1)));
    const k = Math.min(1, (hero.clientWidth - 180) / widest);
    const size = baseSize * k, tracking = baseTrack * k;
    const font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
    m.font = font;
    const met = m.measureText("Hgjpy");
    const asc = met.actualBoundingBoxAscent || size * 0.8;
    const desc = met.actualBoundingBoxDescent || size * 0.2;
    w = Math.ceil(widest * k) + 8;
    h = Math.ceil(asc + desc) + 4;

    targets = phrases.map((p) => sample(p, font, tracking, asc));
    const n = Math.max(...targets.map((t) => t.length));
    const prev = particles;
    particles = [];
    for (let i = 0; i < n; i++) {
      const tc = targets[current], [hx, hy] = tc[Math.floor((i * tc.length) / n)];
      const old = prev[i];
      particles.push({ hx, hy, x: old ? old.x : hx, y: old ? old.y : hy, vx: 0, vy: 0 });
    }
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    start();
    schedule();
  }

  // Every few seconds a thin light line scans across the word; dots it passes re-form into the next word
  const SCAN = 1150;
  let scanStart = 0;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  function next() {
    if (phrases.length < 2 || scanStart) return;
    current = (current + 1) % phrases.length;
    const t = targets[current], n = particles.length;
    particles.forEach((p, i) => {
      const [nx, ny] = t[Math.floor((i * t.length) / n)];
      p.nx = nx; p.ny = ny; p.done = false; p.hidden = false;
    });
    scanStart = performance.now();
  }
  function schedule() {
    clearInterval(timer);
    if (phrases.length > 1) timer = setInterval(() => { if (visible && !document.hidden) next(); }, cfg.hold);
  }

  function tick() {
    const now = performance.now();
    ctx.clearRect(0, 0, w, h);
    // Scan line position (or none)
    let scanX = -1e9;
    if (scanStart) {
      const k = Math.min(1, (now - scanStart) / SCAN);
      scanX = -30 + ease(k) * (w + 60);
      if (k >= 1) scanStart = 0;
    }
    const R = cfg.repelRadius, R2 = R * R, base = (isLight ? cfg.dot * 1.75 : cfg.dot) / 2;
    const glow = [];
    ctx.beginPath();
    for (const p of particles) {
      // Behind the line, dots are re-printed in place as the next word (crisp, no smearing)
      if (!p.done && p.nx !== undefined && p.nx <= scanX) { p.hx = p.x = p.nx; p.hy = p.y = p.ny; p.vx = p.vy = 0; p.done = true; }
      // Ahead of the line, the old word's dots fade as the line approaches
      if (scanStart && !p.done && p.nx !== undefined) { const ahead = p.x - scanX; if (ahead < 0) { p.hidden = true; } }
      let tx = p.hx, ty = p.hy;
      const ddx = p.x - mx, ddy = p.y - my, d2 = ddx * ddx + ddy * ddy;
      if (d2 < R2 && d2 > 0.0001) {
        const d = Math.sqrt(d2), f = (R - d) / R, push = f * f * cfg.repelStrength;
        tx += (ddx / d) * push;
        ty += (ddy / d) * push;
      }
      const sp = cfg.spring, dm = cfg.damping;
      p.vx = (p.vx + (tx - p.x) * sp) * dm;
      p.vy = (p.vy + (ty - p.y) * sp) * dm;
      p.x += p.vx; p.y += p.vy;
      if (p.hidden && !p.done) continue;
      if (p.done) p.hidden = false;
      // Dots right at the scan line glow a little (drawn separately); the rest go into one batched path
      const near = scanStart ? Math.max(0, 1 - Math.abs(p.x - scanX) / 26) : 0;
      if (near > 0) { glow.push(p.x + base, p.y + base, base * (1 + near * 0.9)); continue; }
      ctx.moveTo(p.x + base * 2, p.y + base);
      ctx.arc(p.x + base, p.y + base, base, 0, Math.PI * 2);
    }
    ctx.fillStyle = color;
    ctx.globalAlpha = isLight ? 1 : 0.85;
    ctx.fill();
    if (glow.length) {
      ctx.globalAlpha = 1;
      ctx.beginPath();
      for (let i = 0; i < glow.length; i += 3) { ctx.moveTo(glow[i] + glow[i + 2], glow[i + 1]); ctx.arc(glow[i], glow[i + 1], glow[i + 2], 0, Math.PI * 2); }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // The scan line itself: a hairline with a soft halo
    if (scanX > -20 && scanX < w + 20) {
      const g = ctx.createLinearGradient(scanX - 24, 0, scanX + 24, 0);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, color === "#0a0a0a" ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.10)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(scanX - 24, 0, 48, h);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(scanX, 0, 1, h);
      ctx.globalAlpha = 1;
    }
    raf = visible ? requestAnimationFrame(tick) : null;
  }
  function start() { if (!raf && visible) raf = requestAnimationFrame(tick); }

  hero.addEventListener("mousemove", (e) => {
    const b = canvas.getBoundingClientRect();
    mx = (e.clientX - b.left) * (b.width ? w / b.width : 1);
    my = (e.clientY - b.top) * (b.height ? h / b.height : 1);
  }, { passive: true, signal: ac.signal });
  hero.addEventListener("mouseleave", () => { mx = my = -9999; }, sig);

  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) start();
  });
  io.observe(hero);

  window.addEventListener("themechange", () => {
    color = getComputedStyle(document.body).getPropertyValue("--on-dark").trim() || "#fff";
    isLight = document.body.classList.contains("light-mode");
  }, sig);
  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 180); }, sig);

  build();
  return () => {
    ac.abort(); io.disconnect(); clearTimeout(rt); clearInterval(timer);
    if (raf) cancelAnimationFrame(raf);
    visible = false; raf = 1;
    canvas.remove(); hero.classList.remove("has-particles");
  };
}

// Work index: a floating browser window follows the cursor and scrolls the hovered site's full page once
function initWorkPreview() {
  const list = document.getElementById("workIndex");
  const preview = document.getElementById("workPreview");
  if (!list || !preview) return;

  const imgs = {};
  preview.querySelectorAll("img[data-key]").forEach((img) => (imgs[img.dataset.key] = img));

  // Hover previews only exist on mouse devices; phones use the small inline thumbnails instead.
  // If the page opened in a phone view (e.g. browser dev tools), set up once a mouse becomes available.
  const hoverMQ = window.matchMedia("(hover: hover) and (pointer: fine)");
  if (!hoverMQ.matches) {
    hoverMQ.addEventListener("change", (e) => { if (e.matches) initWorkPreview(); }, { once: true });
    return;
  }

  // Load the tall screenshots only when the section gets close
  const load = () => Object.values(imgs).forEach((img) => { if (!img.getAttribute("src")) img.src = img.dataset.src; });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { load(); io.disconnect(); } }, { rootMargin: "800px" });
    io.observe(list);
  } else load();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const view = preview.querySelector(".wp-view");
  const urlLabel = document.getElementById("wpUrl");
  const bar = document.getElementById("wpProgress");
  const rows = list.querySelectorAll(".work-row");

  let tx = 0, ty = 0, x = 0, y = 0, scale = 0.85, targetScale = 0.85, raf = null, visible = false;
  let current = null, scrollAnim = null, barAnim = null;

  function frame() {
    const px = x;
    x += (tx - x) * 0.16;
    y += (ty - y) * 0.16;
    scale += (targetScale - scale) * 0.18;
    const tilt = Math.max(-8, Math.min(8, (x - px) * 0.35));
    preview.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${tilt}deg) scale(${scale})`;
    if (visible || Math.abs(scale - targetScale) > 0.002) raf = requestAnimationFrame(frame);
    else raf = null;
  }
  const loop = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function aim(e) {
    const w = preview.offsetWidth, h = preview.offsetHeight, gap = 56;
    const listBox = list.getBoundingClientRect();
    // Slide with the cursor between a left resting spot and the list's right edge.
    // The full range maps onto the hovered project's name — first letter to last letter.
    const name = list.querySelector(".work-row.on .row-name");
    const nb = name ? name.getBoundingClientRect() : listBox;
    // (90% of the width, so the last letter itself reaches the end even with the hover shift)
    const t = Math.max(0, Math.min(1, (e.clientX - nb.left) / Math.max(1, nb.width * 0.9)));
    // Range stays near the content column: no longer runs to the screen edge
    const leftX = listBox.right - w - 220;
    const rightX = Math.min(listBox.right - w + 24, innerWidth - w - 24);
    let nx = leftX + (Math.max(leftX, rightX) - leftX) * t;
    let ny = e.clientY - h / 2;
    ny = Math.max(56, Math.min(innerHeight - h - 16, ny));
    tx = nx; ty = ny;
  }

  function play(key) {
    const img = imgs[key];
    if (!img) return;
    Object.values(imgs).forEach((i) => i.classList.toggle("on", i === img));
    if (scrollAnim) scrollAnim.cancel();
    if (barAnim) barAnim.cancel();
    const run = () => {
      if (current !== key) return;
      const distance = Math.max(0, img.offsetHeight - view.clientHeight);
      const duration = reduce ? 0 : Math.max(6000, (distance / 230) * 1000); // slow enough to read
      const timing = { duration, delay: 1000, easing: "cubic-bezier(0.25, 0.1, 0.25, 1)", fill: "forwards" };
      scrollAnim = img.animate([{ transform: "translateY(0)" }, { transform: `translateY(-${distance}px)` }], timing);
      barAnim = bar.animate([{ width: "0%" }, { width: "100%" }], timing);
    };
    if (img.complete && img.naturalHeight) run();
    else img.addEventListener("load", run, { once: true });
  }

  rows.forEach((row) => {
    row.addEventListener("mouseenter", (e) => {
      const key = row.dataset.key;
      rows.forEach((r) => r.classList.toggle("on", r === row));
      list.classList.add("is-active");
      urlLabel.textContent = row.dataset.url;
      if (!visible) { aim(e); x = tx; y = ty; }
      visible = true;
      targetScale = 1;
      preview.classList.add("show");
      if (current !== key) { current = key; play(key); }
      loop();
    });
  });

  list.addEventListener("mousemove", (e) => { aim(e); loop(); });
  list.addEventListener("mouseleave", () => {
    visible = false;
    targetScale = 0.85;
    current = null;
    list.classList.remove("is-active");
    rows.forEach((r) => r.classList.remove("on"));
    preview.classList.remove("show");
    loop();
  });
}

// Hero background: a dot grid that drifts in a slow wave and parts around the cursor
function initDotField() {
  const hero = document.querySelector(".hero");
  if (!hero) return () => {};
  const ac = new AbortController(), sig = { signal: ac.signal };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const cfg = { gap: 26, size: 2.3, radius: 150, push: 59, wave: 3, speed: 1.1, glow: 0.55, grow: 1.8 };
  const canvas = document.createElement("canvas");
  canvas.className = "hero-field";
  canvas.setAttribute("aria-hidden", "true");
  hero.prepend(canvas);
  hero.classList.add("has-field");
  const ctx = canvas.getContext("2d");

  let w = 0, h = 0, cols = 0, rows = 0, mx = -9999, my = -9999, raf = null, visible = true;
  let color = getComputedStyle(document.body).getPropertyValue("--on-dark").trim() || "#fff";

  function size() {
    const dpr = window.devicePixelRatio || 1;
    w = hero.clientWidth; h = hero.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(w / cfg.gap) + 1;
    rows = Math.ceil(h / cfg.gap) + 1;
  }

  function draw(time) {
    const t = reduce ? 0 : time * 0.001 * cfg.speed;
    const R2 = cfg.radius * cfg.radius;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color;
    const buckets = [[], [], [], [], [], [], [], []];
    for (let r = 0; r < rows; r++) {
      const y = r * cfg.gap;
      for (let c = 0; c < cols; c++) {
        const x = c * cfg.gap;
        let px = x + Math.sin(x * 0.01 + y * 0.005 - t * 0.6) * cfg.wave;
        let py = y + Math.cos(y * 0.009 + x * 0.004 - t * 0.5) * cfg.wave;
        let a = 0.35 + Math.sin(x * 0.006 + y * 0.004 - t * 0.4) * 0.12;
        let s = cfg.size;
        const dx = x - mx, dy = y - my, d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          const d = Math.sqrt(d2) || 0.001, k = Math.pow(1 - d / cfg.radius, 3);
          px += (dx / d) * k * cfg.push;
          py += (dy / d) * k * cfg.push;
          a += k * cfg.glow;
          s += k * cfg.grow;
        }
        // Group dots by brightness (8 levels) so each level is drawn in one go
        const lvl = Math.min(7, Math.round((Math.min(1, Math.max(0.15, a)) - 0.15) / 0.85 * 7));
        buckets[lvl].push(px, py, s / 2);
      }
    }
    for (let l = 0; l < 8; l++) {
      const b = buckets[l];
      if (!b.length) continue;
      ctx.globalAlpha = 0.15 + (l / 7) * 0.85;
      ctx.beginPath();
      for (let i = 0; i < b.length; i += 3) { ctx.moveTo(b[i] + b[i + 2], b[i + 1]); ctx.arc(b[i], b[i + 1], b[i + 2], 0, Math.PI * 2); }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = visible && !reduce ? requestAnimationFrame(draw) : null;
  }
  const start = () => { if (!raf) raf = requestAnimationFrame(draw); };

    hero.addEventListener("mousemove", (e) => {
    // Over the title, only the title's own dots react; the background stays put
    if (e.target.closest(".hero-particles, .hero-sub")) return;
    const b = hero.getBoundingClientRect();
    mx = e.clientX - b.left; my = e.clientY - b.top;
    if (reduce) start();
  }, { passive: true, signal: ac.signal });
  hero.addEventListener("mouseleave", () => { mx = my = -9999; if (reduce) start(); }, sig);

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
  io.observe(hero);
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; if (visible) start(); }, sig);
  window.addEventListener("themechange", () => {
    color = getComputedStyle(document.body).getPropertyValue("--on-dark").trim() || "#fff";
    if (reduce) start();
  }, sig);
  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { size(); start(); }, 150); }, sig);

  size();
  start();
  // Undo everything (used when the screen crosses the phone breakpoint)
  return () => {
    ac.abort(); io.disconnect(); clearTimeout(rt);
    if (raf) cancelAnimationFrame(raf);
    raf = 1; // block restarts from pending callbacks
    canvas.remove(); hero.classList.remove("has-field");
  };
}

// Header name: glide all the way down to the contact section and footer
function initLogoLink() {
  const logo = document.querySelector(".header-logo");
  if (!logo) return;
  logo.addEventListener("click", (e) => {
    e.preventDefault();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  });
}

// Footer: back to the top
function initToTop() {
  const btn = document.getElementById("toTop");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  });
}

// Hero animations differ for phones and larger screens; switch live when the window crosses the breakpoint
function initHero() {
  const mq = window.matchMedia("(max-width: 734px)");
  let stops = [];
  const run = () => {
    stops.forEach((stop) => stop());
    stops = mq.matches ? [initParticles()] : [initDotField(), initParticles()];
  };
  run();
  mq.addEventListener("change", run);
}

initHeader();
initMenu();
initLogoLink();
initToTop();
initWorkPreview();
initThemeToggle();
initCopyEmail();
initReveal();
initHero();
