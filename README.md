# leo-agent-design

Two small Claude Code extras:

- `skills/agent-team-designer` - a skill that decides whether a project needs one agent or a team, picks a pattern, and specs each agent with its model, effort, skills, tools and hooks.
- `mods/pulse-dash` - a mod that draws a colorful session dashboard above the prompt: cost, context, agent time and rate-limit rings.

Install the skill by copying its folder to `~/.claude/skills/`. Install the mod by copying its folder into a plugin directory you load with `--plugin-dir`.
