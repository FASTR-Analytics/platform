// Pins HFA indicator code as the expression language, its names lowercased,
// minus what HFA cannot use (calls, names the generator cannot bind, text
// outside a comparison), the rows a write refuses, the result type read off
// the root, the indicator id shape, the reserved ids, the generator's
// dependency analysis over the parsed code, and the nearest variable an
// unknown variable's issue names.
//
//   deno test -A server/tests/hfa_indicator_code_test.ts

import { assertEquals } from "@std/assert";
import {
  createSnippetAnalyser,
  foldHfaIndicatorCode,
  HFA_INDICATOR_ID_REGEX,
  hfaCodeResultType,
  type HfaCodeRow,
  type HfaIndicatorCode,
  hfaIndicatorCodeIdentifiers,
  isReservedHfaId,
  nearestHfaVariableId,
  parseHfaIndicatorCode,
  snippetProblems,
  unparseableHfaCode,
  validateHfaIndicatorCode,
} from "lib";

function error(source: string) {
  const parsed = parseHfaIndicatorCode(source);
  return parsed.ok ? undefined : parsed.error;
}

Deno.test("the code's identifiers come from the AST", () => {
  const parsed = parseHfaIndicatorCode(
    `a == 1 AND b IN (1, 2) OR NOT c > d AND e != "x"`,
  );
  assertEquals(parsed.ok && parsed.identifiers, ["a", "b", "c", "d", "e"]);
  assertEquals(hfaIndicatorCodeIdentifiers("(a + b + c) / 3"), ["a", "b", "c"]);
  assertEquals(hfaIndicatorCodeIdentifiers("a == "), []);
});

Deno.test("the parse lowercases every name, bare or bracketed, and the fold gives the text it reads", () => {
  const source = `Q1 == 1 AND [Sh_03] IN ("A")`;
  const parsed = parseHfaIndicatorCode(source);
  assertEquals(parsed.ok && parsed.identifiers, ["q1", "sh_03"]);
  assertEquals(foldHfaIndicatorCode(source), `q1 == 1 AND [sh_03] IN ("A")`);
});

Deno.test("code that tokenizes but does not parse is folded; code that does not tokenize is kept", () => {
  assertEquals(foldHfaIndicatorCode("Q1 == AND B"), "q1 == AND b");
  assertEquals(error("Q1 == AND B")?.kind, "missing_operand");
  for (const source of [`Q1 == "A`, "Q1 = 1", "Q1 % 2", "[Q1 == 1"]) {
    assertEquals(foldHfaIndicatorCode(source), source);
  }
});

Deno.test("an indicator id is lowercase", () => {
  assertEquals(HFA_INDICATOR_ID_REGEX.test("ind001"), true);
  assertEquals(HFA_INDICATOR_ID_REGEX.test("Ind001"), false);
});

Deno.test("a call is refused, including the calculated-indicator functions", () => {
  assertEquals(error("abs(a) > 1"), { kind: "call", name: "abs" });
  assertEquals(error("a == 1 & sum(b) > 0")?.kind, "unknown_function");
});

Deno.test("text is accepted only beside a comparison or in a list", () => {
  assertEquals(error(`sh_03 != "z"`), undefined);
  assertEquals(error(`sh_03 IN ("c", "d")`), undefined);
  assertEquals(error(`"a" + 1 > 0`), { kind: "text_operand", text: "a" });
  assertEquals(error(`NOT "a"`), { kind: "text_operand", text: "a" });
  assertEquals(error(`"a"`), { kind: "text_operand", text: "a" });
});

Deno.test("a bracketed name the generator cannot bind is refused", () => {
  assertEquals(error("[q_-99] == 1"), {
    kind: "unsupported_name",
    name: "q_-99",
  });
  assertEquals(error("[q_99] == 1"), undefined);
});

Deno.test("a syntax error keeps the parser's kind and position", () => {
  assertEquals(error("a = 1"), { kind: "single_equals", at: 2, token: "=" });
  assertEquals(error("a %in% c(1)"), {
    kind: "unexpected_char",
    at: 2,
    token: "%",
  });
});

Deno.test("a write refuses every non-blank row that does not parse", () => {
  const row = (
    field: HfaCodeRow["field"],
    code: string,
  ) => ({
    indicatorId: "ind001",
    timePoint: "2024",
    field,
    code,
  });
  assertEquals(
    unparseableHfaCode([
      row("code", "a == 1"),
      row("filterCode", "  "),
      row("filterCode", "a = 1"),
      row("variant:campaign", "abs(a) > 1"),
    ]),
    [
      {
        ...row("filterCode", "a = 1"),
        error: { kind: "single_equals", at: 2, token: "=" },
      },
      {
        ...row("variant:campaign", "abs(a) > 1"),
        error: { kind: "call", name: "abs" },
      },
    ],
  );
});

