# HFA indicator sets: goals and conventions

## Purpose

This document describes what a good set of health facility assessment (HFA) indicators in FASTR looks like, and how to build one from a survey. It is the shared standard for the people who write and check indicators, and for the AI that helps them.

- People use it to write new indicators, to review existing ones, and to decide when a set is finished.
- The FASTR app's AI assistant reads this document when it works on HFA indicators. The app's own instructions to the AI, such as which actions it may take in the app, are kept separate. This document can therefore change without any change to the app's code.
- Examples are taken from the Nigeria indicator set in FASTR. Names such as `fin_01a_a` are the survey's variable names.

## Background: surveys, rounds and variables

An HFA is a survey of health facilities. A country may run it more than once, and each run is a round. The app calls a round a time point.

Each round has a dictionary of variables. A variable is one survey question, or one part of a question, with a name such as `inf_01` or `hr_09_c`. Each variable has:

- a label, which is the question text;
- a type: a choice from a list (select one or select multiple), a whole number, a decimal number, or text;
- for a choice question, its answer options, each an answer code (a number) with a label.

Some answer codes are not real answers. They mean "don't know", "refused", "other", "not applicable", or something specific to one question. The app calls these special codes. They need care, because counting "don't know" as yes or as no changes the result.

A select multiple question, such as "sources of funding", has no variable of its own. Each option becomes a variable of its own. For example, `fin_01a_a` is 1 when the facility chose option a and 0 when it did not. It is blank when the question was not answered. Text answers cannot be used in indicators.

## What an indicator is

An indicator is one measure, worked out for each facility from its answers and then combined across facilities.

| Part | What it is | Example |
| --- | --- | --- |
| Long label | The full description of what is measured | number of female doctors |
| Short label | Optional. A brief name for crowded charts | Female doctors |
| Code | A formula for each round that gives each facility's value | `hr_02a` |
| Filter | Optional. A yes/no formula that decides which facilities are counted | `hr_02a <= hr_02` (female doctors are no more than all doctors) |
| Type | Yes/no (binary) or a number (numeric) | numeric |
| Aggregation | How facilities are combined: average or total | average |
| Category and sub-category | Where the indicator sits in the list | human resources |
| Service categories | Optional. The health services it relates to, one or more | |
| Variant group | Optional. A breakdown of one indicator by item, each item with its own code | "Childhood vaccinations: delivery", broken down by mobile strategy, fixed strategy, and mobile and fixed strategy |

Most indicators are yes/no with average. The result is then the percentage of facilities where the condition holds. A numeric indicator with average gives the average per facility, and with total it gives the sum over all facilities.

The app adds the measurement wording, such as "% of facilities" or "average across facilities", when it shows an indicator. Labels never include it.

## What a clean indicator set looks like

A clean set measures what each label says, makes full use of the survey, and treats similar questions the same way. In detail:

1. **Correct.** Each indicator's code measures exactly what its long label says. A condition such as "among facilities that offer the service" goes in the filter.
2. **Complete.** Every question a round asks that can support a useful measure has an indicator, unless there is a reason to leave it out. See "Making the most of the data". An indicator stays in the set even when no round asks its question. Its code, filter and variant code are then blank in every round.
3. **Consistent within families.** Indicators built from the same question, or from the same kind of question, share their label wording, code pattern, filter, type, aggregation and category.
4. **Consistent across rounds.** The code is the same in every round, unless the question itself changed.
5. **Careful with special codes.** "Don't know", "refused" and "not applicable" answers never count as yes.
6. **Clearly labelled.** Labels are plain and specific, and contain no measurement wording.
7. **Fully categorised.** Every indicator has a category, and a sub-category where its category has them.
8. **Free of errors.** No indicator's code, filter or variant code for a round names a variable that is missing from that round: where the question is missing, all three are blank for that round. No indicator depends on itself through other indicators.
9. **In order.** Each category's indicators are together, and the categories follow the order set in the app's category list. Each sub-category's indicators are together within their category. The indicators of a family are next to each other in the list.

## Labels

The long label is the definition readers rely on. The short label is optional and only used where space is tight.

- Write the long label as the condition or the quantity measured: "improved water source available", "number of female doctors".
- Leave out "percentage of facilities", "% of", "average number of" and similar wording. The app adds it from the type and the aggregation.
- Give members of a family the same opening words, so that only the item differs: "medication available: oral rehydration solutions", "medication available: zinc sulfate".
- When a filter limits the facilities counted, say so in the label. For example: "beds completely or mostly full in the last 7 days (facilities not calculating occupancy rate)".
- Give the unit of a numeric indicator. Examples: "bed occupancy rate in the last 7 days, excluding delivery beds (%)" and "duration of shock with largest impact on health services (months)".

