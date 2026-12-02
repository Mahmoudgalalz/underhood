# Underhood: design and code handoff contract

Both agents follow this file. If it conflicts with anything else, this file decides how you work together and `docs/BUILD_SPEC.md` decides what gets built.

## One repo, split ownership

| Path | Owner | The other agent |
|---|---|---|
| `design/**` | Design agent | Code agent reads it and never edits it |
| `apps/web/public/brand/**` | Design agent | Code agent reads it |
| Everything else (`apps/`, `packages/`, `content/`, CI, config) | Code agent | Design agent reads it and never edits it |
| `docs/BUILD_SPEC.md` | Neither. Only Mahmoud changes it | Both read it |
| `design/REQUESTS.md` | Code agent adds requests; design agent closes them | |
| `design/QA.md` | Design agent adds findings; code agent closes them | |

Each agent works on its own branches (`design/<topic>` and `feat/<topic>`) and merges through pull requests. Design PRs only touch design-owned paths, so the two agents never conflict.

## The status board: `design/HANDOFF.md`

The design agent keeps one table, with one row per deliverable:

| Deliverable | Path | Status | Updated | Notes |
|---|---|---|---|---|

- Status is one of `draft`, `ready` or `changed`.
- The code agent builds only from `ready` or `changed` rows.
- When a `ready` deliverable changes, the design agent sets it to `changed` and adds a dated line under "Changelog" at the bottom of the file saying exactly what changed. Once the code agent has applied it, it notes the commit in the row and the design agent sets the row back to `ready`.

## Tokens are the bridge

- The design agent owns `design/tokens/tokens.json` (W3C Design Tokens format): color, typography, spacing, radius, motion, breakpoints, z-index, and the 3D material colors.
- The code agent owns `packages/ui/scripts/build-tokens.ts`. It turns that file into CSS variables, a Tailwind preset, and a typed TS object that the 3D scene and the Monaco theme import.
- No hex values, font names or durations are hand-written in app code. CI fails on a hex color outside generated files.

## Requests and gaps

- The code agent never blocks on design. If a screen, state or asset is missing, it builds the closest version from existing tokens and components, marks it `// DESIGN-GAP: <what is missing>`, and adds a row to `design/REQUESTS.md`: the screen or state, what is needed, and the milestone that needs it.
- The design agent works through open requests before starting new work, answers each one by updating a deliverable, and marks the request `done` with the path.
- Gaps in the spec itself (not design) are marked `// SPEC-GAP:` by the code agent and listed in its milestone PR for Mahmoud.

## Schedule: design runs one milestone ahead

| Design drop | Must be `ready` before the code agent starts | Contents |
|---|---|---|
| D0: Foundations | M0 ends | Tokens, type specimen, final brand files, icon sets |
| D1: Mission screen | M2 | Component specs, Mission screen in every phase and state, result screen, Monaco theme |
| D2: 3D kit | M3 | Factory and city blueprints, materials, animation per trace event, camera, 2D fallback |
| D3: Progression | M4 | Top bar, city hub, district view, profile, settings, license badges, rank-up, sign-in screens |
| D4: Incidents | M5 | Incident banner, trace screen, license-lost moment |
| D5: Launch | M6 | Final landing page (4 widths), email template, OG image, hero poster, 404/500, How-it-works storyboard |

## Visual QA loop

After each code milestone, the code agent posts the preview URL in its PR. The design agent checks every screen in that milestone at 1280 and 1440 px against its mocks and adds findings to `design/QA.md`: the screen and state, a screenshot, what's expected, and a severity (`blocker`, `fix before launch`, or `polish`). The code agent fixes blockers before starting the next milestone.

## What only Mahmoud decides

Changes to `docs/BUILD_SPEC.md`, anything that costs money, the domain, and any change to the game rules or scoring. Both agents list these as questions in their PR descriptions rather than deciding them.
