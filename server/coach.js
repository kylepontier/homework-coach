// coach.js — the logic / command layer (the "brain").
//
// The UI calls into this layer through the server's /api/coach endpoint. This is
// the ONLY place that talks to the LLM and the ONLY place the API key is used.
// The browser never sees the key or the prompt.
//
// V2: one request returns the greeting + all three help levels as structured
// JSON. To swap LLM providers later, this is the one file you'd change (plus the
// key name in .env). Nothing in the UI would need to change.

import { buildSystemPrompt, buildUserMessage, OUTPUT_SCHEMA } from "./prompts.js";

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";

// getCoaching is the clean "command" the UI calls. Inputs come from the browser;
// the API key and model come from the server's environment. Returns
// { greeting, hint, stuck, method }.
export async function getCoaching({ problem, grade, subject }) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || apiKey.startsWith("sk-ant-your-key")) {
    throw new Error(
      "No API key configured. Copy .env.example to .env and paste your real ANTHROPIC_API_KEY."
    );
  }

  const model = process.env.MODEL || "claude-haiku-4-5";

  const systemPrompt = buildSystemPrompt({ grade, subject });
  const userMessage = buildUserMessage({ problem });

  const response = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
      // Structured outputs: force the reply to be valid JSON matching our schema.
      output_config: {
        format: { type: "json_schema", schema: OUTPUT_SCHEMA },
      },
    }),
  });

  if (!response.ok) {
    const detail = await safeReadError(response);
    throw new Error(`The AI service returned an error (${response.status}). ${detail}`);
  }

  const data = await response.json();

  // With structured outputs, the first text block is valid JSON for our schema.
  const text = (data.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Got an unexpected response from the AI. Please try again.");
  }

  return {
    greeting: parsed.greeting || "",
    hint: parsed.hint || "",
    stuck: parsed.stuck || "",
    method: parsed.method || "",
  };
}

// Pull a readable message out of an error response without crashing.
async function safeReadError(response) {
  try {
    const body = await response.json();
    return body?.error?.message || "";
  } catch {
    return "";
  }
}
