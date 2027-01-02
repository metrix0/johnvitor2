/** @jsxRuntime classic */
/** @jsx h */
import { h } from "preact";
import render from "preact-render-to-string";
import { videoId } from "./video.mjs";
import videos from "./video.json";
import { siGithub, stackIcons } from "./logos.mjs";
export function page(cv, en) {
  const t = (english, pt) => (en ? english : pt);
  const lang = t("en", "pt-BR"),
    code = t("en", "br");
  const url = (cv.portfolio || "https://johnvitor.com") + "/" + t("en", "");
  const topics = [
    ...new Set(cv.skills.flatMap(([, terms]) => terms)),
  ];
  const highlights = topics.flatMap(topic=>stackIcons.filter(({title})=>title===topic));
  const projects=cv.projects??[];
  const art=new Set(["imenu","engravida","auin","medialaunch"]);
  const seen=new Set();
  const jobs=cv.jobs.map(([company,role,dates,items,key],index)=>{
    const id=seen.has(key)||!key? (key||"work")+"-"+index:key;
    seen.add(id);
    return [company,role,dates,items,id,key];
  });
  const role = cv.headline.join(" | ");
  const title = cv.name + " — " + role;
  const clean = (s) => s.replaceAll("**", "").replaceAll("\n", " ");
  const description = clean(cv.summary.join("\n"));
  const photoAlt = cv.name + " — " + role;
  const names = cv.name.split(" ");
  const location = [cv.city, cv.state, cv.country].filter(Boolean).join(", ");
  const rich = (s) =>
    s
      .split(/(\*\*[^*]+\*\*)/g)
      .map((part) =>
        part.startsWith("**") ? <strong>{part.slice(2, -2)}</strong> : part,
      );
  const socialImage = "https://johnvitor.com/career/share-" + code + ".jpg";
  const mail = cv.email;
  const copyText = t("Copy email", "Copiar e-mail");
  const resumeText = t("View résumé", "Abrir currículo");
  const pdf = "/cv" + code + ".pdf";
  const { github, linkedin: linked } = cv;
  const links = [
    [t("Experience", "Experiência"), "experience"],
    [t("Skills", "Competências"), "skills"],
    [t("Education", "Formação"), "education"],
    [t("Contact", "Contato"), "contact"],
  ];
  const youtube = videoId(en ? videos.en : videos.pt);
  const videoName = t("Meet João", "Conheça o João");
  const profile = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    inLanguage: lang,
    mainEntity: {
      "@type": "Person",
      "@id": "https://johnvitor.com/#joao",
      name: cv.name,
      address: {
        "@type": "PostalAddress",
        addressLocality: cv.city,
        addressRegion: cv.state,
        addressCountry: cv.country,
      },
      alternateName: "John Vitor",
      jobTitle: role,
      email: mail,
      image: "https://johnvitor.com/img/me.webp",
      sameAs: [linked, github],
      knowsAbout: topics,
      description: clean([...cv.summary, ...cv.experience_summary].join(" ")),
      url,
    },
  };
  const metrics =
    /(R\$\s?[\d.,]+(?:[MK]\+| (?:million|milhão|milhões|mil))?|23 mil|23,000\+|20\+|mais de 20|4,600\+|4\.600)/;
  const icons = [
    "M2 4h20v16H2zM2 9h20M5 6.5h.1M8 6.5h.1",
    "M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0",
    "M7 18H6a4.7 4.7 0 0 1-.8-9.3A7 7 0 0 1 18.8 10 4 4 0 0 1 18 18h-1M12 21V11m-4 4 4-4 4 4",
    "M10 4Q11 12 19 13 11 14 10 22 9 14 1 13 9 12 10 4ZM19 1v6M16 4h6",
    "M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18",
  ];
  return (
    "<!doctype html>\n" +
    render(
      <html lang={lang}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width,initial-scale=1" />
          <title>{title}</title>
          <meta name="description" content={description} />
          <meta name="theme-color" content="#0e0604" />
          <link rel="canonical" href={url} />
          <link
            rel="alternate"
            hreflang="pt-BR"
            href="https://johnvitor.com/"
          />
          <link rel="alternate" hreflang="en" href="https://johnvitor.com/en" />
          <link
            rel="alternate"
            hreflang="x-default"
            href="https://johnvitor.com/"
          />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={description} />
          <meta property="og:type" content="profile" />
          <meta property="og:url" content={url} />
          <meta property="og:locale" content={t("en_US", "pt_BR")} />
          <meta property="og:image" content={socialImage} />
          <meta property="og:image:width" content="1200" />
          <meta property="og:image:height" content="630" />
          <meta property="og:image:alt" content={photoAlt} />
          <meta property="og:locale:alternate" content={t("pt_BR", "en_US")} />
          <meta property="og:site_name" content={cv.name} />
          <meta name="twitter:title" content={title} />
          <meta name="twitter:description" content={description} />
          <meta name="twitter:image" content={socialImage} />
          <meta name="twitter:image:alt" content={photoAlt} />
          <meta name="twitter:card" content="summary_large_image" />
          <link rel="stylesheet" href="/career/site.css" />
          <link rel="icon" href="/img/favicon.ico" />
          <link rel="preload" href="/img/me.webp" as="image" fetchpriority="high" />
          <link
            rel="preload"
            href="/career/fonts/syne-latin-wght-normal.woff2"
            as="font"
            type="font/woff2"
            crossorigin="anonymous"
          />
          <link rel="preload" href="/career/silk.svg" as="image" />
          {[400, 600].map((weight) => (
            <link
              rel="preload"
              href={"/career/fonts/poppins-latin-" + weight + "-normal.woff2"}
              as="font"
              type="font/woff2"
              crossorigin="anonymous"
            />
          ))}
          <script
            dangerouslySetInnerHTML={{
              __html:
                "\n  try {\n    const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';\n    if (!location.hash && (reload || !sessionStorage.getItem('cv-visited')) && matchMedia('(prefers-reduced-motion: no-preference)').matches) {\n      sessionStorage.setItem('cv-visited','1');\n      document.documentElement.classList.add('opening');\n    }\n  } catch {}\n",
            }}
          />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(profile).replaceAll("<", "\\u003c"),
            }}
          />
          <script src="/career/site.js" defer></script>
        </head>
        <body id="top">
          <svg
            class="defs"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
          >
            <symbol id="arrow" viewBox="0 0 24 24">
              <path d="M5 19 19 5M5 5h14v14" />
            </symbol>
            <symbol id="copy" viewBox="0 0 24 24">
              <rect x="8" y="8" width="13" height="13" rx="3" />
              <path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1" />
            </symbol>
          </svg>
          <div class="curtain" aria-hidden="true">
            <div class="brand">
              <b>JOHN</b>
              <b>
                VITOR<span>.</span>
              </b>
            </div>
          </div>
          <a class="skip" href="#main">
            {t("Skip to content", "Ir ao conteúdo")}
          </a>
          <header class="wrap">
            <a href="#top" class="brand" aria-label="John Vitor">
              JOHN
              <br />
              VITOR<span>.</span>
            </a>
            <nav id="menu" aria-label={t("Main", "Principal")}>
              {links.map(([name, id]) => (
                <a href={"#" + id}>{name}</a>
              ))}
            </nav>
            <div class="locales">
              <a
                href="/"
                lang="pt-BR"
                hreflang="pt-BR"
                aria-current={!en ? "page" : undefined}
                aria-label="Português"
              >
                PT
              </a>
              <span>/</span>
              <a
                href="/en"
                lang="en"
                hreflang="en"
                aria-current={en ? "page" : undefined}
                aria-label="English"
              >
                EN
              </a>
            </div>
            <a
              class="network"
              href={pdf}
              target="_blank"
              rel="noopener"
              data-track="resume"
            >
              {resumeText}
              <svg class="icon" aria-hidden="true">
                <use href="#arrow" />
              </svg>
            </a>
            <button
              class="toggle"
              type="button"
              aria-label="Menu"
              aria-expanded="false"
              aria-controls="menu"
              hidden
            >
              <span></span>
              <span></span>
            </button>
          </header>
          <main id="main">
            <div class="hero wrap">
              <div class="light" aria-hidden="true"></div>
              <div class="headline">
                <div class="availability">
                  <i></i>
                  {cv.availability}
                </div>
                <h1>
                  <b>{names.slice(0, -1).join(" ")}</b>{" "}
                  <span>
                    {names.at(-1)}
                    <span>.</span>
                  </span>
                </h1>
                <p class="role">
                  {cv.headline.map((part, index) =>
                    index === 0 ? (
                      part
                    ) : (
                      <span>
                        <i> | </i>
                        {part}
                      </span>
                    ),
                  )}
                </p>
              </div>
              <div class="media">
                <div class="portrait" id="video" data-youtube={youtube}>
                  <div class="embed" hidden></div>
                  <div class="poster">
                    <img
                      src="/img/me.webp"
                      width="540"
                      height="540"
                      alt={cv.name}
                      fetchpriority="high"
                    />
                    {youtube && (
                      <a
                        href={"https://www.youtube.com/watch?v=" + youtube}
                        class="player"
                        aria-label={
                          t("Play video", "Reproduzir vídeo") +
                          " · " +
                          videoName
                        }
                      >
                        <span class="play">
                          <svg viewBox="0 0 24 24">
                            <path d="M7 4.8Q7 3 9 4l12 7q1.7 1 0 2L9 20q-2 1-2-.8Z" />
                          </svg>
                        </span>
                        {videoName}
                      </a>
                    )}
                  </div>
                </div>
                {youtube && (
                  <div class="video-tools">
                    <button type="button" class="reset-video" hidden>
                      {t("Back to photo", "Voltar à foto")}
                    </button>
                    <span class="video-status" role="status"></span>
                  </div>
                )}
                <div class="caption">
                  <span>
                    <svg class="icon" aria-hidden="true" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="10" />
                      <ellipse cx="12" cy="12" rx="4.5" ry="10" />
                      <path d="M2 12h20" />
                    </svg>
                    {location}
                    {location && cv.languages && <b>·</b>}
                    {cv.languages}
                  </span>
                  {github && (
                    <a
                      href={github}
                      target="_blank"
                      rel="noopener"
                      data-track="github"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="currentColor" d={siGithub.path} />
                      </svg>
                      GitHub
                      <svg class="icon" aria-hidden="true">
                        <use href="#arrow" />
                      </svg>
                    </a>
                  )}
                </div>
              </div>
              <div class="details">
                <p class="bio">
                  {cv.summary.map((line) => (
                    <span class="summary-line">{rich(line)}</span>
                  ))}
                </p>
                <div class="actions">
                  <a
                    class="primary resume"
                    href={pdf}
                    target="_blank"
                    rel="noopener"
                    data-track="resume"
                  >
                    {resumeText}
                    <svg class="icon" aria-hidden="true">
                      <use href="#arrow" />
                    </svg>
                  </a>
                  {mail && (
                    <button type="button" class="copy" data-copy={mail} hidden>
                      {copyText}
                      <svg class="icon" aria-hidden="true">
                        <use href="#copy" />
                      </svg>
                    </button>
                  )}
                  <noscript>
                    <span>{mail}</span>
                  </noscript>
                </div>
              </div>
            </div>
            <section class="wrap history" id="experience">
              <div class="index">
                <h2>
                  {links[0][0]}
                  <span>.</span>
                </h2>
                {cv.experience_summary.length > 0 && <p>{rich(cv.experience_summary.join(" "))}</p>}
                <div class="employers">
                  {jobs.map(([company, , , , id], i) => (
                    <a href={"#" + id}>
                      <small>0{i + 1}</small>
                      {company}
                      <svg class="icon" aria-hidden="true">
                        <use href="#arrow" />
                      </svg>
                    </a>
                  ))}
                </div>
              </div>
              <div class="jobs">
                {jobs.map(([company, role, dates, items, id, artKey]) => (
                  <article id={id} data-reveal>
                    <div class="work-art">
                      <div class="work-title">
                        <div class="date">{dates}</div>
                        <h3>{company}</h3>
                        <p class="position">{role}</p>
                      </div>
                      {art.has(artKey) && <img
                        loading="lazy"
                        src={"/career/" + artKey + ".svg"}
                        width="320"
                        height="260"
                        alt=""
                      />}
                    </div>
                    <p class="impact">
                      {(items[0] || "")
                        .split(metrics)
                        .map((part, i) =>
                          i % 2 ? <strong>{part}</strong> : part,
                        )}
                    </p>
                    {items.length > 1 && (
                      <ul>
                        {items.slice(1).map((item) => (
                          <li>{item}</li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
                {projects.length>0 && <article class="portfolio-projects" data-reveal>
                  <ul>{projects.map(project=><li>
                    {project.emoji && project.emoji+" "}<strong>{project.name}</strong> — {project.description}
                    {(project.url||project.source_url) && <span>{" "}
                      {project.url && <a href={project.url} target="_blank" rel="noopener noreferrer">{project.url_label||t("View project","Ver projeto")}</a>}
                      {project.url&&project.source_url&&" · "}
                      {project.source_url&&<a href={project.source_url} target="_blank" rel="noopener noreferrer">{project.source_url_label||t("Source","Código-fonte")}</a>}
                    </span>}
                  </li>)}</ul>
                </article>}
              </div>
            </section>
            <section id="skills">
              <div class="wrap">
                <h2 data-reveal>
                  {links[1][0]}
                  <span>.</span>
                </h2>
                {highlights.length > 0 && (
                  <ul
                    class="skill-highlights"
                    aria-label={t(
                      "Core technologies",
                      "Tecnologias principais",
                    )}
                    data-reveal
                  >
                    {highlights.map(({ title, path }) => (
                      <li>
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          fill-rule="evenodd"
                        >
                          <path d={path} />
                        </svg>
                        {title}
                      </li>
                    ))}
                  </ul>
                )}
                <dl class="tools">
                  {cv.skills.map(([name, list], i) => (
                    <div data-reveal>
                      <dt>
                        <svg
                          viewBox="0 0 24 24"
                          class="icon"
                          aria-hidden="true"
                        >
                          <path d={icons[i % icons.length]} />
                        </svg>
                        {name}
                      </dt>
                      <dd>{list.join(", ")}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
            <section id="education" class="wrap" data-reveal>
              <h2>
                {links[2][0]}
                <span>.</span>
              </h2>
              <dl>
                {cv.education.map(([name, degree]) => (
                  <div>
                    <dt>{name}</dt>
                    <dd>{degree}</dd>
                  </div>
                ))}
                {cv.languages && (
                  <div>
                    <dt>{t("Languages", "Idiomas")}</dt>
                    <dd>
                      {t("Portuguese", "Português")} · {cv.languages}
                    </dd>
                  </div>
                )}
              </dl>
            </section>
            <section id="contact">
              <div class="light" aria-hidden="true"></div>
              <div class="wrap" data-reveal>
                <div class="availability">
                  <i></i>
                  {cv.availability}
                </div>
                <h2>
                  {t("Résumé & contact", "Currículo e contato")}
                  <span>.</span>
                </h2>
                <a
                  class="primary final-resume"
                  href={pdf}
                  target="_blank"
                  rel="noopener"
                  data-track="resume"
                >
                  {resumeText}
                  <svg class="icon" aria-hidden="true">
                    <use href="#arrow" />
                  </svg>
                </a>
                {mail && (
                  <div class="address">
                    <span>{mail}</span>
                    <button
                      type="button"
                      hidden
                      data-copy={mail}
                      aria-label={copyText}
                    >
                      <svg class="icon" aria-hidden="true">
                        <use href="#copy" />
                      </svg>
                    </button>
                  </div>
                )}
                <div class="channels">
                  {linked && (
                    <a
                      href={linked}
                      target="_blank"
                      rel="noopener"
                      data-track="linkedin"
                    >
                      LinkedIn
                      <svg class="icon" aria-hidden="true">
                        <use href="#arrow" />
                      </svg>
                    </a>
                  )}
                  {github && (
                    <a
                      href={github}
                      target="_blank"
                      rel="noopener"
                      data-track="github"
                    >
                      GitHub
                      <svg class="icon" aria-hidden="true">
                        <use href="#arrow" />
                      </svg>
                    </a>
                  )}
                </div>
              </div>
            </section>
          </main>
          <footer class="wrap">
            <a href="#top" class="brand" aria-label="John Vitor">
              JOHN
              <br />
              VITOR<span>.</span>
            </a>
            <a href="#top">{t("Back to top", "Voltar ao topo")} ↑</a>
          </footer>
          <div role="status" class="toast"></div>
        </body>
      </html>,
    )
  );
}


