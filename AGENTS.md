# AGENTS.md

Angular app that guides an organization through customizing Agentica and exports a file that an AI
agent applies to a local copy.

The reference is [Agentica](https://github.com/gnegreiros-ux/agentica-design-system): read its
`AGENTS.md`, then `governance/rules/foundation.md` and `governance/rules/tokens-system.md`.

## Rules

- Interface, tokens, components, code and docs are in English. French may be offered later.
- Use Agentica components. No Angular Material.
- Styles use semantic or component tokens only. `npm run audit:styles` checks it.
- The app itself meets WCAG 2.2 AA, in light and dark.
- Contrast problems in what a user picks are shown, never blocking: the user decides.
- Missing component: build it from Agentica's tokens only, document it in `docs/gaps/`, then propose the
  ticket to a person. Never create the ticket without their approval.
- Everything that knows the shape of the exported file stays in `src/app/export/customisation-file.ts`.
- This project never modifies Agentica: it consumes the npm packages. `npm run apply` is for a copy only.
- A person approves every merge.

## Commands

`npm start` · `npm run build` · `npm test` (style audit, Playwright and axe)
