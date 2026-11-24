---
name: "agent-team-designer"
description: "Design an agentic team for a project: decide if multiple agents are needed, pick patterns, spec each agent with its skills, tools, hooks and hand-offs."
---

# Agent Team Designer

Use this skill when the user is starting a project (or reworking one) and asks how many agents they need, which team structure to use, how to split work between agents, what skills/tools/hooks each agent should have, or wants agent definition files written.

Reply in the user's language (Vietnamese if they write Vietnamese, English if English). Technical terms (fan-out, pipeline, subagent, hook) can stay in English.

## Core principle

Start with ONE agent. Add an agent only where a single agent demonstrably fails. More agents cost more tokens and more latency, make information drift between agents more likely, and make debugging harder. The question is never "how big should the team be" but "where does one agent fall short".

## Step 1: Understand the project

If not already clear, ask at most 3 short questions:
1. What is the final output? (report, dashboard, code, file, chatbot answers)
2. What are the inputs and how big are they? (number of files/tables/sources, size)
3. How costly is an error? (internal draft vs. regulator/BOD report)

Then write the workflow as ordered stages from input to output (e.g. ingest -> analyze -> build -> verify -> present).

## Step 2: Test each stage against the 4 reasons to split

| Signal | Meaning | Response |
|---|---|---|
| Context overload: the stage must read lots of docs/code/logs and only a conclusion is needed | Isolate the heavy reading | Subagent reads in its own context, returns a short summary |
| Independent parallel work: same kind of task over many items that do not depend on each other | Parallelize | Fan-out to N agents, one aggregator (fan-in) |
| Different expertise or permissions: read-only vs. can edit files vs. special tools | Separate roles | One agent per role, each with restricted tools |
| Need independent verification: errors are expensive | Do not let the maker grade itself | Checker agent that sees only the output and the acceptance criteria, not the process |

If no stage triggers any signal: recommend 1 agent + the relevant skills, and stop there. Say so plainly.

Consider lighter alternatives before adding an agent:
- Context overload caused by loading too much irrelevant material can often be fixed with better retrieval/filtering (targeted search, scoring candidates before they enter context) instead of a new agent.
- Repeated procedure or business logic belongs in a skill, not an agent. Skill = how to do it; agent = a separate worker with its own context and tools.

## Step 3: Pick the pattern(s)

- Orchestrator-Workers: one coordinator splits and assigns work to sub-agents. For large, multi-part projects where the parts are not known in advance.
- Pipeline: A -> B -> C, each step needs the previous result. For fixed, sequential processes.
- Fan-out / Fan-in: many agents do the same kind of task in parallel, one aggregator merges. For research or bulk checks. Requires a FIXED output schema for every worker.
- Maker-Checker: one agent produces, one verifies, loop until accepted (cap the loops, e.g. max 3). For high-accuracy work such as regulatory or executive numbers.
- Router: one agent classifies each request and forwards it to a specialist. For chatbots or systems receiving many request types.

Patterns combine. Common combos: pipeline whose last step is maker-checker; orchestrator that fans out a research step.

Key distinction to explain when relevant: fan-out sends work to ALL workers; router sends each request to ONE.

## Step 4: Spec every agent

For each agent define:
- Name and one-line role (concrete; never vague words like "support" or "analysis")
- Trigger: when it is called and by whom
- Input: exactly what it receives
- Output: fixed format (table columns, JSON schema, or file) so the next agent can consume it
- Stop condition: when it is done; for checkers, the acceptance criteria and max iterations
- Model and effort (see Step 5b)
- Kit: skills, tools, connectors, hooks (see Step 5)

## Step 5: Equip each agent (the kit)

Core rule: skills carry knowledge, hooks enforce rules, tools limit power.

| Block | Purpose | Rule of thumb |
|---|---|---|
| Agent prompt (`.claude/agents/x.md`) | Role, input, output, stop condition | Short: who you are, what you hand back |
| Skills | Reusable know-how: business logic, templates, formats | Anything explained more than once becomes a skill |
| Tools / permissions | What the agent may touch | Minimum needed |
| MCP connectors | External systems (DB, Drive, Notion, Gmail) | Only agents that need that system |
| Hooks | Automatic rules before/after actions | For what MUST always happen, not what the model should remember |
| CLAUDE.md | Project-wide context: team, conventions, folders | Shared rules written once |
| Slash commands | Saved entry point for a full team run | One per repeatable run, e.g. `/monthly-report` |
| Shared state (files/folder/DB) | Hand-off between agents | Fixed file names and formats |

Default kit by role:

- Orchestrator / router
  - Skills: planning/kickoff skill, routing map of which agent handles what
  - Tools: launch subagents, read files, write a plan file; usually no editing of code/data
  - Hooks: log each subagent call
- Researcher / reader
  - Skills: summarizing approach, required output template
  - Tools: read-only (Read, Grep, Glob, WebSearch, WebFetch)
  - Hooks: usually none
- Builder / maker
  - Skills: business logic, file-format skills (xlsx, docx, pptx), coding conventions
  - Tools: Read, Write, Edit, Bash, only the needed connectors
  - Hooks (most important here): `PreToolUse` to block risky actions (deletes, wrong database, push to main); `PostToolUse` to run lint/tests/format checks after edits
- Checker / reviewer
  - Skills: acceptance criteria and checklist (e.g. a data-validation skill)
  - Tools: read-only plus running queries/tests; never edit, so it cannot quietly fix what it judges
  - Hooks: `Stop`/`SubagentStop` that blocks finishing until a pass/fail result file exists
