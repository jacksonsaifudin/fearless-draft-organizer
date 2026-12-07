# Project guidelines (Junie / JetBrains Air)

Project: Fearless Draft Organizer — Cloud9 x JetBrains Hackathon, Category 2.

- Stack: Node.js (>=18), zero runtime dependencies, plain HTML/CSS/JS board in
  `public/`, shared Fearless rules in `lib/fearless.js`.
- Hard rule: champions PICKED in an earlier game of a series are locked for
  BOTH teams for the rest of the series. Champions only BANNED are never
  locked. Never change this semantics without updating `lib/fearless.js`,
  `public/app.js`, and the tests together.
- Draft order is the standard 20-step order (3 bans, 3 picks, 2 bans,
  2 picks per side sequence) encoded in `DRAFT_ORDER`.
- Before finishing any change: run `npm test` and keep all smoke tests green.
- Keep commits small and dated; note in the commit message when a change was
  drafted with an AI agent and reviewed by the human developer.