## Writing indicator code

Code is a short formula in the app's own language. It names variables, compares them with answer codes, and joins conditions with AND, OR and NOT. In this section, "code" means this formula, "variable name" means a name such as `inf_19`, and "answer code" means the number recorded for an answer.

- **Compare with answer codes.** Write `inf_19 == 1` (the answer is 1), never a quoted label such as `inf_19 == "yes"`. The app reads every answer as its answer code, so a comparison with the label text does not work.
- **Test for yes directly.** Write `x == 1` (x is 1, the yes code). Where two codes both mean yes, write `x IN (1, 2)` (x is 1 or 2). Never write `x != 2` (x is not 2, the no code): that test can let a "don't know" answer count as yes. The same applies to filters.
- **Put "among" conditions in the filter.** For example, "vehicle available, in working order, with fuel and driver", among facilities that have a vehicle, has code `inf_07d == 1` and filter `inf_07 == 1`.
- **Use the filter to drop impossible answers.** "Number of female doctors" keeps only facilities where female doctors do not outnumber all doctors: filter `hr_02a <= hr_02` (female doctors are no more than all doctors).
- **Expect blanks.** A facility with a blank answer is left out of the indicator, unless the formula gives a result without that answer. For example, `a == 1 OR b == 1` is yes when a is 1, even if b is blank.
- **Use arithmetic for numbers.** A duration in years and months becomes months with `sh_04a_y * 12 + sh_04a_m` (years times 12, plus months).
- **Name other indicators where it helps.** An indicator's code can name another indicator by its id, such as `ind118`, and use that indicator's value for the facility. This is how index indicators are built. An indicator must never depend on itself, for example when A names B and B names A.

Agreement questions in the existing set count codes 1 and 2 as yes. For example, "agree financing is a challenge for facility" has the code `fin_ch_01a IN (1, 2)`. Codes 1 and 2 are assumed to be "strongly agree" and "agree".

## Families of related indicators

Most indicators belong to a family: a group of separate indicators built the same way from one question or from a block of similar questions. In the Nigeria set, 289 of the 475 indicators have labels in this form: a family's opening words, a colon, then the item.

| Family (opening words of the label) | Variable names start with | Indicators |
| --- | --- | --- |
| medication available | `sup_05aa_` | 30 |
| providers have received training in the last two years | `hr_09_` | 20 |
| exempt from paying user fees | `fin_05_` | 14 |
| patients charged for service | `fin_05b_` | 12 |
| staffing difficulties encountered in the last three months | `hr_08_` | 11 |
| funding source (excluding salaries and in-kind resources) | `fin_01a_` | 10 |
| share of total funding from source (%) | `fin_01b_` | 9 |

Members of a family should match in every respect but the item:

- the same opening words in the label, and the same way of naming the item;
- the same code pattern, for example `fin_01a_b == 1`, `fin_01a_c == 1`;
- the same filter, adjusted only for the item's own variables;
- the same type, aggregation, category and sub-category.

When one member differs from the rest of its family, treat the difference as a mistake unless its label or the survey explains it. A new indicator for an unused item copies its family exactly.

Some families come in pairs. For example, "funding source" (yes/no for each source) is paired with "share of total funding from source (%)" (a number for each source). An item in one of the pair should normally be in the other.

A family is not the same as a variant group. A family is several separate indicators. A variant group belongs to one indicator and breaks its result down by item, as "Childhood vaccinations: delivery" is broken down by delivery strategy.

## Index indicators

An index indicator combines several indicators into one summary measure for each facility. The Nigeria set has none yet, so this section sets out how they should be built. A yes/no indicator has the value 1 for yes and 0 for no, so adding yes/no indicators together counts the items a facility has.

| Form | Question it answers | Code | Type and aggregation |
| --- | --- | --- | --- |
| All items | Does the facility have every item? | `ind118 == 1 AND ind124 == 1 AND ind130 == 1` | yes/no, average: % of facilities with all items |
| Score | What share of the items does the facility have? | `(ind118 + ind124 + ind130) / 3` | numeric, average: average score per facility |

- Build an index from existing indicators, named by their ids, not from the raw variables. A fix to an item then carries into the index.
- Take the items from one area, such as basic equipment or essential medicines.
- Name the area and the form in the long label: "all basic equipment items available", "basic equipment score (share of items available)".
- Blanks behave differently in the two forms. In the score form, a facility with any blank item is blank. In the all-items form, a facility where any item is no gets no, even if other items are blank.

## Making the most of the data

Every variable in the survey should be used in at least one indicator, in its code or its filter, or have a reason not to be. Check each unused variable against the two lists below.

