import { assert, assertEquals } from "@std/assert";
import {
  type FeedbackReport,
  submitFeedbackReport,
} from "../utils/feedback_tracker.ts";
import {
  _feedbackTranslateInternals as T,
  translationSection,
} from "../utils/feedback_translate.ts";

const REPORT: FeedbackReport = {
  feedbackType: "bug",
  description: "Folder won't delete",
  context: "Projects",
  userEmail: "user@example.org",
  instanceId: "testing",
  serverVersion: "2.9.3",
  images: [{ content: "aGk=", filename: "shot.png", mimeType: "image/png" }],
  reporter: {
    isGlobalAdmin: false,
    permissions: ["can_view_data"],
    allScopes: false,
    recentRequests: undefined,
  },
};

type Call = { url: string; headers: Headers; body: string };

function fakeFetch(calls: Call[], answers: (() => Response)[]): typeof fetch {
  return ((input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      headers: new Headers(init?.headers),
      body: String(init?.body),
    });
    const next = answers[calls.length - 1];
    try {
      return Promise.resolve(next());
    } catch (err) {
      return Promise.reject(err);
    }
  }) as typeof fetch;
}

const taken = () => Response.json({ accepted: true });
const LIVE = { key: "k", production: true, retryAfterMs: 1 };

Deno.test("feedback tracker: a report the tracker takes is handed over once", async () => {
  const calls: Call[] = [];
  const ok = await submitFeedbackReport(REPORT, {
    ...LIVE,
    fetchFn: fakeFetch(calls, [taken]),
  });
  assertEquals(ok, true);
  assertEquals(calls.length, 1);
  assertEquals(
    calls[0].url,
    "https://tickets.fastr-analytics.org/hooks/report",
  );
  assertEquals(calls[0].headers.get("x-internal-key"), "k");
  assertEquals(calls[0].headers.get("content-type"), "application/json");
  assert(calls[0].headers.get("x-idempotency-key"));
  assertEquals(JSON.parse(calls[0].body), {
    instanceId: "testing",
    serverVersion: "2.9.3",
    feedbackType: "bug",
    reporterEmail: "user@example.org",
    description: "Folder won't delete",
    context: "Projects",
    images: [{ filename: "shot.png", mimeType: "image/png", content: "aGk=" }],
    reporter: {
      isGlobalAdmin: false,
      permissions: ["can_view_data"],
      allScopes: false,
      // An unreadable log is sent as null, not dropped.
      recentRequests: null,
    },
  });
});

Deno.test("feedback tracker: a fast failure is retried once with the same key", async () => {
  const calls: Call[] = [];
  const ok = await submitFeedbackReport(REPORT, {
    ...LIVE,
    fetchFn: fakeFetch(calls, [
      () => new Response("restarting", { status: 502 }),
      taken,
    ]),
  });
  assertEquals(ok, true);
  assertEquals(calls.length, 2);
  assertEquals(
    calls[0].headers.get("x-idempotency-key"),
    calls[1].headers.get("x-idempotency-key"),
  );
  assertEquals(calls[0].body, calls[1].body);

  // Down twice: the route emails support itself.
  for (
    const answers of [
      [() => {
        throw new Error("network");
      }, () => new Response("down", { status: 503 })],
      [
        () => new Response("down", { status: 500 }),
        () => new Response("not json", { status: 200 }),
      ],
    ]
  ) {
    calls.length = 0;
    const none = await submitFeedbackReport(REPORT, {
      ...LIVE,
      fetchFn: fakeFetch(calls, answers),
    });
    assertEquals(none, false);
    assertEquals(calls.length, 2, "one retry, then give up");
  }
});

Deno.test("feedback tracker: a refusal, a bad request and a slow failure are not retried", async () => {
  const cases: [string, () => Response][] = [
    ["refused", () => Response.json({ accepted: false, reason: "queue_full" })],
    ["no flag", () => Response.json({ ticket: "T-1" })],
    ["unauthorized", () => new Response("no", { status: 401 })],
    ["too large", () => new Response("no", { status: 413 })],
    // Only a 200 counts, even when the body says accepted.
    ["created", () => Response.json({ accepted: true }, { status: 201 })],
  ];
  for (const [name, answer] of cases) {
    const calls: Call[] = [];
    const ok = await submitFeedbackReport(REPORT, {
      ...LIVE,
      fetchFn: fakeFetch(calls, [answer, taken]),
    });
    assertEquals(ok, false, name);
    assertEquals(calls.length, 1, name);
  }

  // The reporter is waiting on the form: a failure that already took long is
  // not followed by a second wait.
  const calls: Call[] = [];
  const slow = await submitFeedbackReport(REPORT, {
    ...LIVE,
    fastFailureMs: -1,
    fetchFn: fakeFetch(calls, [
      () => new Response("down", { status: 502 }),
      taken,
    ]),
  });
  assertEquals(slow, false);
  assertEquals(calls.length, 1);
});

Deno.test("feedback tracker: only a deployed instance with a key hands reports over", async () => {
  const calls: Call[] = [];
  const fetchFn = fakeFetch(calls, [taken, taken]);
  assertEquals(
    await submitFeedbackReport(REPORT, {
      key: "k",
      production: false,
      fetchFn,
    }),
    false,
  );
  assertEquals(
    await submitFeedbackReport(REPORT, { key: "", production: true, fetchFn }),
    false,
  );
  assertEquals(calls.length, 0);
});

Deno.test("feedback translate: plainly English reports skip translation", () => {
  assert(T.looksEnglish("I cannot export the chart to PDF, it shows an error"));
  assert(T.looksEnglish("When I open the deck it doesn’t load the figures"));
  assert(
    !T.looksEnglish(
      "Je ne peux pas exporter le graphique en PDF, il affiche une erreur",
    ),
  );
  assert(
    !T.looksEnglish("Não consigo abrir o relatório depois da atualização"),
  );
  assert(!T.looksEnglish("Botón de exportar no funciona en la página"));
  // Too short to judge: the model decides.
  assert(!T.looksEnglish("Export broken"));
});

Deno.test("feedback translate: translation answer parsing", () => {
  assertEquals(
    T.parseTranslation(
      JSON.stringify({
        is_english: false,
        language: "French",
        english: " I can't export. ",
      }),
    ),
    { language: "French", english: "I can't export." },
  );
  assertEquals(
    T.parseTranslation(
      JSON.stringify({ is_english: true, language: "", english: "" }),
    ),
    undefined,
  );
  assertEquals(
    T.parseTranslation(
      JSON.stringify({ is_english: false, language: "", english: "Hi" }),
    ),
    { language: "another language", english: "Hi" },
  );
  assertEquals(
    T.parseTranslation(
      JSON.stringify({ is_english: false, language: "French", english: "" }),
    ),
    undefined,
  );
  assertEquals(T.parseTranslation("not json"), undefined);
  assertEquals(T.parseTranslation(undefined), undefined);
});

Deno.test("feedback translate: the translation block is escaped", () => {
  const section = translationSection({
    language: "French",
    english: "The <b>export</b> button does nothing.",
  });
  assert(
    section.plainText.startsWith(
      "English translation (automatic, from French):",
    ),
  );
  assert(!section.html.includes("<b>"), section.html);
  assert(section.html.includes("&lt;b&gt;export&lt;/b&gt;"), section.html);
});
