import { REFERENCE_DOCS, type ReferenceDocEntry } from "lib";

// SPA-only reference documents: recipes that presuppose the copilot's
// authoring tools (reports, slides). Same file convention as the shared
// catalog (lib/ai_tools/reference_catalog.ts): the markdown lives in
// client/public/info/.
const CLIENT_REFERENCE_DOCS: ReferenceDocEntry[] = [
  {
    id: "iceh-equity-profile",
    title: "ICEH equity profile report recipe",
    description:
      "Step-by-step recipe for building an ICEH/Countdown equity profile as a report from the results package's ICEH survey data.",
    readWhen: "when asked to create an ICEH equity profile",
    dataset: "iceh",
  },
  // The standard for a clean HFA indicator set, written for the people who
  // maintain it as well as for the model: the one statement of it.
  {
    id: "hfa-indicators",
    title: "HFA indicator sets: goals and conventions",
    description:
      "What a clean HFA indicator set is: labels, code conventions, families of related indicators, index indicators, using every survey variable, survey rounds, and what needs a closer look by a person.",
    readWhen: "before creating, changing or reviewing HFA indicators",
    dataset: "hfa",
  },
  // The app's menus, buttons and dropdowns, area by area and task by task,
  // each label in en/fr/pt: for a user who asks how to do something
  // themselves. Written from the UI code (the report editor in
  // report-forge/ui/screen/toolbar.tsx and the platform's report.tsx, the
  // deck in products/slide_deck/, the rest in client/src/components/); a
  // renamed or moved control is changed in its guide too.
  {
    id: "how-to-reports",
    title: "Doing it yourself in a report",
    description:
      "Where every control of the report editor is (the File, Widgets, Figures and Page menus, the toolbar, what appears when a chart, table or widget is selected, right-click menus, dialogs), task by task, with each label in English, French and Portuguese.",
    readWhen:
      "when the user asks how to do something themselves in a report (which menu, button or dropdown to use)",
  },
  {
    id: "how-to-slide-decks",
    title: "Doing it yourself in a slide deck",
    description:
      "Where every control of the slide deck editor is (Add slide, the File, Deck, Slide, Insert and Split panel menus, the toolbar, the slide rail, right-click menus, present, download, share, history), task by task, with each label in English, French and Portuguese.",
    readWhen:
      "when the user asks how to do something themselves in a slide deck (which menu, button or dropdown to use)",
  },
  {
    id: "how-to-getting-around",
    title: "Doing it yourself: getting around the app",
    description:
      "Finding your way round the app (its pages and how to reach each), your own profile, language, email and appearance (light or dark), help and guided tours, and the AI panel itself (conversations, attachments, the prompt library, accepting or declining its changes), with each label in English, French and Portuguese.",
    readWhen:
      "when the user asks how to find a page, change their own account settings or language, or use the AI panel",
  },
  {
    id: "how-to-products",
    title: "Doing it yourself: products and folders",
    description:
      "The Products page task by task: creating slide decks, reports and saved visualizations, folders, finding, sorting and opening products, copying, moving, deleting, sharing access, changing a product's results package and scope, and version history, with each label in English, French and Portuguese.",
    readWhen:
      "when the user asks how to create, find, organise, copy, share or delete a slide deck, report or saved visualization, or about folders",
  },
  {
    id: "how-to-visualization-editor",
    title: "Doing it yourself: the visualization editor",
    description:
      "The chart editor used from decks, reports, saved visualizations and the results package pages: the Data, Presentation and Text tabs field by field, inserting a new or existing visualization, downloading, and keeping or discarding changes, with each label in English, French and Portuguese.",
    readWhen:
      "when the user asks how to change a chart themselves (its data, filters, type, colours, labels or titles) or how to insert one",
  },
  {
    id: "how-to-results-and-explore",
    title: "Doing it yourself: results packages, Explore and scopes",
    description:
      "Results packages (creating one, its modules, settings, status and files), Explore (browsing a package's charts and using them), and scopes (what they are, creating and editing them), with each label in English, French and Portuguese.",
    readWhen:
      "when the user asks how to create or use a results package, run or configure modules, use Explore, or set up scopes",
  },
  {
    id: "how-to-data",
    title: "Doing it yourself: data and assets",
    description:
      "The Data pages (facility registry, maps, admin area labels, HMIS indicators and data imports, population, HFA time points, weights, indicators and data, ICEH data) and the Assets page, import by import, with each label in English, French and Portuguese.",
    readWhen:
      "when the user asks how to import, check or delete data, set up facilities, maps or indicators, or upload files and images",
  },
  {
    id: "how-to-users-and-teams",
    title: "Doing it yourself: users and teams",
    description:
      "Adding and managing users, their permissions and scope access, bulk changes, and teams, with what each permission means and each label in English, French and Portuguese.",
    readWhen:
      "when the user asks how to add or manage users, permissions, scope access or teams",
  },
];

export const SPA_REFERENCE_DOCS: ReferenceDocEntry[] = [
  ...REFERENCE_DOCS,
  ...CLIENT_REFERENCE_DOCS,
];
