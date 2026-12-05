import Anthropic from "@anthropic-ai/sdk";

// One Anthropic client per process. Reads ANTHROPIC_API_KEY from the environment.
// Server code and scripts only; never import from a client component.

const globalForAnthropic = globalThis as unknown as { anthropic?: Anthropic };

export function anthropic(): Anthropic {
  globalForAnthropic.anthropic ??= new Anthropic({ timeout: 120_000, maxRetries: 2 });
  return globalForAnthropic.anthropic;
}
