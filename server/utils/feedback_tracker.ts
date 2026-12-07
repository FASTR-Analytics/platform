// Hands a bug report or suggestion from the in-app feedback form to the
// team's ticket tracker (https://tickets.fastr-analytics.org).
//
// The tracker plans the report with Claude against the platform's `main`
// source, files a ticket, emails the plan to the developer who owns the area
// and sends support the raw report with a plain-language "Claude's first look"
// section. When it accepts a report it owns all of that, so `sendHelpEmail`
// sends support nothing for it. When it does not (it is down, the planner is
// off, a daily cap is reached), the route emails the raw report to support
// itself, exactly as it does for a help request.
//
// The contract is the tracker's `reportSchema` and `ReportResponse` in its
// server/planner/jobs.ts: `POST /hooks/report`, header `X-Internal-Key`.

import type { RecentUserRequest } from "../db/instance/user_logs.ts";
import { _IS_PRODUCTION, _STATUS_API_KEY } from "../exposed_env_vars.ts";

const TRACKER_URL = "https://tickets.fastr-analytics.org";
// The reporter is waiting on the form, so the hand-over is kept short: one
// attempt, and one more only when the first failed fast (a refused connection
// or a gateway error while the tracker restarts, which takes a few seconds).
const TRACKER_TIMEOUT_MS = 15 * 1000;
const TRACKER_RETRY_AFTER_MS = 4 * 1000;
const FAST_FAILURE_MS = 5 * 1000;

/** How far back the reporter's own logged requests are read for the tracker. */
export const REPORTER_LOG_HOURS = 24;
export const REPORTER_LOG_LIMIT = 400;

export type FeedbackAttachment = {
  content: string;
  filename: string;
  mimeType: string;
};

/** Server-side facts about the reporter, read when the feedback arrives. The
 *  report cannot forge them, so the planner trusts them over the report. */
export type ReporterContext = {
  isGlobalAdmin: boolean;
  /** Granted permission flags only, e.g. "can_configure_data". */
  permissions: string[];
  allScopes: boolean;
  /** Their own logged requests in the last REPORTER_LOG_HOURS, oldest first;
   *  undefined when the read failed. */
  recentRequests: RecentUserRequest[] | undefined;
};

export type FeedbackReport = {
  feedbackType: "bug" | "suggestion";
  description: string;
  /** Where in the app the report was sent from, when the form knows. */
  context: string | undefined;
  userEmail: string;
  instanceId: string;
  serverVersion: string;
  images: FeedbackAttachment[];
  reporter: ReporterContext;
};

type SubmitOptions = {
  key?: string;
  production?: boolean;
  timeoutMs?: number;
  retryAfterMs?: number;
  fastFailureMs?: number;
  fetchFn?: typeof fetch;
};

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** True when the tracker took the report: it will email support and the
 *  developers itself. False for anything else, and the caller then emails
 *  support. Never throws. Only a deployed instance hands reports over, so a
 *  dev server holding a real STATUS_API_KEY can never write to the live
 *  tracker. Both attempts carry one idempotency key, so a report the tracker
 *  took on a first attempt whose answer was lost is not queued twice. */
export async function submitFeedbackReport(
  report: FeedbackReport,
  opts: SubmitOptions = {},
): Promise<boolean> {
  const key = opts.key ?? _STATUS_API_KEY;
  if (!(opts.production ?? _IS_PRODUCTION) || !key) return false;
  const fetchFn = opts.fetchFn ?? fetch;
  let body: string;
  try {
    body = JSON.stringify({
      instanceId: report.instanceId,
      serverVersion: report.serverVersion,
      feedbackType: report.feedbackType,
      reporterEmail: report.userEmail,
      description: report.description,
      context: report.context ?? null,
      images: report.images.map((i) => ({
        filename: i.filename,
        mimeType: i.mimeType,
        content: i.content,
      })),
      reporter: {
        isGlobalAdmin: report.reporter.isGlobalAdmin,
        permissions: report.reporter.permissions,
        allScopes: report.reporter.allScopes,
        recentRequests: report.reporter.recentRequests ?? null,
      },
    });
  } catch (err) {
    console.error("[feedback_tracker] could not serialize the report:", err);
    return false;
  }
  const idempotencyKey = crypto.randomUUID();

  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    try {
      const res = await fetchFn(`${TRACKER_URL}/hooks/report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Internal-Key": key,
          "X-Idempotency-Key": idempotencyKey,
        },
        body,
        signal: AbortSignal.timeout(opts.timeoutMs ?? TRACKER_TIMEOUT_MS),
      });
      if (res.status === 200) {
        const answer = await res.json().catch(() => undefined) as
          | { accepted?: unknown; reason?: unknown }
          | undefined;
        if (answer?.accepted === true) return true;
        // A refusal is an answer, not a failure: asking again changes nothing.
        console.log(
          `[feedback_tracker] report not taken: ${
            typeof answer?.reason === "string"
              ? answer.reason.slice(0, 80)
              : "no reason given"
          }`,
        );
        return false;
      }
      await res.body?.cancel().catch(() => {});
      console.error(`[feedback_tracker] tracker answered ${res.status}`);
      // The request itself was wrong; the same request again is too.
      if (res.status < 500) return false;
    } catch (err) {
      console.error(
        `[feedback_tracker] tracker request failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
    const slow = Date.now() - started > (opts.fastFailureMs ?? FAST_FAILURE_MS);
    if (attempt === 2 || slow) return false;
    await delay(opts.retryAfterMs ?? TRACKER_RETRY_AFTER_MS);
  }
  return false;
}
