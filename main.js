// Header: transparent at top, frosted glass after 50px of scroll
function initHeader() {
  const header = document.getElementById("siteHeader");
  if (!header) return;
  const update = () => header.classList.toggle("scrolled", window.scrollY > 50);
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

    document.startViewTransition(apply).ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 800, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }
      );
    });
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

// Hero: the title redrawn as dots that move away from the cursor and spring back
function initParticles() {
  const hero = document.querySelector(".hero");
  const title = hero && hero.querySelector(".display-xl");
  if (!title || window.matchMedia("(max-width: 734px)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const cfg = { step: 4, dot: 1.6, repelRadius: 90, repelStrength: 28, spring: 0.18, damping: 0.72 };
  const canvas = document.createElement("canvas");
  canvas.className = "hero-particles";
  canvas.setAttribute("aria-hidden", "true");
  title.insertAdjacentElement("afterend", canvas);
  hero.classList.add("has-particles");
  const ctx = canvas.getContext("2d");

  let particles = [], w = 0, h = 0, dpr = 1;
  let mx = -9999, my = -9999, raf = null, visible = true;
  let color = getComputedStyle(document.body).getPropertyValue("--on-dark").trim() || "#fff";

  async function build() {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) {}
    }
    const style = getComputedStyle(title);
    const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const text = title.textContent.trim();
    const m = document.createElement("canvas").getContext("2d");
    m.font = font;
    const met = m.measureText(text);
    const asc = met.actualBoundingBoxAscent || parseFloat(style.fontSize) * 0.8;
    const desc = met.actualBoundingBoxDescent || parseFloat(style.fontSize) * 0.2;
    const pad = 20;
    w = Math.min(Math.ceil(met.width) + pad * 2, hero.clientWidth - 32);
    h = Math.ceil(asc + desc) + pad * 2;
    dpr = window.devicePixelRatio || 1;

    // Draw text offscreen, then sample filled pixels on a grid
    const off = document.createElement("canvas");
    off.width = w; off.height = h;
    const o = off.getContext("2d");
    o.font = font;
    o.textBaseline = "alphabetic";
    o.fillStyle = "#000";
    const scale = Math.min(1, (w - pad * 2) / met.width);
    o.save();
    o.translate(pad, pad + asc * scale);
    o.scale(scale, scale);
    o.fillText(text, 0, 0);
    o.restore();
    const data = o.getImageData(0, 0, w, h).data;

    particles = [];
    for (let y = 0; y < h; y += cfg.step) {
      for (let x = 0; x < w; x += cfg.step) {
        if (data[(y * w + x) * 4 + 3] > 128) particles.push({ hx: x, hy: y, x, y, vx: 0, vy: 0 });
      }
    }
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    start();
  }

  function tick() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color;
    const R = cfg.repelRadius, R2 = R * R;
    for (const p of particles) {
      const dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
      if (d2 < R2 && d2 > 0.01) {
        const d = Math.sqrt(d2), f = (1 - d / R) * cfg.repelStrength;
        p.vx += (dx / d) * f * 0.1;
        p.vy += (dy / d) * f * 0.1;
      }
      p.vx += (p.hx - p.x) * cfg.spring;
      p.vy += (p.hy - p.y) * cfg.spring;
      p.vx *= cfg.damping; p.vy *= cfg.damping;
      p.x += p.vx; p.y += p.vy;
      ctx.fillRect(p.x, p.y, cfg.dot, cfg.dot);
    }
    raf = visible ? requestAnimationFrame(tick) : null;
  }
  function start() { if (!raf && visible) raf = requestAnimationFrame(tick); }

  canvas.addEventListener("mousemove", (e) => {
    const r = canvas.getBoundingClientRect();
    mx = (e.clientX - r.left) * (w / r.width);
    my = (e.clientY - r.top) * (h / r.height);
  });
  canvas.addEventListener("mouseleave", () => { mx = my = -9999; });

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) start();
  }).observe(hero);

  window.addEventListener("themechange", () => {
    color = getComputedStyle(document.body).getPropertyValue("--on-dark").trim() || "#fff";
  });
  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 200); });

  build();
}

// Work index: a floating browser window follows the cursor and scrolls the hovered site's full page once
function initWorkPreview() {
  const list = document.getElementById("workIndex");
  const preview = document.getElementById("workPreview");
  if (!list || !preview) return;

  const imgs = {};
  preview.querySelectorAll("img[data-key]").forEach((img) => (imgs[img.dataset.key] = img));

  // Load the tall screenshots only when the section gets close
  const load = () => Object.values(imgs).forEach((img) => { if (!img.getAttribute("src")) img.src = img.dataset.src; });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { load(); io.disconnect(); } }, { rootMargin: "800px" });
    io.observe(list);
  } else load();

  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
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
    let nx = e.clientX + gap;
    if (nx + w > innerWidth - 16) nx = e.clientX - w - gap; // flip to the left near the right edge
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
      const duration = reduce ? 0 : Math.max(3500, (distance / 520) * 1000);
      const timing = { duration, delay: 400, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" };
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

initHeader();
initMenu();
initWorkPreview();
initThemeToggle();
initCopyEmail();
initReveal();
initParticles();
