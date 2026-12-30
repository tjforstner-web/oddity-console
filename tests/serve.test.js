"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {createStaticServer, SITE_ROOT} = require("../scripts/serve.js");
const {spawn} = require("node:child_process");

async function withServer(server, callback) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const base = "http://127.0.0.1:" + address.port;
  try {
    return await callback(base, address.port);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

function rawRequest(port, requestPath, method) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: "127.0.0.1", port, path: requestPath, method: method || "GET"
    }, response => {
      const chunks = [];
      response.on("data", chunk => chunks.push(chunk));
      response.on("end", () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString("utf8")
      }));
    });
    request.on("error", reject);
    request.end();
  });
}

test("Node local server serves the root, Intelligence route and static engine assets", async () => {
  const server = createStaticServer(SITE_ROOT);
  await withServer(server, async base => {
    const root = await fetch(base + "/");
    assert.strictEqual(root.status, 200);
    assert.match(root.headers.get("content-type"), /text\/html/);
    assert.match(await root.text(), /ApexVoidX|Oddity/i);

    const intelligence = await fetch(base + "/intelligence/");
    assert.strictEqual(intelligence.status, 200);
    assert.match(intelligence.headers.get("content-type"), /text\/html/);
    assert.match(await intelligence.text(), /github-actions-import|Intelligence/i);

    const scanner = await fetch(base + "/scanner/");
    assert.strictEqual(scanner.status, 200);
    assert.match(scanner.headers.get("content-type"), /text\/html/);
    await scanner.text();

    const script = await fetch(base + "/assets/intelligence.js");
    assert.strictEqual(script.status, 200);
    assert.match(script.headers.get("content-type"), /javascript/);
    assert.match(await script.text(), /bindOperationalLessonGovernance|intelligence/i);
  });
});

test("Node local server handles HEAD and sends safe cache/security headers", async () => {
  const server = createStaticServer(SITE_ROOT);
  await withServer(server, async base => {
    const head = await fetch(base + "/", {method:"HEAD"});
    assert.strictEqual(head.status, 200);
    assert.strictEqual(await head.text(), "");
    assert.ok(Number(head.headers.get("content-length")) > 0);
    assert.strictEqual(head.headers.get("x-content-type-options"), "nosniff");
    assert.strictEqual(head.headers.get("referrer-policy"), "no-referrer");
    assert.match(head.headers.get("cache-control"), /must-revalidate/);
  });
});

test("Node local server refuses non-GET/HEAD methods and missing files", async () => {
  const server = createStaticServer(SITE_ROOT);
  await withServer(server, async base => {
    const post = await fetch(base + "/", {method:"POST"});
    assert.strictEqual(post.status, 405);
    assert.match(post.headers.get("allow"), /GET, HEAD/);
    assert.strictEqual(await post.text(), "Method not allowed");

    const missing = await fetch(base + "/does-not-exist.js");
    assert.strictEqual(missing.status, 404);
  });
});

test("Node local server blocks encoded traversal and symlinks leaving the site root", async t => {
  const traversalServer = createStaticServer(SITE_ROOT);
  await withServer(traversalServer, async (_base, port) => {
    const traversal = await rawRequest(port, "/%2e%2e%2fpackage.json");
    assert.strictEqual(traversal.status, 403);
  });

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "apexvoidx-static-"));
  const root = path.join(temp, "site");
  const outside = path.join(temp, "outside");
  fs.mkdirSync(root);
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "secret.txt"), "not for serving");
  try {
    try {
      fs.symlinkSync(outside, path.join(root, "escape"), "dir");
    } catch (error) {
      if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
        t.diagnostic("Symlink creation is not permitted in this environment; encoded traversal check still passed.");
        return;
      }
      throw error;
    }
    const symlinkServer = createStaticServer(root);
    await withServer(symlinkServer, async (_base, port) => {
      const escaped = await rawRequest(port, "/escape/secret.txt");
      assert.strictEqual(escaped.status, 403);
      assert.doesNotMatch(escaped.body, /not for serving/);
    });
  } finally {
    fs.rmSync(temp, {recursive:true, force:true});
  }
});


test("documented npm run dev entry point starts the real local server", async () => {
  const packageJson = require("../package.json");
  assert.strictEqual(packageJson.scripts.dev, "node scripts/serve.js",
    "npm run dev must execute the tested static-server entry point");

  const repositoryRoot = path.join(__dirname, "..");
  const child = spawn(process.execPath, ["scripts/serve.js"], {
    cwd: repositoryRoot,
    env: Object.assign({}, process.env, {PORT: "0"}),
    stdio: ["ignore", "pipe", "pipe"]
  });
  let stdout = "";
  let stderr = "";
  const origin = await new Promise((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      finish(new Error("local server did not announce a listening address within 5 seconds; stdout=" +
        stdout + "; stderr=" + stderr));
    }, 5000);
    function finish(error, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve(value);
    }
    child.stdout.on("data", chunk => {
      stdout += chunk.toString("utf8");
      const match = /ApexVoidX local site: (http:\/\/127\.0\.0\.1:\d+\/)\s*/.exec(stdout);
      if (match) finish(null, match[1]);
    });
    child.stderr.on("data", chunk => { stderr += chunk.toString("utf8"); });
    child.once("error", error => finish(error));
    child.once("exit", (code, signal) => {
      finish(new Error("local server exited before listening (code=" + code +
        ", signal=" + signal + "); stdout=" + stdout + "; stderr=" + stderr));
    });
  });

  try {
    const response = await fetch(origin, {signal: AbortSignal.timeout(3000)});
    assert.strictEqual(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /text\/html/i);
    assert.match(await response.text(), /ApexVoidX|Oddity/i);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    if (child.exitCode === null && child.signalCode === null) {
      await new Promise(resolve => child.once("exit", resolve));
    }
  }
});
