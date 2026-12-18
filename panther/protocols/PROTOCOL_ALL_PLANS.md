# Protocol: Plans

**Scope:** All

A plan carries work Tim has decided to agents that share no memory. The instruction to an agent is one sentence: "Do the next step of PLAN_NAME.md." Everything it needs is in the file; git records what happened. A plan is deleted when its work lands. Small work needs no plan.

## Stubs

A request for a plan that does not say "write out" gives a stub, as does a plan a session files on its own. The session writes it from its own context and reads, searches and runs nothing. Its **Next step** line is `Write out.` It holds, where it has something: the issue with the evidence the session holds, what the session knows with file references, what it supposes, what Tim has ruled, possible approaches, and open questions. It is committed alone, and the session goes back to its work.

## Writing out

"Write out PLAN_NAME.md" gives the plan. The session that settled the design with Tim writes it; where none did, a fresh agent. It reads the code as it now is, and the code wins over the stub. It decides every point it has a recommendation for and writes it as a ruling; points with no recommendation go to Tim together, in one message. It changes no code, and ends with one commit of the plan, its **Next step** at `Do 1`.

## The plan

- **Header:** what the plan gives, the **Next step** line, the repos it touches, and `Start when:` if it must follow other work.
- **§0:** only what is peculiar to this plan: the repo of each step where there are several, its vocabulary, its own rules.
- **§1 Problem**, grounded in the code. **§2 Model**, the end state. **§3 Rulings**, numbered, including what ships and when. **§4 Steps.** **§5 Out of scope.** **§6 Log**, departures only, one line each.
- **Each step:** **Deliverable** (what must be true in the code, naming the code it changes), **Not in this step**, **Gates** beyond the repo's floor, **Ends with** (its commits, each green).

## A step

- One agent builds one step, in the place it is given, after checking that the **Next step** line agrees with the last commit naming the plan.
- It changes only what the Deliverable needs, and the docs that describe it. A failure outside that is reported, not fixed. Nothing outside the plan cites the plan.
- Where the plan and the code disagree, the code wins: a stale fact is corrected in the plan; a ruling or Deliverable the code no longer allows stops the step with the question for Tim.
- It ends green on the repo's floor and the step's gates, committed as `PLAN_NAME step N: why` with each gate's command and result in the body, and moves **Next step** to `Do N+1`. An agent that cannot finish commits what is green and says what is not done.
- A defect it finds and does not fix goes, in one line, to PLAN_DEFECTS.md in the repo where the fix lands.

## Review and close

After the last step, one review in a fresh context reads the plan and its commits and reports, changing nothing: each change that does not serve its step's Deliverable, each Deliverable item missing from the code, each gate not passed, each fix no test holds. A fresh agent applies the correct findings and rejects the rest with reasons; where it applied any, another checks they landed. The close deletes the plan file and moves what lasts to the standing docs.

## Running plans

- An orchestrator runs plans and never builds a step. It starts every step, review, fix and close with a fresh agent, checks each report against git and the gates, and changes an agent's scope only on Tim's word. An agent stopped by a limit is resumed, not restarted.
- Agents never create branches or worktrees, merge or sync, and commit only their own paths, never `git add -A`, `git stash`, `git reset` or `git checkout` of a file.
- A refused command is never retried in another form: the orchestrator notifies Tim with the command and the rule that would admit it, and goes on with what does not need it.
- Parallel agents get separate port ranges for throwaway servers; a check that calls a model runs one at a time.

## Plans in several repos

One file, in the repo where the work starts. Each step names its repo and is worked in that repo's place under its CLAUDE.md, ending with its commit there and a commit of the plan naming that hash.
