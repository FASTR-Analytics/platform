import { createSignal, type JSX } from "solid-js";
import {
  effectiveScheme,
  getEditorWrapper,
  type OpenEditorProps,
  type SchemePreference,
  setSchemePreference,
} from "panther";
import type { ListSort, SlideType } from "lib";

// ============================================================================
// Instance shell
// ============================================================================

// The rail's collapsed state. Collapsed by default: each frame page's heading
// bar names the page, so the labels are not needed to orient.
const storedNavCollapsed = localStorage.getItem("navCollapsed");
export const [navCollapsed, setNavCollapsedInternal] = createSignal<boolean>(
  storedNavCollapsed !== "false",
);
export function setNavCollapsed(collapsed: boolean) {
  localStorage.setItem("navCollapsed", String(collapsed));
  setNavCollapsedInternal(collapsed);
}

// Debug: the copilot's wire, for a tester or an agent. On when localStorage
// holds "1" under this key at page load: each new user bubble shows the exact
// text sent to the model, context block included, and `window.__copilot`
// exposes every request the chat sent and what the next one would carry
// (components/instance/copilot/debug_api.ts). Read once: set it, then reload.
export const AI_DEBUG_KEY = "fastr:ai-debug";
function readAiDebug(): boolean {
  try {
    return localStorage.getItem(AI_DEBUG_KEY) === "1";
  } catch {
    return false;
  }
}
export const AI_DEBUG = readAiDebug();

// The shell's one full-page wrapper. `ShellEditorWrapper` wraps the whole
// frame (header, rail and tab page), so a view opened through
// `openShellEditor` covers all of it and its Back is the only way out; the
// rail cannot switch tabs under an open editor. Module level so the frame
// pages that open views share the instance the shell renders; recreated on
// each shell mount so a same-tab user switch without a reload cannot
// resurface the previous user's open view.
let shellEditor = getEditorWrapper();
export function openShellEditor<TProps, TReturn>(
  v: OpenEditorProps<TProps, TReturn>,
): Promise<TReturn | undefined> {
  return shellEditor.openEditor(v);
}
export function ShellEditorWrapper(p: { children: JSX.Element }) {
  shellEditor = getEditorWrapper();
  return shellEditor.EditorWrapper(p);
}

// ============================================================================
// Products page
// ============================================================================

// The deep-link parameter: `?product=<id>` opens that product's editor over
// the Products page. Named here so the page and the tour catalogue spell it
// the same way.
export const _PRODUCT_QUERY_PARAM = "product";

// The reports and decks this user created since the page loaded. Leaving one
// of them while it still holds nothing offers to delete it (the made-it-by-
// accident case); an older empty one never asks. Read once, on leaving, so
// not a signal.
const productsCreatedThisVisit = new Set<string>();
export function markProductCreatedThisVisit(productId: string) {
  productsCreatedThisVisit.add(productId);
}
export function wasProductCreatedThisVisit(productId: string): boolean {
  return productsCreatedThisVisit.has(productId);
}

// The product explorer's open folders.
function readStoredIds(key: string): ReadonlySet<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [],
    );
  } catch {
    return new Set();
  }
}
export const [productsExpandedFolders, setProductsExpandedFoldersInternal] =
  createSignal<ReadonlySet<string>>(readStoredIds("productsExpandedFolders"));
export function setProductsExpandedFolders(folderIds: ReadonlySet<string>) {
  localStorage.setItem(
    "productsExpandedFolders",
    JSON.stringify([...folderIds]),
  );
  setProductsExpandedFoldersInternal(folderIds);
}

// The explorer's General row, open unless the user closed it. Not an id in
// the set above: General is not a folder, and open by default means the
// absence of a stored value has to read as open.
export const [productsGeneralClosed, setProductsGeneralClosedInternal] =
  createSignal<boolean>(
    localStorage.getItem("productsGeneralClosed") === "true",
  );
export function setProductsGeneralClosed(closed: boolean) {
  localStorage.setItem("productsGeneralClosed", String(closed));
  setProductsGeneralClosedInternal(closed);
}