Deno.test("the result type is read off the root node", () => {
  const typeOf = (source: string) => {
    const parsed = parseHfaIndicatorCode(source);
    return parsed.ok ? hfaCodeResultType(parsed.node) : undefined;
  };
  assertEquals(typeOf("a == 1"), "boolean");
  assertEquals(typeOf("a AND b"), "boolean");
  assertEquals(typeOf("NOT a"), "boolean");
  assertEquals(typeOf("a IN (1, 2)"), "boolean");
  assertEquals(typeOf("(a == 1)"), "boolean");
  assertEquals(typeOf("a"), "numeric");
  assertEquals(typeOf("(a == 1) + (b == 1)"), "numeric");
  assertEquals(typeOf("-a"), "numeric");
  assertEquals(typeOf("3"), "numeric");
});

Deno.test("reserved ids: the language's words and functions, R's words, M10 columns", () => {
  for (const id of ["and", "or", "not", "in", "abs", "coalesce", "nullif"]) {
    assertEquals(isReservedHfaId(id), true, id);
  }
  for (
    const id of [
      "if",
      "else",
      "for",
      "while",
      "repeat",
      "function",
      "break",
      "next",
    ]
  ) {
    assertEquals(isReservedHfaId(id), true, id);
  }
  for (
    const id of [
      "variable_id",
      "value",
      "weight",
      "weight_final",
      "time_point",
      "facility_id",
      "admin_area_2",
      "x__status",
    ]
  ) {
    assertEquals(isReservedHfaId(id), true, id);
  }
  for (const id of ["c", "ifelse", "sum", "index", "q1", "true", "na"]) {
    assertEquals(isReservedHfaId(id), false, id);
  }
});

Deno.test("the analyser splits variables by code and filter, and reports problems", () => {
  const analyse = createSnippetAnalyser(
    new Set(["ind001"]),
    new Set(["a", "b"]),
  );
  const snippet = (code: string, filterCode?: string): HfaIndicatorCode => ({
    indicatorId: "ind002",
    timePoint: "2024",
    code,
    filterCode,
  });
  const ok = analyse(snippet("a == 1 AND ind001 == 1", "b > 0 AND z == 1"));
  assertEquals(ok.ok && ok.deps, {
    variableIds: ["a", "b"],
    codeVariableIds: ["a"],
    filterVariableIds: ["b"],
    dependencies: ["ind001"],
    unknownVariables: ["z"],
  });
  assertEquals(snippetProblems(ok), ["Unknown variables [z]"]);
  assertEquals(snippetProblems(analyse(snippet("a == 1", "sum(b) > 0"))), [
    "Filter does not parse: 'sum' is a function, and functions are not part of indicator code",
  ]);
  const same = snippet("a == 1");
  assertEquals(analyse(same) === analyse(same), true);
});

function unknownVariableTexts(code: string, variableIds: string[]) {
  return validateHfaIndicatorCode(code, new Set(variableIds), new Set())
    .issues.map((i) => i.text);
}

Deno.test("an unknown variable's issue names the round's nearest variable", () => {
  assertEquals(
    unknownVariableTexts("aup_05aa_m == 1", ["sup_05aa_m", "sup_06ab_m"]),
    [{
      en:
        "Variable 'aup_05aa_m' not found in this time point. Did you mean 'sup_05aa_m'?",
      fr:
        "Variable « aup_05aa_m » introuvable dans ce point temporel. Vouliez-vous dire « sup_05aa_m » ?",
      pt:
        "Variável 'aup_05aa_m' não encontrada neste ponto temporal. Quis dizer 'sup_05aa_m'?",
    }],
  );
});

Deno.test("an unknown variable's issue names none when no variable of the round is within 2 edits, or the round has none", () => {
  const plain = {
    en: "Variable 'serv_08a_1' not found in this time point",
    fr: "Variable « serv_08a_1 » introuvable dans ce point temporel",
    pt: "Variável 'serv_08a_1' não encontrada neste ponto temporal",
  };
  assertEquals(unknownVariableTexts("serv_08a_1 == 1", ["serv_09b_2"]), [
    plain,
  ]);
  assertEquals(unknownVariableTexts("serv_08a_1 == 1", []), [plain]);
});

Deno.test("the nearest variable is the fewest edits away, a swap of two adjacent characters one edit, at most 2, a tie going to the first id in alphabetical order", () => {
  assertEquals(
    nearestHfaVariableId("serv_08a_1", ["serv_09b_1"]),
    "serv_09b_1",
  );
  assertEquals(nearestHfaVariableId("serv_08a_1", ["serv_09b_2"]), undefined);
  assertEquals(nearestHfaVariableId("hr_sh_02", ["hr_sh_02_a"]), "hr_sh_02_a");
  assertEquals(nearestHfaVariableId("hr_sh_0", ["hr_sh_02_a"]), undefined);
  assertEquals(nearestHfaVariableId("sh_03", ["sh_01_c"]), undefined);
  assertEquals(
    nearestHfaVariableId("hs_01_c", ["hr_08_c", "sh_01_c"]),
    "sh_01_c",
  );
  assertEquals(
    nearestHfaVariableId("inf_03b_2", ["inf_03a_1", "inf_03b_1"]),
    "inf_03b_1",
  );
  assertEquals(
    nearestHfaVariableId("sup_05aa_x", [
      "sup_05aa_n",
      "sup_05ab_x",
      "sup_05aa_f",
    ]),
    "sup_05aa_f",
  );
  assertEquals(nearestHfaVariableId("q1", []), undefined);
});
