(() => {
  const lang = document.documentElement.lang;
  const en = lang === "en";
  const dialog = document.querySelector("dialog");
  const video = dialog.querySelector("video");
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
  if (dialog.showModal) {
    document.querySelectorAll(".poster,.replay").forEach((a) =>
      a.addEventListener("click", (event) => {
        if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey)
          return;
        event.preventDefault();
        dialog.showModal();
        video.src = a.href;
        video.play().catch(() => {
          /* Native controls remain available. */
        });
      }),
    );
    dialog.addEventListener("close", () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
      dialog.querySelector("details").open = false;
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog && !dialog.matches(":hover")) dialog.close();
    });
    video.addEventListener("play", () => {
      if (video.currentTime < 0.2) track("video_start");
    });
    video.addEventListener("ended", () => track("video_complete"));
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
