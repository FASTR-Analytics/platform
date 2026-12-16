# Protocol: Plans

**Scope:** All

How to write a `PLAN_*.md`: first as a stub, which records an issue or an idea without the session leaving the work it is in, then written out as a plan that an agent can execute over many steps without supervision. Also how plans are run, and how each agent behaves. Each app binds it to its own places, ports and floor (§0 below, and the app's CLAUDE.md); each plan adds only the rules peculiar to itself. Small work needs no plan file: a work list and a verification line are enough.

## The idea

A plan is a contract between contexts that share no memory. The whole instruction to the agent that works it is one sentence: **"Do the next step of PLAN_NAME.md."** Everything that agent needs is in the file. What the plan says is decided before work starts; git records what happened. A plan is transient: it mutates the app's durable docs, and it is deleted when its work lands.

Plans are run by an orchestrator: one session that holds the queue and Tim's priorities and works through plan agents, each given one step of one plan in one place ("Running plans"). A session that works one plan alone holds both roles.

A plan file is in one of two states, and its **Next step** line says which. A **stub** (`Write out.`) records work to be done as the session that met it knows it: nothing in it is researched, and nothing in it is decided. A **written-out plan** (`Do N`) is the contract. A request for a plan gives a stub, and only Tim's word to write it out gives the contract: the design and the rulings are his, and detail written before its work starts goes stale, which is why a plan that waits has a step 0.

## Stubs

- **When.** Every request for a plan that does not say "write out": "write a plan", "plan this", "note this", "stub this". A plan that a session files on its own, such as a finding for another repo, is a stub too.
- **From the session's context alone.** A session writing a stub investigates nothing: it reads no code, searches nothing, runs nothing and decides nothing. It writes what is already in its context. What it would have to look up goes under **Not checked**, which is the stub's content and never unfinished work: no rule that a claim be verified, or that a finding carry its edit, reaches a stub.
- **The shape.** A title line, `# PLAN_NAME: what the work gives`. The **Next step** line, `Write out.` One paragraph: when it was found and during what work, the commit its line numbers are of, and the work it follows, where it follows any. Then these sections, each left out when it has nothing to hold:
  - **The issue.** What was seen or what is wanted, in Tim's words where he gave them, with the evidence the session holds: the input, the output, the message.
  - **Known.** What the session read in the code or saw run in the course of its own work, each with its file and line.
  - **Not checked.** What the session supposes, each written as a supposition.
  - **Settled.** What Tim has ruled: in the conversation, with its date, or in a standing doc, named.
  - **Possible approaches.** Suggestions, never rulings. A design carried from elsewhere is one until Tim rules it.
  - **Open questions.** What the write-out must settle.
- **Its name.** `PLAN_<NAME>.md` where the repo keeps its plans, without a number: where plans are numbered, the number is a place in the queue, and Tim gives it.
- **Ends with.** One commit of the stub alone, in the repo where the work lands. The session then goes on with the work it was in.
- **Not a stub.** A defect a session finds in its own step goes where "Findings not fixed" says. Work that Tim parks goes to `FUTURE_IDEAS_*.md`.

## Writing out

A stub is written out on Tim's word: "Write out PLAN_NAME.md", or an instruction to do a plan that is still a stub. No session writes one out unasked, and no plan agent is started on a stub.

- **A round of its own**, in a fresh context ("Fresh agents"). Its Surface is the plan file: it changes no code.
- **It reads the code as it then is.** The stub's **Known** is a claim to check, and where the two disagree the code wins. **Not checked** and **Possible approaches** are leads. **Settled** becomes rulings.
- **Tim decides.** Each open question, and each ruling the design needs, comes to Tim in the chat with a recommendation, and the agent waits for his answer. It rules nothing itself.
- **The product.** The file in the shape below, with none of the stub's sections left: git keeps the stub. The **Next step** line moves to `Do 0` for a plan that will wait in the queue, and to `Do 1` for a plan that starts at once, whose Surfaces the write-out wrote.
- **Ends with.** One commit, `PLAN_NAME: written out, why`.

## The shape of a written-out plan

- **Header.** One paragraph, the **Next step** line, the repos touched, what to read first, and `Start when:` naming a fact an agent can check if the plan follows another.
- **§0 How to work this plan.** The bindings: the plan file's own name, for the one-sentence instruction; the repo of each step; the floor, named as the app's own docs name it (for panther, CLAUDE.md "Commands"); the log's section and the reading order for a step; the last step number; the vocabulary the plan uses, defined once; and any rule peculiar to this plan.
- **§1 The problem.** Why, grounded in the code, with file and line.
- **§2 The model.** The end state in the plan's own vocabulary.
- **§3 Rulings.** Numbered, decided. A plan that ships something states what and when as a ruling.
- **§4 Steps.** One section per step, with five parts in this order: **Surface**, every file the step may touch, which is what the review diffs against; **Deliverable**, what must be true in the code when the step is done; **Not in this step**, the neighbouring work a reader would expect here; **Gates**, on top of the floor; **Ends with**, one commit or several, each green.
- **Step 0, ground.** A plan that waits in the queue is written against code that will have changed by the time it starts. So its steps carry no Surface, each saying `written in step 0`, and its first step is step 0, which reads the code as it then is and writes each step's Surface. It also corrects in place any file, line or claim about the code it finds wrong, and changes nothing else: where the code no longer admits a ruling or a Deliverable, it stops with the question for Tim. Its own Surface is the plan file, its Deliverable is the Surfaces, its gate is that a reviewer who derives a step's Surface from the step's Deliverable and the code finds no file missing and none surplus, and it ends with one commit.
- **§5 Out of scope.** Named, so it is not reopened.
- **§6 Log.** Departures. Numbering is a convention; §0 names the log's section.

## Running plans

### Roles

- **The orchestrator** is the session given the plans to run: "Do PLAN_NAME.md", or a list. It holds the queue and Tim's priorities, starts each piece of work as soon as nothing orders it after another, and never builds a plan's step itself. Its own work is integration: creating each panther worktree and its branch, merging a branch into panther's `main` and running the floor there, removing a merged branch and its worktree, syncing consumers and making good what a sync breaks in one, filing plans, and recording where each plan stands. It checks every report against git and the gates before the next piece of work, and it carries Tim's directions to the agents.
- **A plan agent** is given one step of one plan, in one place, with the brief. It builds the step itself, never through an agent of its own, and reports at the step's commit; the orchestrator starts a fresh plan agent for the next step. After the last step's build, the orchestrator starts the plan's one review, then a fresh agent for the fix, the re-review and the close, as "The cadence" says. A plan agent never creates a branch or a worktree, never merges and never syncs.
- **A review agent** is started by the orchestrator, in a fresh context, as "The cadence" says.

Work runs at once wherever no `Start when:` orders one plan after another and no two plans share a place.

### Places

- **Panther.** Each plan runs in a worktree of its own beside the main checkout, on a branch the orchestrator creates from `main` when the plan starts, named after the plan's title in lowercase with hyphens (`PLAN_32_FIGURE_OVERFLOW` gives `figure-overflow`, which survives a renumbering), the worktree `<main checkout>-<branch>`, both given to the agent in its brief. A plan names no branch: plans that edit the same code are ordered by `Start when:`. The main checkout is for merges, the floor on `main`, syncs and Tim.
- **A consumer app.** Its plans run in its main checkout, on its main branch: its data, raw inputs and keys are gitignored, and a worktree would have none of them. One plan agent works there at a time. Other sessions may be editing the same checkout, so an agent commits only its own paths, and reports, never fixes, a failure in a file it did not touch.
- **Ports.** Each place has its own range for throwaway servers, set by the orchestrator. A consumer's dev ports are never used.

### The brief

What each plan agent is told, in this order:

1. Its place, and that it never touches another.
2. Its instruction, "Do the next step of PLAN_NAME.md", built by the agent itself and ending at that step's commit. The review, the fix, the re-review and the close are each a fresh agent's, with a brief of their own ("Fresh agents").
3. What it reads first, and that a consumer's code is evidence only.
4. Tim's priority for the work.
5. Its rules:
   - never create a branch or a worktree, never merge, never sync;
   - commit only its own paths (`git commit -- <paths>`), never `git add -A`, `git stash`, `git reset` or `git checkout` of a file, each commit ending with the attribution line the session gives;
   - no script for a text edit;
   - a scene rebaseline takes only the `--allow` patterns the step's Gates name, and a new case exactly `'<case>@<size> * * new'` after the rig shows no other delta;
   - a gate whose inputs have not changed is not run again.
6. Its ports, and that a throwaway server runs on fresh temp data directories, is bounded in time and is killed by its port.
7. Which checks that call a model it may run, if any.
8. That a question for Tim stops it: it commits what is green and reports the question in full with its recommendation.
9. Its report: each commit's hash and subject, each gate's result with counts, the plan's state, what changes for a consumer, and any question.

### Checking a report

A report is the agent's word; git and the gates are the evidence. Before the next piece of work the orchestrator confirms that each commit named is on the branch, that the agent's place is clean, that a closed plan's file is gone, and that the floor's counts are given.

### Directions in flight

The orchestrator changes an agent's scope only on Tim's word: hold, drop a piece, stop at the next commit, change the order. A message reaches the agent at its next tool call, so it says what to do with work in progress. A command the permission check refuses is never retried in another form, nor handed to another agent: the work that needed it is left for Tim. A refusal never leaves the queue waiting unseen: the orchestrator sends Tim a push notification naming the command and the allow rule that admits it, then goes on with every piece of work that does not need it.

### Merging into panther's main

From the main checkout while it is clean: `git merge --no-ff <branch>`, with a message that says what the plan gave. A branch is merged when its plan closes, or earlier on Tim's word.

A conflict keeps both sides: a plan file the branch deleted stays deleted, TERMINOLOGY.md and PLAN_DEFECTS.md keep every line of both, and each `deps.ts` is regenerated by `deno run -A clean.ts`. A scene baseline in conflict takes either side, so that it parses; the rig then shows the merge's own deltas, which are rebaselined with `--allow` patterns naming exactly them, and only where both branches declared a change to that snapshot. Then the floor on `main`.

After the merge and the floor, the plan's branch is removed with its worktree: `git worktree remove <worktree>`, then `git branch -d <branch>`. So `main` is panther's only branch, and the main checkout its only worktree, whenever no plan is running. A plan merged before its close, on Tim's word, keeps its branch and worktree until its close is merged.

### Syncing a consumer

`./sync <consumer>` runs from panther's `main` after the floor, and commits itself in the consumer. It refuses a consumer whose tree is not clean. `--force` skips that check and the package check, and its commit takes whatever is staged, so it runs only on Tim's word and with nothing staged. After a sync: the consumer's typecheck, its lint and its checks that read the synced code. What the sync breaks in the consumer, such as a field its own types must now describe or a test the new behaviour makes stale, is made good at once, by the orchestrator or by the plan it belongs to.

### Shared resources

A check that calls a model spends on its key: one runs at a time across all agents, and only as the consumer's CLAUDE.md allows. Ports are as "Places" says.

### Stopping and resuming

Every piece of work ends at a commit, so stopping anywhere leaves a clean state, and a stopped plan says in its last commit what is not done. An agent stopped by a usage limit or by its session's end keeps its work and its context, and is resumed with a message, never started again. Before a session ends, the orchestrator writes where each plan stands into the plan or its list, and commits.

### Fresh agents

Every agent's context is kept small, because an agent deep in its context reads less carefully and is no place for a decision.

- Each round of work has a fresh agent: a step, each refinement after a check or a reading, the fix, the re-review, the close, a handover. An agent is resumed only to finish the round it is in: to take Tim's answer to its question, or to stop at a commit. A new round's brief is built from the last commit and, where the round needs them, files that hold what the last round found.
- An agent whose context has grown large is told to stop at its next green commit and list, in its commit or its report, what is done and what is not. A fresh agent takes the rest from that commit and the list, which the orchestrator writes to a file outside the repo.
- Every brief tells its agent to read only what its work needs, by range, and to grep for the rest.

## The plan agent

### Start

Confirm the place and the branch its brief names, and that the plan's files are clean. In a place of its own, a dirty tree means another agent did not finish, so stop and say so; in a shared checkout, files that are not the plan's are another session's, left as they are. Never create a branch. A **Next step** line of `Write out.` marks a stub, which no plan agent works ("Writing out"): stop and say so. Confirm that the last commit naming the plan agrees with the **Next step** line: it closed step N-1, or it is a partial of step N whose message says what is not done. Then read, in the order the plan gives, only what the step requires.

### The cadence

A plan agent works the one step the **Next step** line names, and the step's build commit moves the line, so the fresh agent the orchestrator starts next is given the same instruction. Each step ends green and closes without a review. The plan has one review, after its last step's build. Every commit of step N has the subject `PLAN_NAME step N: why`; the review's fix and the close are commits of the last step.

**Build.** Build step N as its section says, inside its Surface, until the step's gates and the floor are green, and commit, moving the **Next step** line to `Do N+1`; the last step's build commit leaves the line where it is. Where a step says "several commits", each is green on its own. The commit body records each gate's command and its result. An agent that cannot finish commits what it has, says in the message what is not done, and leaves the line unchanged.

**Review.** After the last step's build, the orchestrator starts the review in fresh contexts: one agent, or several, each given the instruction below for some of the plan's steps, so that no agent reads the whole plan's work. Together they are the one review. Each reads and runs, writes only in a scratch copy, never the repo, and writes its findings to a file outside the repo, which the fix reads. Its instruction, and nothing else but the steps it covers:

> Read PLAN_NAME.md from disk and every commit of the plan (`git log --grep "PLAN_NAME"`). For each step, check four things: nothing outside the step's Surface changed (every file outside it is a finding, and so is a file the step added to its Surface that the step's change does not reach); every item of the step's Deliverable is in the code, read in the code and never in a commit message; every gate in the step's Gates and in the floor passed: each build commit records each gate's command and result, so check each claim against the commit (a baseline diff matches the declared patterns, and each new test covers the Deliverable), and run a gate only if the commit does not record its result (a gate you cannot run is itself a finding); each fix is held by a test: mutate the fix in a scratch copy and confirm a test fails. A scratch copy made with `git worktree add` is removed with `git worktree remove` before you report. Read the whole surface once and report every defect in that one pass, each as a stated edit: file, line, the edit. Change nothing.

