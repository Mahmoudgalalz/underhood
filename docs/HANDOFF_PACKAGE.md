# Underhood: agent handoff package

This folder is the starting content for the Underhood repo. Put it at the repo root and run two agents on the same repo.

```
docs/BUILD_SPEC.md            the full product spec (source of truth; only Mahmoud edits it)
docs/assets/                  images the spec shows
agents/HANDOFF_CONTRACT.md    how the two agents share the repo
agents/DESIGN_AGENT.md        brief for the design agent
agents/CODE_AGENT.md          brief for the code agent
design/brand/                 final app icon, favicon and PNG sizes
design/mockups/               landing and sign-up mocks (HTML + PNG)
```

## Starting the agents

1. Create the repo and commit this folder at its root.
2. **Design agent:** start a session on the repo with "Read `agents/DESIGN_AGENT.md` and `agents/HANDOFF_CONTRACT.md`, then start D0." Its first job is creating `design/HANDOFF.md`, `design/REQUESTS.md` and `design/QA.md`.
3. **Code agent:** start a second session with "Read `agents/CODE_AGENT.md` and `agents/HANDOFF_CONTRACT.md`, then start M0." It can start at the same time: until D0 lands, it uses the spec's token tables as placeholders.
4. Review each agent's PRs. Design runs one milestone ahead of code: D1 has to be ready before M2, D2 before M3, and so on.

Only you decide changes to the spec, anything that costs money, the domain, and changes to the game rules. Both agents will raise these as questions in their PRs.
