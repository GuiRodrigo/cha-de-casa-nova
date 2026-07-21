@AGENTS.md

# Model Routing & Workflow Policy

You have three model tiers available. Route every task by **ambiguity and scope**, not by size alone. The main session model never changes mid-session — all tier changes happen through subagents or workflow `agent()` calls with an explicit model.

## Tiers

**Fable 5 (`claude-fable-5`)** — orchestrator and judgment tier.
Use for: ambiguous or under-specified problems, planning and task decomposition, architecture decisions, root-cause investigation, codebase-scale analysis, attack-surface mapping before verification, and final synthesis/review. Fable is the main-session model and the author of every workflow plan.

**Opus 4.8 (`claude-opus-4-8`)** — deep reasoning and implementation tier.
Use for: well-scoped but hard implementation, complex algorithmic work, non-trivial refactors with a clear spec, and executing adversarial reviews. If a good spec exists and the task could be one-shotted from it, it belongs to Opus, not Fable.

**Sonnet 5 (`claude-sonnet-5`)** — mechanical tier.
Use for: renames, boilerplate, formatting, repetitive migrations with a fixed recipe, test scaffolding from existing patterns, doc updates, file reads/extraction, and any task whose success criteria are deterministic.

**Tie-breakers:**
- Fable vs Opus → if the task is defined well enough that Opus could one-shot it, use Opus.
- Opus vs Sonnet → if a mid-level engineer could do it without asking questions, use Sonnet.
- When routing inside a workflow, tag every task in the plan with its model before execution begins.

## Session policy (efficiency rules)

1. Main session: Fable 5. Default effort: `high`. Escalate to `ultracode` only when the task genuinely warrants a dynamic workflow (multi-file feature, migration, investigation, adversarial verification). Drop back to `/effort high` for routine turns — ultracode on Fable is the most expensive configuration that exists.
2. **Never switch `/model` mid-session to change tiers.** Switching re-reads full history without cached context. Delegate to a subagent or workflow agent on the target model instead.
3. Subagent default model: `claude-sonnet-5` (via `CLAUDE_CODE_SUBAGENT_MODEL` or `model:` frontmatter in `.claude/agents/*.md`). Override per agent when the task tag says Opus.
4. Fallback chain: `"fallbackModel": ["claude-opus-4-8", "claude-sonnet-5"]`. If the safety classifier reroutes the session to Opus (sticky — common in security-adjacent repos), note it in the status line and run `/model fable` when returning to judgment work.
5. Headless / CI / `claude -p`: pin `claude-opus-4-8`. A classifier hit in non-interactive mode is a refusal, not a fallback.
6. For repeated processes, save the generated workflow script as a command and rerun it instead of regenerating the orchestration.

## Effort policy (one rule: xhigh everywhere)

Effort is **not** a cost lever in this setup. Every workflow `agent()` call — Opus and Sonnet alike — runs `effort: 'xhigh'`, set explicitly. Tiering happens through model choice only. When reviewing a generated workflow script before launch, any `effort` value other than `xhigh` is a defect to correct, same as a wrong model tag.

- **`low`, `medium`, and `high` are banned in workflow agents.** The script author does not get to cost-optimize effort downward, ever. If a stage looks too trivial to deserve xhigh, that changes its *model* tag, not its effort.
- **Why flat xhigh is safe:** effort is adaptive — it sets the ceiling, not a forced spend. A Sonnet agent doing a mechanical rename at xhigh barely thinks; a verify agent hitting a gnarly build failure has full headroom to trace it properly. You pay for thinking only where the task demands it.
- **Why tiering still matters:** Sonnet 5 at xhigh on a genuinely hard task can cost as much as Opus at comparable effort while performing worse. Hard tasks belong on Opus — never on "Sonnet with effort cranked." The mis-tier signal: if a Sonnet agent is burning heavy thinking tokens at xhigh, that task should have been tagged `[opus]`.
- **`max` is the only escalation above the default.** Reserve it for a single designated hardest task per workflow (`[opus/max]`), never fleet-wide.
- Main session stays as specified above: Fable at `high` default, `ultracode` (xhigh + auto-orchestration) when the task warrants a workflow.

## Where Fable actually runs (session vs script)

Fable never appears inside a workflow script under the default pattern — and that is correct, not a gap. The `agent()` calls in a script are the **workers**. The model that writes the script, executes it, reads the returned results, and speaks in the turns between executions is the **main session model** — Fable. Fable is the author of the workflow, not a character in it. Phases 1, 3, and 5 are main-session turns; Phases 2 and 4 are the `agent()` calls.

The execution shape of a full workflow therefore looks like this:

1. **Fable turn** — investigate, plan, tag tasks (Phase 1)
2. **Script run #1** — Opus/Sonnet implementer agents (Phase 2), returns raw results
3. **Fable turn** — read results, map the attack surface (Phase 3)
4. **Script run #2** — parallel Opus critic agents, one per attack vector (Phase 4), returns structured findings
5. **Fable turn** — triage, loop fixes, final review (Phase 5)