**Fix.** A fresh fix agent judges each finding against the code and the plan. The fix may be split across fresh agents by the files the findings touch, so that no two agents edit one file at once and none runs the scene rig while another changes what it captures. A fix agent applies each finding that is correct, inside the plan's Surfaces, and makes the work better, and it rejects the rest, the fix commit's body naming each rejected finding and why. A correct finding that belongs to other work goes where "Findings not fixed" says. A finding that contradicts a ruling stops the plan with the question for Tim, and one whose edit fails a gate is reported with the gate's output. Run the gates that read a file the fix changed (a fix to docs or the plan runs none), and commit.

**Re-review.** The orchestrator starts an independent re-review agent in a fresh context, with this instruction: read the review's findings and the fix commits; check that each applied edit landed and that the gates that read a file the fix changed pass; report, and change nothing. It never widens the review: a defect it sees outside the findings is reported, not fixed, and does not hold the close. A review with no findings, or with none applied, has no re-review.

**Close.** Delete the plan file in one commit, its residue moved to the standing docs. When the steps after the last code step are not code, such as deploys, that commit cuts the file to those steps and what they need instead, because the standing docs now describe the code.

## What an agent may change in the plan

The **Next step** line, the log, in step 0 every step's Surface, and a fact shown wrong (a line number, a moved file, a claim about the code), corrected in place, the commit subject saying so. A Surface is a fact of this kind: a file the step's change reaches that the Surface does not list (a caller, an import or export, a manifest, a test or a doc line of what the step changes, or a leftover the change makes unused) is added to the Surface in the commit that touches it, without asking. A file the change does not reach stays out: work another step or "Not in this step" names, a cleanup nearby, a typecheck error from other work. A ruling or a Deliverable changes only on Tim's word.

