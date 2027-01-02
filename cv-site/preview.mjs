import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".xml": "application/xml",
};
types[".png"] = "image/png";
const routes = { "/": "/index.html", "/en": "/en.html", "/en/": "/en.html" };
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost").pathname;
    const path = routes[url] || url;
    if (
      !/^\/(?:index\.html|en\.html|cv(?:br|en)\.pdf|img\/(?:me\.(?:webp|png)|favicon\.ico)|career\/(?:fonts\/)?[a-zA-Z0-9.-]+|sitemap\.xml)$/.test(
        path,
      )
    )
      return res.writeHead(404).end();
    try {
      const data = await readFile(new URL(".." + path, import.meta.url));
      const headers = {
        "Content-Type": types[extname(path)] || "application/octet-stream",
        "Accept-Ranges": "bytes",
      };
      if (path.endsWith(".pdf")) headers["Content-Disposition"] = "inline";
      const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
      if (match) {
        const start = Number(match[1]),
          end = match[2]
            ? Math.min(Number(match[2]), data.length - 1)
            : data.length - 1;
        if (start > end) return res.writeHead(416).end();
        res.writeHead(206, {
          ...headers,
          "Content-Range": "bytes " + start + "-" + end + "/" + data.length,
          "Content-Length": end - start + 1,
        });
        res.end(data.subarray(start, end + 1));
      } else
        res
          .writeHead(200, { ...headers, "Content-Length": data.length })
          .end(data);
    } catch {
      res.writeHead(404).end();
    }
  })
  .listen(Number(process.env.PORT || 4173), "127.0.0.1", () =>
    console.log("CV preview ready"),
  );
