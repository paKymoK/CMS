import { fallbackResponse } from "./fallback";

/**
 * fetch() for server-side CMS requests, with a hard timeout and a saved copy for outages.
 *
 * Without one, a CMS host that is unreachable or very slow (e.g. a tunnel that is down while Vercel
 * builds) stalls every page that fetches it until the OS gives up — long past Next's 60-second
 * static-generation limit, which fails the whole build. With the timeout the request aborts, the
 * saved copy from fallback.ts is served (or, where there is none, the caller's own catch runs) and
 * ISR fills in the real content on the next revalidation.
 *
 * Detail pages (one post, case study, service, industry, the About page) pass `cache: "no-store"`
 * instead of `next.revalidate`: Next's data cache only stores 200 responses, so once a page has
 * been cached, an answer of "not found" (the page was unpublished or archived) can never replace
 * the cached copy and the page would stay on the site. Lists and menus answer 200 either way, so
 * they keep `revalidate`.
 */
const CMS_TIMEOUT_MS = Number(process.env.CMS_FETCH_TIMEOUT_MS) || 8000;

export async function cmsFetch(url: string, init: RequestInit & { next?: { revalidate?: number } } = {}) {
  try {
    const res = await fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(CMS_TIMEOUT_MS) });
    // Other 4xx are the CMS answering (e.g. an unpublished page) and must not be masked by the copy.
    // The CMS always answers JSON: anything else is a tunnel or proxy saying it cannot reach it.
    const unavailable =
      res.status >= 500 ||
      res.status === 429 || // the gateway's rate limit
      !res.headers.get("content-type")?.includes("json");
    return unavailable ? (saved(url, res.status) ?? res) : res;
  } catch (err) {
    const copy = saved(url, err);
    if (copy) return copy;
    throw err;
  }
}

function saved(url: string, reason: unknown) {
  const copy = fallbackResponse(url);
  if (copy) console.warn(`CMS unavailable, serving the saved copy of ${url}`, reason);
  return copy;
}
