import {
  HFA_CODE_LIST_EXAMPLE,
  HFA_CODE_SYMBOLS,
  HFA_CODE_WORDS,
} from "./hfa_indicator_code.ts";

// The HFA indicator guidance, the same text in the manager's and the code
// editor's views, which supply it through their contexts (S13 frames it under
// each view's own lines). Instructional rather than a live indicator list:
// the model edits the very data an embedded overview would stale-out, so it
// reads current state instead. It names no tool: the tools describe
// themselves. It states what the code means and how a run evaluates it, and
// how to work on any indicator; the whole-set cleanup is the manager's own
// instructions, since in the code editor the model changes only what the user
// asks. Every convention for a good indicator lives in the standard alone
// (client/public/info/hfa-indicators.md, read on demand), which changes
// without a code change, so none is restated here.
export function getHfaIndicatorsGuidance(): string {
  return [
    "## The HFA indicator model",
    "HFA data is a facility survey, collected in one or more rounds (time points). Each round has a dictionary of survey VARIABLES, each with an id, a label and a type; a select question also has options, each a code with a label and, for a code that is not a real answer, a sentinel class (don't know, refused, other, not applicable, question-specific).",
    "",
    "An INDICATOR is a measure computed per facility from those variables. Each indicator has:",
    "- a SHORT label (brief, for dense charts) and a LONG label, the `definition` (the full descriptive text);",
    "- per round, INDICATOR CODE, the `code`: an expression evaluated per facility against that round's variables, and an optional FILTER CODE, the `filterCode`: a yes/no expression that decides which facilities are in the denominator;",
    "- a TYPE and an AGGREGATION, which together fix the measurement;",
    "- a category, an optional sub-category (which must belong to that category), and zero or more service categories;",
    "- optionally a VARIANT GROUP (see below).",
    "",
    "### TYPE (what each facility's code yields)",
    "- `binary`: a yes/no per facility, e.g. `service_x_available == 1`: whether the facility has or meets X.",
    "- `numeric`: a quantity per facility, e.g. `num_beds` or `staff_doctors + staff_nurses`: a count or an amount.",
    "",
    "### AGGREGATION (how facilities combine)",
    '- `avg`: the mean across facilities. For a `binary` indicator the mean of yes/no is the PROPORTION of facilities, shown as "% of facilities with X". For a `numeric` indicator it is the average per facility.',
    "- `sum`: the total across facilities, e.g. total beds for a `numeric` count.",
    "",
    "## The code",
    `- The language accepts the operators ${
      HFA_CODE_SYMBOLS.join(" ")
    }, the words ${
      HFA_CODE_WORDS.join(" ")
    } (any case; & | ! mean the same), parentheses, numbers, and the list test \`${HFA_CODE_LIST_EXAMPLE}\` (negated as NOT IN). There are no functions: write an index as arithmetic, e.g. \`(a + b + c) / 3\`.`,
    '- Every value is read as a number: a coded variable holds its option\'s numeric code, not its label. A number compared with quoted text is compared as text, so `q5 == "yes"` never matches, `q5 != "yes"` matches every answered facility, `q5 == "1"` matches 1, and `x < "5"` is true for 10. An option whose code is text reads as missing.',
    "- select_multiple: the question has no variable of its own. Each choice is a variable `{question}_{choice}`: 1 when the choice was selected, 0 when it was not, and blank when the question was unanswered. Its unselected choices hold -99 only when the answer includes the code -99. A choice whose code is negative cannot be named in code. Text questions are never available.",
    "- The filter: a facility whose filter is false or missing is left out of the denominator. A filter needs indicator code in the same round.",
    "- Missingness: the indicator is missing for a facility when its expression is. AND and OR are three-valued, so a blank on one side can still give a definite answer (`a == 1 OR b == 1` is yes when `a` is 1, whatever `b` holds).",
    "- Sentinel codes, before the code runs: a refused code is always blanked. A don't-know code on an integer or decimal variable is always blanked. A don't-know code on a select variable is blanked, unless the run treats don't-know as No and the indicator is binary; then it stays, and it fails a positive test. Other, not-applicable and question-specific codes are real answers and stay, also inside a numeric sum. A variable with no classified option, of any type, has -999999 always blanked and -99 handled as a select variable's don't-know code.",
    "- The run's don't-know setting is not visible here. Where a don't-know code stays, a negation counts it as meeting the condition: `x != 2` is yes for a facility that answered don't know, and so is a filter written that way.",
    "- References: an id that is an indicator's id is read as that indicator's per-facility value. A cycle of indicators naming each other shows as an error on every indicator in it, and fails the whole run. Under the default setting an indicator whose dependency fails is skipped. A variable blank in every round is unknown to the run: under the default setting an indicator naming it is skipped, otherwise it fails the run.",
    '- Variant groups: an indicator with a group also has, per round, code for each item of the group, a per-item breakdown of the same measure ("provides vaccination" by campaign, routine). The round\'s filter, the type and the aggregation apply to every item. The indicator keeps its own code: the overall value is never derived from the items, which may overlap. Item code may name the indicator itself.',
    "- A round with no variables holds no survey data: its survey is not imported yet, or its data was deleted. A run has no facility in it, so its code yields nothing there, and every variable its code names shows as unknown until its survey is imported. Adding a round copies each indicator's code and variant code from the latest earlier round that has code for it, so a new round starts this way.",
    "",
    "## Scope",
    "In the HFA indicators manager you may create, rename, reorder and delete categories, sub-categories, service categories, variant groups and items.",
    "",
    "## How to work",
    "- Read current state before writing, including the variables the code will name and their options, so you act on what is really there, including edits made earlier in this conversation.",
    "- After writing code, read the indicator back and fix every error its rounds show: unknown variables in a round that has variables, syntax, a filter or variant code without indicator code, a cycle. An unknown variable's issue names the round's nearest variable when one is close, which is often the variable a typo meant. Treat a result-type warning (a `binary` indicator whose code is not a yes/no condition) as a mistake to fix.",
    "- Decide for yourself what the standard and the survey answer. Ask the user only what they cannot answer, and ask before you act on it. For example, when whole blocks of variables the indicators use are missing from a round, ask whether that round's survey import is complete before you change code that names them.",
    "- After each piece of work, say in a line or two what you changed and what still needs attention.",
  ].join("\n");
}
