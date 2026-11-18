// Local semantic-search embeddings.
//
// Uses @xenova/transformers (transformers.js) to run a small sentence-
// embedding model (all-MiniLM-L6-v2) entirely on-device via ONNX Runtime —
// no external API key or network dependency at query time. The model
// (~90MB) is downloaded once and cached under ./.cache (or
// EMBEDDING_CACHE_DIR) on first use.
//
// This must only be imported from server-side code (API routes, scripts) —
// never from a client component.

import path from "node:path";

const MODEL_ID = "Xenova/all-MiniLM-L6-v2";

// Minimal shape we rely on from transformers.js's feature-extraction
// pipeline — avoids depending on its internal exported types.
type FeatureExtractor = (
  text: string,
  options: { pooling: "mean"; normalize: boolean }
) => Promise<{ data: Float32Array }>;

// Lazily-initialized singleton pipeline, shared across requests in the same
// Node process.
let pipelinePromise: Promise<FeatureExtractor> | null = null;

async function getPipeline() {
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      const { pipeline, env } = await import("@xenova/transformers");
      env.cacheDir = process.env.EMBEDDING_CACHE_DIR || path.join(process.cwd(), ".cache");
      return (await pipeline("feature-extraction", MODEL_ID)) as unknown as FeatureExtractor;
    })();
  }
  return pipelinePromise;
}

/** Embed a single piece of text into a fixed-length vector. */
export async function embedText(text: string): Promise<number[]> {
  const extractor = await getPipeline();
  const output = await extractor(text, { pooling: "mean", normalize: true });
  return Array.from(output.data as Float32Array);
}

/** Embed many texts in one batch (sequentially — fine at prototype scale). */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  const results: number[][] = [];
  for (const text of texts) {
    results.push(await embedText(text));
  }
  return results;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/** Build the text blob a use case is embedded from — keep submit-time and
 *  query-time text composition in sync by reusing this helper where
 *  possible. */
export function buildEmbeddingText(input: {
  title: string;
  manufacturingOperation: string;
  narrativeDescription?: string | null;
  actualOutcome?: string | null;
  standardsGaps?: string | null;
  intendedOutcome?: string | null;
  keyLessonsLearned?: string | null;
}): string {
  return [
    input.title,
    input.manufacturingOperation,
    input.narrativeDescription,
    input.actualOutcome,
    input.intendedOutcome,
    input.standardsGaps,
    input.keyLessonsLearned,
  ]
    .filter(Boolean)
    .join("\n\n");
}
