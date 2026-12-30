// Cloudflare Pages Function: same contract as the old Next.js route handler.
// The GitHub token stays server-side; the browser only ever calls this endpoint.
interface Env {
  GITHUB_RUN_TOKEN?: string;
}

const REPO = "hyderoo/quakewatch";
const WORKFLOW_FILE = "e2e.yml";
// One workflow dispatch per cooldown window, across all visitors.
const COOLDOWN_MS = 10 * 60 * 1000;

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
  });

export const onRequestPost = async (context: { env: Env }): Promise<Response> => {
  const token = context.env.GITHUB_RUN_TOKEN;
  if (!token) {
    return json(
      { error: "not_configured", message: "GITHUB_RUN_TOKEN is not set on this deployment." },
      503
    );
  }
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "hafizhamdani-portfolio",
  };

  // Abuse control. Serverless instances cannot share in-memory state, so the
  // source of truth is GitHub itself: refuse the dispatch when a run started
  // inside the cooldown window.
  try {
    const runsRes = await fetch(
      `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=1`,
      { headers }
    );
    if (runsRes.ok) {
      const data = (await runsRes.json()) as { workflow_runs?: { created_at?: string }[] };
      const latest = data.workflow_runs?.[0];
      if (latest?.created_at) {
        const age = Date.now() - new Date(latest.created_at).getTime();
        if (age < COOLDOWN_MS) {
          const retryAfter = Math.ceil((COOLDOWN_MS - age) / 1000);
          return json({ error: "cooldown", retryAfter }, 429, { "Retry-After": String(retryAfter) });
        }
      }
    }
  } catch {
    // If the cooldown check itself fails, fall through and try the dispatch.
  }

  const res = await fetch(
    `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
    {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ ref: "main" }),
    }
  );
  if (res.status === 204) {
    return json({ ok: true, repo: REPO });
  }
  const text = await res.text();
  return json({ error: "github_error", status: res.status, message: text.slice(0, 300) }, 502);
};
