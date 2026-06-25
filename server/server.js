// server.js — the tiny local web server.
//
// Two jobs only:
//   1. Serve the UI files in /public to the browser.
//   2. Expose ONE endpoint, POST /api/hint, which the UI calls. This endpoint
//      is where the API key (loaded from .env) is added before talking to the LLM.
//
// No framework, no build step, no dependencies — just Node's built-in modules.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, normalize, extname } from "node:path";

import { getCoaching } from "./coach.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, "..", "public");

// --- Load .env into process.env (so we don't need any dependency) ---------
await loadDotEnv();
const PORT = process.env.PORT || 3000;

// --- Map file extensions to content types for serving the UI --------------
const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".ico": "image/x-icon",
};

const server = createServer(async (req, res) => {
  try {
    // The only API route: the UI posts here to get coaching.
    if (req.method === "POST" && req.url === "/api/coach") {
      return await handleCoach(req, res);
    }

    // Everything else is a static file request for the UI.
    if (req.method === "GET") {
      return await serveStatic(req, res);
    }

    sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: "Something went wrong on the server." });
  }
});

server.listen(PORT, () => {
  console.log(`\n  Homework Coach is running.`);
  console.log(`  Open  http://localhost:${PORT}  in your browser.\n`);
});

// --- Handlers --------------------------------------------------------------

async function handleCoach(req, res) {
  const body = await readBody(req);
  let payload;
  try {
    payload = JSON.parse(body || "{}");
  } catch {
    return sendJson(res, 400, { error: "Invalid request." });
  }

  const { problem, grade, subject } = payload;

  if (!problem || !String(problem).trim()) {
    return sendJson(res, 400, { error: "Please type or paste a homework problem first." });
  }

  try {
    const result = await getCoaching({ problem, grade, subject });
    sendJson(res, 200, result);
  } catch (err) {
    // Show the coach's friendly error message to the user.
    sendJson(res, 502, { error: err.message || "Could not get coaching right now." });
  }
}

async function serveStatic(req, res) {
  // Default to index.html.
  let urlPath = req.url === "/" ? "/index.html" : req.url;

  // Prevent path-traversal (e.g. /../server.js). Resolve and confirm it stays
  // inside PUBLIC_DIR.
  const filePath = normalize(join(PUBLIC_DIR, urlPath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    return sendJson(res, 403, { error: "Forbidden" });
  }

  try {
    const file = await readFile(filePath);
    const type = CONTENT_TYPES[extname(filePath)] || "application/octet-stream";
    res.writeHead(200, { "content-type": type });
    res.end(file);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

// --- Small helpers ---------------------------------------------------------

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      // Guard against absurdly large bodies.
      if (data.length > 1_000_000) reject(new Error("Body too large"));
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

// Minimal .env reader: KEY=VALUE per line, ignores blanks and # comments.
async function loadDotEnv() {
  try {
    const envPath = join(__dirname, "..", ".env");
    const text = await readFile(envPath, "utf-8");
    for (const line of text.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      // Strip optional surrounding quotes.
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    // No .env file yet — that's fine; coach.js will show a helpful message.
  }
}
