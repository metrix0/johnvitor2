(() => {
  const lang = document.documentElement.lang;
  const en = lang === "en";
  const toast = document.querySelector(".toast");
  const production = ["johnvitor.com", "www.johnvitor.com"].includes(
    location.hostname,
  );
  function track(action, extra = {}) {
    if (production)
      window.gtag?.("event", "cv_" + action, { language: lang, ...extra });
  }
  if (production) {
    const script = (src) => {
      const el = document.createElement("script");
      el.src = src;
      el.async = true;
      document.head.append(el);
    };
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("config", "G-ZWRFH0FBPM");
    script("https://www.googletagmanager.com/gtag/js?id=G-ZWRFH0FBPM");
    window.clarity =
      window.clarity ||
      function () {
        (window.clarity.q = window.clarity.q || []).push(arguments);
      };
    script("https://www.clarity.ms/tag/nb29arvic4");
  }
  document
    .querySelectorAll("[data-track]")
    .forEach((link) =>
      link.addEventListener("click", () => track(link.dataset.track)),
    );
  document.querySelectorAll(".locales a").forEach((a) => {
    a.addEventListener("click", () => {
      a.hash = location.hash;
      a.search = location.search;
    });
  });
  const toggle = document.querySelector(".toggle");
  const menu = document.querySelector("#menu");
  function setMenu(open) {
    toggle.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("open", open);
    if (open) menu.querySelector("a").focus({ preventScroll: true });
  }
  toggle.hidden = false;
  toggle.addEventListener("click", () =>
    setMenu(!menu.classList.contains("open")),
  );
  document.addEventListener("click", (e) => {
    if (!toggle.contains(e.target)) setMenu(false);
  });
  document.addEventListener("focusin", (e) => {
    if (!menu.contains(e.target) && e.target !== toggle) setMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.classList.contains("open")) {
      setMenu(false);
      toggle.focus();
    }
  });
  let timer;
  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.hidden = false;
    button.addEventListener("click", async () => {
      clearTimeout(timer);
      toast.textContent = "";
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        track("copy_email");
        toast.textContent =
          (en ? "Email copied · " : "E-mail copiado · ") + button.dataset.copy;
        button.classList.add("copied");
        timer = setTimeout(() => {
          toast.textContent = "";
        }, 3000);
        setTimeout(() => button.classList.remove("copied"), 1700);
      } catch {
        const address = document.querySelector(".address span");
        const range = document.createRange();
        range.selectNodeContents(address);
        const selection = window.getSelection();
        address.scrollIntoView({ block: "center" });
        selection.removeAllRanges();
        selection.addRange(range);
        toast.textContent = en
          ? "Select and copy my email"
          : "Selecione e copie o e-mail";
        timer = setTimeout(() => {
          toast.textContent = "";
        }, 4000);
      }
    });
  });

  const media = document.querySelector(".media");
  const frame = media.querySelector(".portrait");
  const poster = frame.querySelector(".poster");
  const embed = frame.querySelector(".embed");
  const reset = media.querySelector(".reset-video");
  const status = media.querySelector(".video-status");
  const id = frame.dataset.youtube;
  let player,
    timeout,
    generation = 0;
  function stop() {
    generation++;
    clearTimeout(timeout);
    player?.destroy?.();
    player = undefined;
    embed.replaceChildren();
    embed.hidden = true;
    status.textContent = "";
  }
  function restore(focus = true) {
    stop();
    poster.hidden = false;
    reset.hidden = true;
    if (focus) poster.querySelector("a").focus({ preventScroll: true });
  }
  function openYouTube() {
    stop();
    const attempt = generation;
    const fail = () => {
      if (attempt !== generation) return;
      restore(false);
      const direct = frame.querySelector(".player").cloneNode(false);
      direct.className = "external";
      direct.removeAttribute("aria-label");
      direct.textContent = en ? "Open on YouTube ↗" : "Abrir no YouTube ↗";
      status.append(direct);
      direct.focus({ preventScroll: true });
    };
    poster.hidden = true;
    reset.hidden = false;
    embed.hidden = false;
    status.textContent = en ? "Loading video…" : "Carregando vídeo…";
    timeout = setTimeout(fail, 9000);
    function mount() {
      if (attempt !== generation) return;
      const host = document.createElement("div");
      embed.append(host);
      try {
        player = new window.YT.Player(host, {
          host: "https://www.youtube-nocookie.com",
          videoId: id,
          width: "100%",
          height: "100%",
          playerVars: {
            playsinline: 1,
            autoplay: 1,
            origin: location.origin,
            rel: 0,
          },
          events: {
            onReady: ({ target }) => {
              if (attempt !== generation) return;
              clearTimeout(timeout);
              status.textContent = "";
              target.getIframe().title = en
                ? "João’s introduction"
                : "Apresentação do João";
              target.getIframe().focus({ preventScroll: true });
            },
            onError: fail,
            onStateChange: ({ data }) => {
              if (attempt !== generation) return;
              if (data === 1) track("video_start", { source: "youtube" });
              if (data === 0) track("video_complete", { source: "youtube" });
            },
          },
        });
      } catch {
        fail();
      }
    }
    if (window.YT?.Player) return mount();
    window.onYouTubeIframeAPIReady = mount;
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = fail;
    document.head.append(script);
  }
  if (id) {
    poster.querySelector("a").addEventListener("click", (event) => {
      if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey)
        return;
      event.preventDefault();
      openYouTube();
    });
    reset.addEventListener("click", () => restore());
    media.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !reset.hidden) restore();
    });
  }
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  // Read visible surface positions once per frame, then move the highlights.
  const surfaces = [
    ...document.querySelectorAll(".work-art,.portrait,.primary,.hero h1>span"),
  ];
  let raf = 0;
  function reflect(x = null) {
    if (!motion.matches) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const changes = [];
      for (const surface of surfaces) {
        const box = surface.getBoundingClientRect();
        if (box.bottom < 0 || box.top > innerHeight) continue;
        const progress = (innerHeight - box.top) / (innerHeight + box.height);
        const offset =
          x === null
            ? progress
            : 0.25 * progress + (0.75 * (x - box.left)) / box.width;
        changes.push([
          surface,
          Math.round(100 * Math.max(0, Math.min(1, offset))),
        ]);
      }
      changes.forEach(([surface, offset]) =>
        surface.style.setProperty("--glint", 100 - offset + "%"),
      );
    });
  }
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "mouse") reflect(event.clientX);
    },
    { passive: true },
  );
  window.addEventListener("scroll", () => reflect(), { passive: true });
  window.addEventListener("resize", () => reflect(), { passive: true });
  reflect();
  if ("IntersectionObserver" in window) {
    const appear = new IntersectionObserver((entries) => {
      for (const item of entries) {
        if (!item.isIntersecting) continue;
        appear.unobserve(item.target);
        if (motion.matches && item.target.animate)
          item.target.animate(
            [
              { opacity: 0, transform: "translateY(24px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 620, easing: "cubic-bezier(.2,.7,.1,1)" },
          );
      }
    });
    document
      .querySelectorAll("[data-reveal]")
      .forEach((el) => appear.observe(el));
    const links = document.querySelectorAll(".employers a");
    const jobs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          links.forEach((a) =>
            a.classList.toggle("active", a.hash === "#" + entry.target.id),
          );
        }
      },
      { rootMargin: "-20% 0px -45% 0px" },
    );
    document
      .querySelectorAll(".jobs article")
      .forEach((el) => jobs.observe(el));
  }
})();
