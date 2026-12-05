import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import sharp from "sharp";
import { CLAUDE_MODEL } from "../config";
import { anthropic } from "./client";
import { EXTRACTION_SYSTEM, EXTRACTION_USER } from "./prompts";
import { ExtractionSchema, type Extraction } from "./schemas";

// PLAN.md §8.1: one Claude call per document → transcript + structured facts with quotes.

export class ExtractionError extends Error {
  constructor(
    message: string,
    readonly reason: "unsupported_type" | "refusal" | "truncated" | "unparsed" | "api",
  ) {
    super(message);
    this.name = "ExtractionError";
  }
}

export interface ExtractInput {
  data: Buffer;
  mime: string;
}

export interface ExtractOutput {
  extraction: Extraction;
  model: string;
  servedByFallback: boolean;
  inputTokens: number;
  outputTokens: number;
  ms: number;
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

/** Long edge in px; larger photos are downscaled (faster, cheaper, within API image limits). */
const MAX_IMAGE_EDGE = 2000;

async function toContentBlock(input: ExtractInput): Promise<Anthropic.Beta.BetaContentBlockParam> {
  if (input.mime === "application/pdf") {
    return {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: input.data.toString("base64") },
    };
  }
  if ((IMAGE_TYPES as readonly string[]).includes(input.mime) || input.mime === "image/heic") {
    // Normalise phone photos: honour EXIF rotation, cap size, re-encode as JPEG.
    let data = input.data;
    let mediaType = input.mime as ImageType;
    const meta = await sharp(data).metadata();
    const tooBig = Math.max(meta.width ?? 0, meta.height ?? 0) > MAX_IMAGE_EDGE || data.length > 3_500_000;
    if (tooBig || input.mime === "image/heic" || meta.orientation) {
      data = await sharp(data)
        .rotate()
        .resize({ width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
      mediaType = "image/jpeg";
    }
    return { type: "image", source: { type: "base64", media_type: mediaType, data: data.toString("base64") } };
  }
  throw new ExtractionError(`Unsupported file type: ${input.mime}`, "unsupported_type");
}

export async function extractDocument(input: ExtractInput): Promise<ExtractOutput> {
  const started = Date.now();
  const block = await toContentBlock(input);

  let response;
  try {
    response = await anthropic().beta.messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      system: EXTRACTION_SYSTEM,
      messages: [{ role: "user", content: [block, { type: "text", text: EXTRACTION_USER }] }],
      output_config: { effort: "medium", format: betaZodOutputFormat(ExtractionSchema) },
      // Server-side refusal fallback: if a safety classifier declines, the API retries on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      throw new ExtractionError(`Claude API error ${err.status ?? ""}: ${err.message}`, "api");
    }
    throw err;
  }

  if (response.stop_reason === "refusal") {
    throw new ExtractionError("The model declined to read this document.", "refusal");
  }
  if (response.stop_reason === "max_tokens") {
    throw new ExtractionError("The document was too long to read in one pass.", "truncated");
  }
  if (!response.parsed_output) {
    throw new ExtractionError("The model's answer did not match the extraction schema.", "unparsed");
  }

  const servedByFallback = (response.usage.iterations ?? []).some(
    (entry) => entry.type === "fallback_message",
  );

  return {
    extraction: response.parsed_output,
    model: response.model,
    servedByFallback,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    ms: Date.now() - started,
  };
}
