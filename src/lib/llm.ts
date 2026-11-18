// LLM access for the SDO intelligence layer.
//
// Exactly one entry point: generateStructured() — a single schema-forced
// request whose output comes back as validated structured data rather than
// free text. It is used only for *drafting* (technical contribution package
// sections, src/lib/contributions.ts); every count, cluster, score and
// timeframe in the platform is computed in code without a model.
//
// Two providers are supported, chosen by LLM_PROVIDER ("rchat" | "ollama").
// If unset, rChat is used when RCHAT_API_KEY is set, otherwise a local
// Ollama model (https://ollama.com — no API key or network call). Callers
// must catch LlmUnavailableError and degrade gracefully.
//
// "rchat" is NIST's internally-hosted Research Chat (a self-hosted Open
// WebUI instance at https://rchat.nist.gov) — an OpenAI-compatible
// chat-completions API with forced function-calling support, so the JSON
// schema is sent as a tool definition and the call is forced to that tool.
// Requests run at temperature 0 with a fixed seed where the backend honors it.

import { Ollama } from "ollama";

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.1:8b";
const RCHAT_BASE_URL = process.env.RCHAT_BASE_URL || "https://rchat.nist.gov";
const RCHAT_MODEL = process.env.RCHAT_MODEL || "gpt-oss-120b";

export type LlmProvider = "ollama" | "rchat";

export function getLlmProvider(): LlmProvider {
  const explicit = process.env.LLM_PROVIDER?.toLowerCase();
  if (explicit === "ollama" || explicit === "rchat") return explicit;
  return process.env.RCHAT_API_KEY ? "rchat" : "ollama";
}

export class LlmUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmUnavailableError";
  }
}

export type StructuredRequest<T> = {
  toolName: string;
  description: string;
  schema: Record<string, unknown>;
  prompt: string;
  validate: (x: unknown) => x is T;
  maxTokens?: number;
};

export async function generateStructured<T>(req: StructuredRequest<T>): Promise<{ result: T; provider: LlmProvider; model: string }> {
  const provider = getLlmProvider();
  if (provider === "rchat") {
    const apiKey = process.env.RCHAT_API_KEY;
    if (!apiKey) throw new LlmUnavailableError("RCHAT_API_KEY is not set.");
    const once = async () => {
      let res: Response;
      try {
        res = await fetch(`${RCHAT_BASE_URL}/api/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: RCHAT_MODEL,
            messages: [{ role: "user", content: req.prompt }],
            stream: false,
            temperature: 0,
            seed: 42,
            tools: [{ type: "function", function: { name: req.toolName, description: req.description, parameters: req.schema } }],
            tool_choice: { type: "function", function: { name: req.toolName } },
          }),
          signal: AbortSignal.timeout(240_000),
        });
      } catch (err) {
        throw new LlmUnavailableError(`Can't reach NIST rChat at ${RCHAT_BASE_URL}: ${err instanceof Error ? err.message : String(err)}`);
      }
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) throw new LlmUnavailableError("NIST rChat rejected the API key (401/403). Check RCHAT_API_KEY.");
        throw new Error(`NIST rChat request failed (${res.status})`);
      }
      const data = await res.json();
      const args = data?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
      if (!args) throw new Error("NIST rChat's response did not include the expected structured output.");
      const parsed = JSON.parse(args);
      if (!req.validate(parsed)) throw new Error(`${RCHAT_MODEL}'s response didn't match the expected structure.`);
      return parsed as T;
    };
    // The model authors the tool-call JSON itself (not grammar-constrained),
    // so one malformed response is retried once before giving up.
    try {
      return { result: await once(), provider, model: RCHAT_MODEL };
    } catch (err) {
      if (err instanceof LlmUnavailableError) throw err;
      return { result: await once(), provider, model: RCHAT_MODEL };
    }
  }
  const client = new Ollama({ host: OLLAMA_BASE_URL });
  let response;
  try {
    response = await client.chat({ model: OLLAMA_MODEL, messages: [{ role: "user", content: req.prompt }], format: req.schema, stream: false, options: { temperature: 0, seed: 42, num_ctx: 8192 } });
  } catch (err) {
    throw new LlmUnavailableError(`Ollama request failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  const parsed = JSON.parse(response.message.content);
  if (!req.validate(parsed)) throw new Error(`${OLLAMA_MODEL}'s response didn't match the expected structure.`);
  return { result: parsed, provider, model: OLLAMA_MODEL };
}