// Set by the list's clickable Name and Last updated headers.
function readStoredProductsSort(): ListSort {
  const fallback: ListSort = { mode: "recent", direction: "desc" };
  try {
    const parsed = JSON.parse(localStorage.getItem("productsSort") ?? "");
    return (parsed.mode === "name" || parsed.mode === "recent") &&
        (parsed.direction === "asc" || parsed.direction === "desc")
      ? { mode: parsed.mode, direction: parsed.direction }
      : fallback;
  } catch {
    return fallback;
  }
}
export const [productsSort, setProductsSortInternal] = createSignal<ListSort>(
  readStoredProductsSort(),
);
export function setProductsSort(sort: ListSort) {
  localStorage.setItem("productsSort", JSON.stringify(sort));
  setProductsSortInternal(sort);
}

// The FASTR report editor's outline sidebar (Google Docs' document outline),
// open unless the user closed it.
export const [reportOutlineClosed, setReportOutlineClosedInternal] =
  createSignal<boolean>(localStorage.getItem("reportOutlineClosed") === "true");
export function setReportOutlineClosed(closed: boolean) {
  localStorage.setItem("reportOutlineClosed", String(closed));
  setReportOutlineClosedInternal(closed);
}

// ============================================================================
// Data pages
// ============================================================================

// The HFA indicator code editor's variables pane, open unless the user closed
// it, and then closed in every editor until they open it again.
export const [hfaVariablesPaneClosed, setHfaVariablesPaneClosedInternal] =
  createSignal<boolean>(
    localStorage.getItem("hfaVariablesPaneClosed") === "true",
  );
export function setHfaVariablesPaneClosed(closed: boolean) {
  localStorage.setItem("hfaVariablesPaneClosed", String(closed));
  setHfaVariablesPaneClosedInternal(closed);
}

// ============================================================================
// Appearance
// ============================================================================

// Tri-state scheme preference on panther's data-scheme contract: "system"
// follows the OS, "light"/"dark" pin. Legacy migration: the old boolean
// "darkMode" key maps true -> "dark", explicit false -> "light"; users who
// never touched the old toggle (no key) get "system".
const storedScheme = localStorage.getItem("scheme");
const legacyDarkMode = localStorage.getItem("darkMode");
const initialScheme: SchemePreference = storedScheme === "system" ||
    storedScheme === "light" ||
    storedScheme === "dark"
  ? storedScheme
  : legacyDarkMode === "true"
  ? "dark"
  : legacyDarkMode === "false"
  ? "light"
  : "system";

export const [schemePref, setSchemePrefInternal] = createSignal<
  SchemePreference
>(initialScheme);

export function setScheme(pref: SchemePreference) {
  localStorage.setItem("scheme", pref);
  setSchemePrefInternal(pref);
  setSchemePreference(pref);
}

// Resolved scheme as rendered, for JS consumers (CM highlight extensions,
// diff tints, Clerk appearance). Reactive through panther's signal.
export const darkMode = () => effectiveScheme() === "dark";

// Applied at module scope so the stored scheme is on <html> before first paint
setSchemePreference(initialScheme);

// ============================================================================
// Chart/Viz Display Settings
// ============================================================================

export const [fitWithin, setFitWithin] = createSignal<
  "fit-within" | "fit-width"
>("fit-within");

// ============================================================================
// AI Settings
// ============================================================================

// Closed until the user opens it, and then open until they close it: the
// panel's state outlives the page load, per browser. It starts closed so a
// new user meets the chat through the "Ask AI" button, which pulses until
// first used and which the AI tour's first step asks them to click
// (onboarding/ai_nudge.ts, onboarding/tours.ts).
const SHOW_AI_KEY = "showAi";
function readStoredShowAi(): boolean {
  try {
    return localStorage.getItem(SHOW_AI_KEY) === "true";
  } catch {
    return false;
  }
}
export const [showAi, setShowAiInternal] = createSignal<boolean>(
  readStoredShowAi(),
);
export function setShowAi(open: boolean) {
  try {
    localStorage.setItem(SHOW_AI_KEY, String(open));
  } catch {
    // Storage unavailable: the choice lasts the page.
  }
  setShowAiInternal(open);
}

// Where the AI opener sits on the window's right edge: its distance from the
// bottom, in px. The user drags it up and down; the spot is kept per browser.
const AI_OPENER_BOTTOM_KEY = "aiOpenerBottom";
const AI_OPENER_BOTTOM_DEFAULT = 80;
function readStoredAiOpenerBottom(): number {
  try {
    const v = Number(localStorage.getItem(AI_OPENER_BOTTOM_KEY));
    return Number.isFinite(v) && v > 0 ? v : AI_OPENER_BOTTOM_DEFAULT;
  } catch {
    return AI_OPENER_BOTTOM_DEFAULT;
  }
}
export const [aiOpenerBottom, setAiOpenerBottomInternal] = createSignal<
  number
