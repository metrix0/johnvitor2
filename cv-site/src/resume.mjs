import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from "pdf-lib";
const ink = rgb(0.12, 0.08, 0.068),
  bronze = rgb(0.51, 0.26, 0.06),
  muted = rgb(0.34, 0.29, 0.26);
const left = 38,
  right = 557,
  span = right - left;
export async function resume(cv, en) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.setTitle(cv.name + " | " + cv.headline.join(" | "));
  doc.setAuthor(cv.name);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const glyphs = new Set(regular.getCharacterSet());
  const safe = (s) =>
    Array.from((s || "").replaceAll("**", "").replace(/\s+/g, " "))
      .map((ch) => (glyphs.has(ch.codePointAt(0)) ? ch : " "))
      .join("")
      .trim();
  const t = (a, b) => (en ? a : b);
  let page, y;
  function draw(value, size = 10, font = regular, color = ink, x = left) {
    page.drawText(safe(value), { x, y, size, font, color });
  }
  function end(value, size = 10) {
    draw(
      value,
      size,
      regular,
      muted,
      right - regular.widthOfTextAtSize(safe(value), size),
    );
  }
  function rule() {
    page.drawLine({
      start: { x: left, y },
      end: { x: right, y },
      thickness: 0.65,
      color: rgb(0.84, 0.72, 0.58),
    });
  }
  function next() {
    page = doc.addPage([595, 842]);
    y = 801;
    draw(cv.name, doc.getPageCount() === 1 ? 22 : 15, bold);
    end(String(doc.getPageCount()).padStart(2, "0"), 10);
    y -= 20;
    draw(cv.headline.join(" | "), 12, bold, bronze);
    y -= 16;
    draw(
      [
        [cv.city, cv.state, cv.country].filter(Boolean).join(", "),
        cv.languages,
        cv.availability,
      ]
        .filter(Boolean)
        .join("   /   "),
      10,
      regular,
      muted,
    );
    y -= 17;
    let x = left;
    for (const url of [
      cv.email && "mailto:" + cv.email,
      cv.portfolio,
      cv.linkedin,
      cv.github,
    ].filter(Boolean)) {
      const label = url.replace(/^(https:\/\/(www\.)?|mailto:)/, "");
      const length = regular.widthOfTextAtSize(safe(label), 9.5);
      if (x + length > right) {
        y -= 14;
        x = left;
      }
      draw(label, 9.5, regular, bronze, x);
      const link = doc.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: [x, y - 2, x + length, y + 10],
        Border: [0, 0, 0],
        A: { S: PDFName.of("URI"), URI: PDFString.of(url) },
      });
      page.node.addAnnot(doc.context.register(link));
      x += length + 19;
    }
    y -= 15;
    rule();
    y -= 22;
  }
  function section(title) {
    if (y < 105) next();
    draw(title.toUpperCase(), 11, bold, bronze);
    y -= 19;
  }
  function lines(value, size, indent = 0) {
    const result = [];
    let line = "";
    for (const word of safe(value).split(" ")) {
      const phrase = line ? line + " " + word : word;
      if (line && regular.widthOfTextAtSize(phrase, size) > span - indent) {
        result.push(line);
        line = word;
      } else line = phrase;
    }
    if (line) result.push(line);
    return result;
  }
  function paragraph(s, size = 10, bullet = false) {
    const chunks = lines(s, size, bullet ? 12 : 0);
    if (y - chunks.length * (size + 2.5) < 27) next();
    if (bullet) draw("•", size, bold, bronze);
    for (const l of chunks) {
      draw(l, size, regular, ink, left + (bullet ? 12 : 0));
      y -= size + 2.5;
    }
    y -= 2.7;
  }
  next();
  paragraph(cv.summary.join(" "), 10.5);
  y -= 7;
  section(t("Experience", "Experiência profissional"));
  for (const [company, role, period, items] of cv.jobs) {
    if (y < 94) next();
    const header = [company, role].filter(Boolean).join("  /  ");
    if (
      bold.widthOfTextAtSize(safe(header), 10.5) +
        regular.widthOfTextAtSize(safe(period), 9.5) >
      span - 12
    ) {
      draw(company, 11, bold);
      end(period, 9.5);
      y -= 14;
      draw(role, 10, bold, muted);
    } else {
      draw(header, 10.5, bold);
      end(period, 9.5);
    }
    y -= 16;
    for (const item of items) paragraph(item, 10, true);
    y -= 8;
  }
  if(cv.projects?.length){
    section(t("Projects","Projetos"));
    for(const project of cv.projects){
      if(y<94)next();
      draw(project.name,10.7,bold);y-=15;
      paragraph(project.description);
      if(project.url)paragraph(project.url,9.5);
    }
  }
  if (y < 510) next();
  section(t("Technical skills", "Competências técnicas"));
  for (const [label, terms] of cv.skills) {
    if (y < 95) next();
    draw(label, 10.7, bold);
    y -= 14;
    paragraph(terms.join(", "), 10.2);
    y -= 6;
  }
  if (y < 154) next();
  y -= 5;
  section(t("Education", "Formação"));
  for (const [name, degree] of cv.education) {
    draw(name, 10.7, bold);
    y -= 15;
    paragraph(degree, 10.2);
    y -= 8;
  }
  return doc.save();
}

