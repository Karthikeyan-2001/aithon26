import type { SupabaseClient } from "@supabase/supabase-js";
import type { BriefContent } from "./brief";
import type { AccessEvent, Share } from "./types";

export type ActiveShare = { share: Share; brief: BriefContent; briefId: number };

/** Load a share by token. 404 if unknown, 410 if revoked or expired. */
export async function getActiveShare(
  sb: SupabaseClient,
  token: string,
): Promise<ActiveShare | { status: 404 | 410; error: string }> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { status: 404, error: "This link is not valid." };
  const { data } = await sb.from("share").select("*, brief(id, content)").eq("token", token).maybeSingle();
  if (!data) return { status: 404, error: "This link is not valid." };
  const share = data as Share & { brief: { id: number; content: BriefContent } };
  if (share.revoked_at) return { status: 410, error: "The caregiver has withdrawn this link." };
  if (new Date(share.expires_at).getTime() < Date.now()) return { status: 410, error: "This link has expired. Ask the caregiver for a new one." };
  return { share, brief: share.brief.content, briefId: share.brief.id };
}

/** "Chrome on Android", "Safari on iPhone"… Never stores the full user agent. */
export function shortUserAgent(ua: string | null): string {
  if (!ua) return "Unknown device";
  const device = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : "device";
  const browser = /Edg\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "browser";
  return `${browser} on ${device}`;
}

export async function logAccess(
  sb: SupabaseClient,
  shareId: number,
  event: AccessEvent,
  userAgent: string | null,
  detail?: string,
) {
  await sb.from("access_log").insert({ share_id: shareId, event, detail: detail ?? null, user_agent_short: shortUserAgent(userAgent) });
}
