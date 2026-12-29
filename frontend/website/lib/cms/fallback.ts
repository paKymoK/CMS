import snapshot from "./fallback-snapshot.json";

/**
 * The saved copy of one CMS response, for when the CMS cannot be reached; null when that request
 * was never saved (search, suggestions, renamed-slug lookups), so the caller's own empty state
 * applies. Refresh the copy with `pnpm --filter landing-page snapshot:cms`.
 */
export function fallbackResponse(url: string): Response | null {
  const { pathname, searchParams } = new URL(url);
  searchParams.sort();
  const endpoint = pathname.replace(/^.*?\/content-service/, "");
  const key = searchParams.size ? `${endpoint}?${searchParams}` : endpoint;
  const body = (snapshot as Record<string, unknown>)[key];
  return body ? Response.json(body) : null;
}
