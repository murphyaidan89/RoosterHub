# Claude Code prompts for the Rooster Production Hub

How to use:
1. Create an empty GitHub repo, clone it, and copy this pack in: `CLAUDE.md` at the root, the `docs/` folder as is.
2. Optional: export the Blueprint doc as Markdown (Export menu in the doc) and save it as `docs/blueprint.md`.
3. Open Claude Code in the repo and paste **Prompt 1**. After each milestone, review the Vercel preview, then paste **Prompt 2**.

---

## Prompt 1 — kickoff (paste once)

```
You're building the Rooster Production Hub: a creative operations and production hub for a high-end social video production agency, working like Airtable/Asana with AI agents built in.

Read these first, fully, before writing any code:
- CLAUDE.md (rules you must always follow)
- docs/architecture.md (product, roles, AI layer, security, design direction)
- docs/build-plan.md (milestones, in order)
- docs/sitemap-index.md and every file in docs/modules/ (the full sitemap: ~190 features)
- docs/data-model.md, docs/roles-permissions.md, docs/integrations-agents.md
- docs/demo-setup.md, docs/golf-packages.md, docs/deck-builder.md, docs/call-sheet.md, docs/crew-report.md, docs/backup-plan.md, docs/decisions.md
- docs/blueprint.md if present

Then:
1. Summarise back to me in under 200 words what you're building, the four roles and what each can't see, and the 12-step core loop. Flag anything in the docs that contradicts itself.
2. Propose the tech decisions you'll make for M0–M2 (packages, versions, Supabase local setup, calendar and Gantt components) and the full list of environment variables for .env.example. Every integration and every agent must run in mock mode with no keys.
3. Then start milestone M0 from docs/build-plan.md. Plan it, build it, test it. Every section in the sitemap must have a page in the nav from day one: unbuilt modules show a "Coming in phase X" page generated from their docs/modules file.
4. When M0 is done: run lint, typecheck and tests, tick M0 in docs/build-plan.md, add any decisions to docs/decisions.md, commit, and stop. Tell me what to check in the preview.

Work to a high standard: this is shown to a CEO in an interview. Premium, calm, fast UI; Irish/UK English; fictional sample data only.
```

---

## Prompt 2 — next milestone (paste after each review)

```
Read CLAUDE.md and docs/build-plan.md. Start the next unticked milestone.

Before coding: read the docs/modules files and spec docs it touches, list the features in scope (Phase 0 / MVP rows only unless the milestone says otherwise), the tables and RLS policies involved, and the tests you'll write. Write the permission tests first.

Then build it, keeping to the rules in CLAUDE.md (RLS, adapters with mocks, agents draft / people decide, AI labels, activity log).

Finish by running lint, typecheck, unit and e2e tests; tick the milestone; update docs/decisions.md; commit; and stop with a short list of what to check in the preview, as each role.
```

---

## Prompt 3 — feedback after reviewing a preview

```
Feedback on the preview for <milestone>:
- <what's wrong or missing>
- <what to change>
Fix these on the same branch, re-run the tests, and tell me when it's ready to check again.
```

---

## Prompt 4 — Phase 1 module pass (after Phase 0 is done)

```
Phase 0 is complete. Start Phase 1 for the <module name> module.
Read docs/modules/<file>.md and build every row with Phase = MVP that isn't built yet.
Where a real integration is needed, implement the real adapter alongside the mock, switched by env var, and list the keys and setup steps I need to provide.
Same finish as always: tests, tick off, decisions, commit, stop with what to check.
```

---

## Prompt 5 — demo rehearsal

```
Act as the interviewer. Walk the 12-step loop in docs/architecture.md on the seeded Golf Course Albatross project, switching roles where the loop changes hands. At each step, check it works with no API keys, note anything slow, confusing or broken, then fix what you found. Finally, write docs/demo-script.md: a 5-minute talk track with the clicks to make at each step.
```