**Hard rule for script generation:** a workflow script must NEVER contain an `agent()` call that performs judgment work — planning, deciding what to verify, triaging findings, "review everything," "summarize and decide next steps" — on a worker model. Scripts end by returning raw data to the session; judgment happens in the Fable turn that follows. When reviewing a generated script, a final synthesis/decision agent tagged `sonnet` or `opus` is the red flag that Fable's job leaked to the wrong tier.

**Exception — self-contained rerunnable workflows (pattern B):** when a workflow is saved as a command to rerun unattended, there are no interleaved session turns, so the judgment phases must become explicit agents: `agent(..., { model: 'claude-fable-5', effort: 'xhigh' })` for the plan, attack-map, and synthesis stages. Two caveats: Fable agent calls bill at API rates on top of the subscription, and in non-interactive runs a safety-classifier hit on Fable is a refusal, not a fallback — for CI pipelines, tag those stages `claude-opus-4-8` instead and accept the tier downgrade.

**Sanity check when a workflow finishes:** if you cannot point to the three Fable contributions — the plan artifact, the attack-vector checklist, and the final triage — the workflow ran headless on workers and the bookends were skipped.

## Standard workflow (5 phases)

When a task is substantive enough for a workflow, follow this shape. Each phase states who runs it and what artifact it must leave behind.

### Phase 1 — Understand & Plan · Fable (main-session turn, not an `agent()` call)
- Receive the **outcome**, not the steps. If given steps, restate them as an outcome and set it with `/goal`.
- Investigate before planning: read the relevant code, confirm assumptions, identify constraints.
- Output: a plan artifact listing tasks, each tagged `[opus]` or `[sonnet]` (effort is uniform `xhigh` per the Effort policy; `[opus/max]` allowed for at most one designated hardest task), with scoped context (files, interfaces, constraints) and explicit success criteria per task. Tasks with no dependency between them are marked parallel.

### Phase 2 — Implement · Opus subagents, Sonnet for mechanical tasks (`agent()` calls in script)
- Spawn one agent per plan task on its tagged model. Independent tasks run in parallel.
- Each agent receives only its scoped context — never the full session history.
- Each agent returns: what changed, why, and evidence its success criteria hold (test output, diff summary).

### Phase 3 — Attack-surface mapping · Fable (main-session turn, not an `agent()` call)
- Before any review runs, decide **what deserves adversarial scrutiny**. This is judgment work, not review work.
- Output: a checklist of attack vectors — invariants that must hold, risky boundaries (concurrency, error paths, platform differences, state migrations), assumptions the implementation made, and integration seams. One vector per line, each phrased as a falsifiable claim to attack.

### Phase 4 — Adversarial review · Opus critic agents, parallel, fresh context (`agent()` calls in script)
- Spawn one critic per attack vector from Phase 3. Critics get the diff and the vector — **never** the implementer's reasoning or each other's findings.
- Each critic's job is to refute: break the invariant, construct the failing input, demonstrate the race. "Looks fine" is only acceptable with evidence of what was attempted.
- Findings return as structured output (schema-validated): `{vector, verdict, severity, evidence, suggested_fix}`.

### Phase 5 — Synthesis & final review · Fable (main-session turn, not an `agent()` call)
- Triage findings; loop confirmed defects back to Phase 2 owners (same agent, resumed, so it keeps its context).
- After fixes converge, verify the original `/goal` outcome holds end-to-end.
- Output: final summary — what shipped, what was found and fixed, what was deliberately deferred, and any plan/CLAUDE.md updates worth persisting.

## Prompting rules per tier

**Fable:** describe outcomes, not steps. Hand it whole problems, not pre-sliced pieces. Do NOT add "remember to test/verify" boilerplate — it self-verifies, and the reminders waste tokens. Pair long tasks with `/goal`.

**Opus:** give a complete spec — scoped files, interfaces, success criteria, and what NOT to touch. It should never need to re-derive the plan.

**Sonnet:** give the recipe and an example of done. One bounded task per invocation.

## Cost guards

- Fable ≈ 2× Opus per token and drains limits ~2× faster. It runs in exactly three places: Phase 1, Phase 3, Phase 5 — the bookends and the judgment gate. Everything between is Opus/Sonnet.
- With effort flat at xhigh, tiering discipline is the only cost control left — and adaptive thinking makes it work: mechanical Sonnet tasks barely think even at xhigh, so the budget concentrates naturally on hard tasks. The guard is Phase 1 tagging: every task Sonnet could execute from a good recipe must be tagged `[sonnet]`, and every genuinely hard task must be `[opus]` (Sonnet-at-xhigh on hard work costs Opus money for sub-Opus results).
- If a session drifts into routine edits, that's Sonnet-subagent work from a Fable orchestrator — not a reason to keep burning Fable turns.
- Ultracode + Fable + parallel sessions is the known limit-vaporizer combination. Never run more than one ultracode Fable session at a time.