>(readStoredAiOpenerBottom());
// `persist` false while the drag runs, true once, where it is let go.
export function setAiOpenerBottom(px: number, persist: boolean) {
  setAiOpenerBottomInternal(px);
  if (!persist) return;
  try {
    localStorage.setItem(AI_OPENER_BOTTOM_KEY, String(Math.round(px)));
  } catch {
    // Storage unavailable: the spot lasts the page.
  }
}

// ============================================================================
// Visualization editor
// ============================================================================

// How many visualization editors are open for editing. The editor opens over
// a slide or a report without changing the copilot's view id, so this count
// is what the tour manager's page predicate reads (onboarding/index.ts).
export const [openVisualizationEditors, setOpenVisualizationEditors] =
  createSignal(0);

// ============================================================================
// Slide/Report Editor State
// ============================================================================

export const [headerOrContent, setHeaderOrContent] = createSignal<
  "slideHeader" | "content"
>("content");

export const [policyHeaderOrContent, setPolicyHeaderOrContent] = createSignal<
  "policyHeaderFooter" | "content"
>("content");

// ============================================================================
// Editor-open requests
// ============================================================================

// Request signal for opening a product editor from outside the Products page
// (the tour catalogue modal, a deep link). The opener lives in a private
// closure inside the page, and an inactive page is unmounted, so the request
// must persist until the page mounts and consumes it. The page clears the
// signal BEFORE calling its opener (the editor promise only resolves when the
// editor closes).
export type PendingEditorOpen = { productId: string };
export const [pendingEditorOpen, setPendingEditorOpen] = createSignal<
  PendingEditorOpen | null
>(null);

// Second level of the same pattern: set alongside a pending open by the tour
// catalogue's slide-tour replays, consumed by the deck editor once its slides
// have loaded: it opens the first slide of this type.
export const [pendingSlideOpen, setPendingSlideOpen] = createSignal<
  SlideType | null
>(null);

// The same second level for the visualization editor tour's replay: set
// alongside a pending open of a report, consumed by the report editor once it
// has loaded: it opens the report's first visualization in the editor.
export const [pendingVisualizationOpen, setPendingVisualizationOpen] =
  createSignal(false);

// The same pattern for the full-page views a tab opens over itself, which a
// tour replay has to reach: module defaults (from the Results tab), the HFA
// indicators manager and its first indicator's code editor (from the Data
// tab), and Teams (from the Users tab). The tab consumes the request by opening the view; the view itself
// clears it once its copilot view is set, so the manager's replay wait
// (onboarding/index.ts) never sees the request gone before the page is
// active. A request the tab cannot honour (no indicators to open) is cleared
// by whoever finds that out, which drops the replay.
export type PendingSubPageOpen =
  | "module_defaults"
  | "hfa_indicators"
  | "hfa_indicator_editor"
  | "teams";
export const [pendingSubPageOpen, setPendingSubPageOpen] = createSignal<
  PendingSubPageOpen | null
>(null);

// Top level of the chain: a tour replay requested from the catalogue modal,
// armed AFTER the entry's navigate() has switched tab and requested any
// product open (the manager's effect runs synchronously on this write, so
// arming first would find the page inactive). The manager starts the tour
// once the tour's own page is active. `productId` is the product the tour's
// page lives in: the manager drops the replay when T1 is ready and no longer
// holds it (a dead id), the same rule the Products page applies to the open
// request itself. A replay with no product is dropped as soon as its page is
// not active: a tab switch is synchronous, and the catalogue cannot be opened
// while a full-page view covers the shell.
// `subPage` is the full-page view the tour lives in, when that is not a tab
// page: the replay waits while that open request (pendingSubPageOpen) is
// still outstanding, and is dropped once it is gone with the page inactive.
export type PendingTourReplay = {
  tourId: string;
  productId?: string;
  subPage?: PendingSubPageOpen;
};
export const [pendingTourReplay, setPendingTourReplay] = createSignal<
  PendingTourReplay | null
>(null);
