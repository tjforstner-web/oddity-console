"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const SITE_ROOT = fs.realpathSync(path.resolve(__dirname, "..", "site"));
const MIME_TYPES = Object.freeze({
  ".css": "text/css; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".otf": "font/otf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8"
});

function insideRoot(root, candidate) {
  return candidate === root ||
    candidate.startsWith(root + path.sep);
}

function safePathname(rawUrl) {
  let pathname;
  try {
    pathname = new URL(rawUrl, "http://localhost").pathname;
    pathname = decodeURIComponent(pathname);
  } catch (error) {
    const invalid = new Error("Malformed request path");
    invalid.statusCode = 400;
    throw invalid;
  }
  if (pathname.includes("\0")) {
    const invalid = new Error("Invalid request path");
    invalid.statusCode = 400;
    throw invalid;
  }
  return pathname;
}

async function resolveFile(root, pathname) {
  const relative = pathname.replace(/^\/+/, "") || "index.html";
  const candidate = path.resolve(root, relative);
  if (!insideRoot(root, candidate)) {
    const forbidden = new Error("Path is outside the static site root");
    forbidden.statusCode = 403;
    throw forbidden;
  }

  let real;
  try {
    real = await fs.promises.realpath(candidate);
  } catch (error) {
    const missing = new Error("Static resource not found");
    missing.statusCode = 404;
    throw missing;
  }
  if (!insideRoot(root, real)) {
    const forbidden = new Error("Resolved path is outside the static site root");
    forbidden.statusCode = 403;
    throw forbidden;
  }

  let stat = await fs.promises.stat(real);
  if (stat.isDirectory()) {
    const indexPath = path.join(real, "index.html");
    try {
      real = await fs.promises.realpath(indexPath);
    } catch (error) {
      const missing = new Error("Directory index not found");
      missing.statusCode = 404;
      throw missing;
    }
    if (!insideRoot(root, real)) {
      const forbidden = new Error("Resolved index is outside the static site root");
      forbidden.statusCode = 403;
      throw forbidden;
    }
    stat = await fs.promises.stat(real);
  }
  if (!stat.isFile()) {
    const missing = new Error("Static resource not found");
    missing.statusCode = 404;
    throw missing;
  }
  return {path: real, stat};
}

function createStaticServer(rootDirectory) {
  const root = fs.realpathSync(rootDirectory || SITE_ROOT);
  return http.createServer(async (request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Cache-Control", "public, max-age=0, must-revalidate");

    if (request.method !== "GET" && request.method !== "HEAD") {
      response.setHeader("Allow", "GET, HEAD");
      response.writeHead(405, {"Content-Type": "text/plain; charset=utf-8"});
      response.end("Method not allowed");
      return;
    }

    try {
      const pathname = safePathname(request.url || "/");
      let resolved;
      try {
        resolved = await resolveFile(root, pathname);
      } catch (error) {
        if (error.statusCode === 404) {
          const trailing = pathname.endsWith("/");
          const maybeDirectory = path.resolve(root, pathname.replace(/^\/+/, ""));
          if (!trailing && insideRoot(root, maybeDirectory)) {
            try {
              const stat = await fs.promises.stat(maybeDirectory);
              if (stat.isDirectory()) {
                response.writeHead(308, {
                  Location: pathname + "/",
                  "Content-Type": "text/plain; charset=utf-8"
                });
                response.end("Permanent redirect");
                return;
              }
            } catch (ignored) { /* retain the original 404 */ }
          }
        }
        throw error;
      }

      const extension = path.extname(resolved.path).toLowerCase();
      response.writeHead(200, {
        "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
        "Content-Length": resolved.stat.size
      });
      if (request.method === "HEAD") {
        response.end();
        return;
      }

      const stream = fs.createReadStream(resolved.path);
      stream.on("error", () => {
        if (!response.headersSent) {
          response.writeHead(500, {"Content-Type": "text/plain; charset=utf-8"});
          response.end("Static resource read failed");
        } else {
          response.destroy();
        }
      });
      stream.pipe(response);
    } catch (error) {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;
      const messages = {
        400: "Bad request",
        403: "Forbidden",
        404: "Not found",
        500: "Internal server error"
      };
      response.writeHead(status, {"Content-Type": "text/plain; charset=utf-8"});
      response.end(messages[status] || "Request failed");
    }
  });
}

if (require.main === module) {
  const rawPort = process.env.PORT || "8080";
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    process.stderr.write("PORT must be an integer between 0 and 65535.\n");
    process.exitCode = 1;
  } else {
    const server = createStaticServer();
    server.listen(port, "127.0.0.1", () => {
      const address = server.address();
      process.stdout.write(
        "ApexVoidX local site: http://127.0.0.1:" + address.port + "/\n");
    });
    server.on("error", error => {
      process.stderr.write("ApexVoidX local server failed: " +
        error.message + "\n");
      process.exitCode = 1;
    });
  }
}

module.exports = {createStaticServer, SITE_ROOT, MIME_TYPES, safePathname, resolveFile};