## The log

A list of departures and nothing else: "built X instead of Y because Z", one item each, written when it happens. Commit messages carry the rest, with what has no other home in the body. A choice the rulings left open is written into the DOC or a code comment in the step, never into the plan.

## Rules that bind every step

- **The step ends green.** The app's floor plus the step's own gates. Every gate is something a review agent can run: a script in the repo, a task, or a harness file the step committed. Never a one-off the agent ran and described.
- **Touch only the Surface the step names**, with any file the step's change reaches added to it ("What an agent may change in the plan"). A typecheck error outside it is reported, not fixed; an unlisted cleanup waits for the step that lists it.
- **Where the plan and the code disagree, the code wins.** A ruling is overruled only by the person whose plan it is, in the rulings section, before the step that depends on it.
- **Docs move with the code.** Prose describing a contract the step changes is rewritten in the same step, never deferred to the closing step.
- **Nothing outside the plan cites it.** Code, comments and the standing docs never name a plan, a ruling, a section or a step: a comment that needs a reason states the reason. A citation outlives the plan and then points nowhere, and while the plan is open it makes a ruling the code has since moved past read as current.
- **One step at a time.** Commit with a message that says why.

## Findings not fixed

A defect found and not fixed goes, in the commit that finds it, to the plan that owns the fix if one exists, else to `PLAN_DEFECTS.md` in the repo where the fix lands, created if absent, one line each: file, line, defect, and the edit where the session already has it. A session never leaves its step to design an edit: the session that fixes the line designs it. An accepted limit goes to the module DOC's Known limits. Never into the plan being worked, nor into FUTURE_IDEAS, which is parked work.

## Plans in several repos

A plan whose steps run in several repos is one file. Each step names its repo. A step in another repo is worked in that repo's place for the plan: the agent reads that repo's CLAUDE.md, runs its floor there, and commits there; the **Next step** line moves in a commit where the plan lives. A sync step of a panther plan is the orchestrator's, one commit per consumer, the hashes in the panther commit's body.