- Specialist (behind a router)
  - Skills: one narrow domain skill
  - Tools: only that domain's connector

Claude Code hook events to choose from: `SessionStart` (load context), `UserPromptSubmit` (add context or block a prompt), `PreToolUse` (check/block before an action), `PostToolUse` (react after an action), `Stop` / `SubagentStop` (gate finishing), `PreCompact` (save notes before compression), `Notification` (alert the user). Hooks are shell commands configured in `settings.json`, so they run deterministically.

Skills do not automatically pass from the main agent to subagents. Name the skills each agent should use in its agent file or in the task prompt; if the installed Claude Code version supports a skills field in agent frontmatter, list them there too (tell the user to check their version's docs).

Setup order to recommend:
1. Shared rules in CLAUDE.md
2. Repeated explanations into skills
3. Minimal tool list per agent
4. Hooks only for unbreakable rules (safety, quality gates)
5. Fixed hand-off formats between agents
6. A slash command wrapping the whole run

## Step 5b: Pick a model and effort per role

Match the model to how hard the judgment is, not to how important the role sounds. Check current model IDs and whether a model accepts an effort setting before writing them into files; do not assume.

| Role | Default model tier | Effort | Why |
|---|---|---|---|
| Orchestrator, planner, brainstorming | Largest (Opus) | medium | Decomposing work and weighing trade-offs is the hardest step, and it runs few turns |
| Builder / executor | Mid (Sonnet) | medium | Most tokens are spent here |
| Researcher / reader (read-only) | Small (Haiku) | low to medium | Bulk reading and summarizing |
| Mechanical checker (schema, lint, totals reconcile, format) | Small (Haiku) | medium | Fixed pass/fail criteria |
| Judgment reviewer (code, security, numbers going to executives) | Mid (Sonnet) or larger | medium | A weaker model reviewing a stronger one's work misses subtle errors |

Rules:
- Never let a smaller model be the only gate on expensive errors. Split review into a mechanical checker plus a judgment reviewer, or use the mid tier.
- Raise effort or tier only for the stage that fails, not for the whole team.
- State the model and effort for every agent in its spec, and give one line of cost: roughly how many runs of each tier per execution.
- If the user states model preferences, follow them and flag only a real risk (for example a small model as the sole reviewer).

## Step 6: Sanity check (anti-patterns)

Flag and simplify if:
- An agent only relays information without adding value
- You could not tell which agent caused an error
- A single agent would produce an equivalent result
- Two agents have overlapping descriptions (the caller will pick the wrong one)
- Fan-out workers lack a shared instruction and output schema (results will be inconsistent)
- A checker has edit permissions
- A rule that must never be broken lives only in a prompt instead of a hook

State the expected cost trade-off in one line (roughly how many agent runs per execution vs. a single agent).

## Output format

Deliver, in this order:
1. Verdict: single agent or team, and why (1-2 sentences)
2. Stage table: Stage | Signal triggered (or none) | Decision
3. Pattern(s) chosen
4. Agent specs, one block per agent, each including its model and effort and its kit: skills, tools, connectors, hooks
5. Shared layer: what goes in CLAUDE.md, the hand-off files/formats, and the slash command that starts the run
6. A simple flow diagram of the team (inline visual if available, otherwise ASCII)
7. Anti-pattern check and cost note
8. Offer: write the agent files, hooks config, slash command, and the CLAUDE.md team section

## Writing the files (Claude Code)

Agent files: one Markdown file per agent in `.claude/agents/<name>.md`:

```markdown
---
name: <kebab-case-name>
description: <When to use this agent. Specific triggers, inputs, and when NOT to use it. This text is what decides delegation.>
tools: <comma-separated minimal tool list, e.g. Read, Grep, Glob>
model: <model alias or ID from Step 5b; omit to inherit the main session's model>
---

You are <role>.

## Input
<what you receive>

## Skills to use
<skill names and when to load each>

## Task
<steps>

## Output
<exact format / schema and file path>

## Stop when
<done condition; for checkers: acceptance criteria, max iterations>
```

CLAUDE.md: add a short team section listing the agents, the pattern, which agent handles which stage, and the hand-off folder and file names.

Hooks: write them into `.claude/settings.json` under `hooks`, grouped by event with a matcher for the tool name, each running a small script kept in `.claude/hooks/`. Keep each script single-purpose; blocking hooks exit non-zero with a clear message explaining why the action was blocked. Check the hooks reference for the user's Claude Code version before writing, since the config format can change.

Slash command: write `.claude/commands/<name>.md` with the steps that kick off the team (which agent first, which files to read and write).

## Example (short)

Monthly provisioning report from SQL:
- Stages: run SQL -> classify/provision -> export -> verify.
- Only "verify" triggers a signal (expensive errors). Verdict: 1 main agent + a skill holding the business logic, plus 1 checker agent.
- Pattern: pipeline ending in maker-checker.
- Checker spec: input = output file + prior month totals; checks totals reconcile, flags movements beyond a threshold; output = pass/fail table with reasons; max 2 loops.
- Kit: main agent gets the provisioning-logic skill, xlsx skill, DB connector, and a `PreToolUse` hook blocking writes to production tables; checker gets a validation skill, read-only tools plus query access, and a `SubagentStop` hook requiring the pass/fail file.
- Shared layer: CLAUDE.md lists both agents and the output folder; `/monthly-provision` starts the run.
- No research or commentary agents unless commentary needs many sources.