Add an indicator for an unused variable when it is:

- an item of a family that already has indicators, such as a medicine missing from "medication available";
- the partner of an existing indicator in a paired family. For example, a funding source may have a "share of total funding" indicator but no "funding source" indicator;
- a yes/no or numeric question in the same block as questions that already have indicators.

A new indicator copies the most similar existing indicator exactly: the label's opening words, the code pattern, the filter, the type, the aggregation and the category. When a variable has no similar indicator to copy, do not invent a new pattern. List it for a person to decide.

Leave a variable unused when it:

- describes the interview rather than the facility: facility and interview id numbers, dates, names, GPS position, consent, interviewer details;
- holds text, including the "other, please specify" text of a choice question;
- repeats what an existing indicator already measures.

A question that decides whether later questions are asked, such as "does the facility have a vehicle", is usually the filter for indicators built from those later questions. It is often a useful indicator in its own right too.

Before adding an indicator for an unused variable, check whether an existing indicator was meant to use it but names it wrongly, for example with a misspelt name. When code names a variable that is not in the round, the app says so and, when a similar name is in the round, asks "Did you mean" that name. If an existing indicator was meant to use the variable, fix its code instead of adding a new indicator.

## Survey rounds

An indicator uses the same code in every round, unless the question changed between rounds.

- A question has changed when its label, its answer options or its answer codes differ between rounds. Only then should that round's code differ.
- When a variable's name changed but the question did not, that round's code uses the new name and is otherwise the same.
- When a question is missing from a round, leave that round's code, filter and variant code blank. Use a different question only if it asks the same thing. See "Indicators a round cannot support".
- When a new round is added, the app puts it at the end of the list of rounds and copies each indicator's code, filter and variant code from the last round in that list that has code for the indicator. Check those copies against the new round's variables.

## Indicators a round cannot support

The same indicator set is used for every round. A round cannot support an indicator when it leaves out the question the indicator is built from, for example because the country shortened the survey for that round or never asked that question.

- Never delete an indicator because a round cannot support it. A later round may ask the question.
- Keep its labels, type, aggregation, category and place in the list. Leave its code, filter and variant code blank for each round that cannot support it.
- A blank code is right only for a round that cannot support the indicator. When a round asks the question, write the indicator's code for that round. Leave the code blank rather than use another question, unless the other question asks the same thing as the missing one.
- When a new round asks the question and no other round has code for the indicator, write that round's code by copying the code pattern of the indicator's family.
- Delete an indicator only when it duplicates another, or when its label describes something no survey question could measure. A person confirms each deletion.
- When a whole block of questions, such as the leadership or quality of care questions, is missing from a round, ask a person to confirm that all of that round's survey data was imported into the app before leaving any code blank.

## What needs a closer look by a person

A quick check is enough for a new member of a consistent family that copies the family's pattern exactly. Look closely when:

- the long label has an "among" condition, a time period or a unit, and the code or filter must match it;
- the code or filter uses a "not equal" test (`!=`), a special code or an agreement scale;
- the indicator differs from the rest of its family, or has no family;
- the code differs between rounds;
- the indicator is an index, or names other indicators;
- the answer options are unclear, or the question changed between rounds;
- the type and aggregation are anything other than yes/no with average;
- the code is blank for a round: confirm that the question is missing from that round and is not there under a different variable name.

## Open questions

- **Which index indicators should the set have?** For example, the five areas of WHO's general service readiness index: basic amenities, basic equipment, standard precautions, diagnostic capacity and essential medicines. For each: the items, the form (all items or score), and the score scale (0 to 1, or 0 to 100).
- **Blank items in an index.** Should a facility with one blank item drop out of the index, or be scored on the items it has?
- **Agreement questions.** Are codes 1 and 2 always "strongly agree" and "agree", and is counting both as yes the standard?
- **"Not equal" tests in filters.** The set has filters such as `inf_21a != -98` (the answer is not -98) and `lc_04_w != 1 & lc_04_y != 1` (neither answer is 1; `&` means AND). Is a "not equal" test acceptable when it removes one specific answer code?
- **Short labels.** 4 of the 475 Nigeria indicators have one. Should every indicator have one, and how long may it be?
- **Label style.** Nigeria's labels start in lower case, and some are questions, such as "did facility receive its full allocated budget in the last three months?". Should labels start with a capital letter, and may a label be a question?
- **Variables that never become indicators.** What belongs on this list beyond the variables under "Leave a variable unused when it" in "Making the most of the data"?
- **Categories.** Is Nigeria's list the standard one: financing, human resources, infrastructure, leadership and coordination, medical supplies, services, shocks, community engagement, quality of care?
