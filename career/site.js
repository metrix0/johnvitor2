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
  let timer;
  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.hidden = false;
    button.addEventListener("click", async () => {
      const value = button.dataset.copy;
      const link = value.startsWith("#");
      const text = link ? location.origin + location.pathname + value : value;
      try {
        await navigator.clipboard.writeText(text);
        track(
          link ? "copy_case" : "copy_email",
          link ? { topic: value.slice(1) } : {},
        );
        clearTimeout(timer);
        toast.textContent = link
          ? en
            ? "Link copied"
            : "Link copiado"
          : en
            ? "Email copied"
            : "E-mail copiado";
        timer = setTimeout(() => (toast.textContent = ""), 2300);
      } catch {
        window.prompt(en ? "Copy this text" : "Copie o texto", text);
      }
    });
  });
  const simulation = document.querySelector(".simulation");
  const steps = en
    ? [
        [
          "iMenu sends a Pix request with the order ID as its key.",
          "Simulate a timeout",
        ],
        [
          "No reply. The charge may exist. A second request could duplicate it.",
          "Check reference",
        ],
        [
          "Order #1042, Pix and R$48.00 all match. iMenu returns the original charge.",
          "Reset example",
        ],
      ]
    : [
        [
          "O iMenu envia a solicitação Pix usando o número do pedido como chave.",
          "Simular falha de conexão",
        ],
        [
          "Sem resposta. Uma nova cobrança pode duplicar a primeira.",
          "Conferir referência",
        ],
        [
          "O pedido #1042, o Pix e o valor de R$ 48,00 conferem. O iMenu recupera a cobrança original.",
          "Reiniciar exemplo",
        ],
      ];
  let step = 0;
  const stepButton = simulation.querySelector("button");
  function renderStep() {
    simulation.dataset.step = step;
    simulation.querySelector(".state").textContent = steps[step][0];
    stepButton.textContent = steps[step][1];
  }
  renderStep();
  simulation.hidden = false;
  stepButton.addEventListener("click", () => {
    step = (step + 1) % steps.length;
    renderStep();
    if (step === 2) track("demo_complete");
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
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            track("case_view", { topic: entry.target.id });
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.35 },
    );
    document.querySelectorAll(".case").forEach((el) => observer.observe(el));
  }
})();
