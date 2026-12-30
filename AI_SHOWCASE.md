# How AI helped build Fearless Draft Organizer

Fearless Draft has one rule that is easy to state and easy to get wrong:
a champion picked in an earlier game is locked for both teams for the
rest of the series, but a champion that was only banned is never locked.
Generic draft tools often lock bans too, or lock a pick only for the team
that picked it. Either mistake can produce an illegal draft.

I did not use AI as a substitute for deciding what to build. I used it in
a consult, decide, build, and verify loop, and I kept the raw consultation
notes as project artifacts.

## Two independent consultations before features were locked

Before the feature list was fixed, I sent the same written prompt to two
AI assistants, Gemini and CoArena. Both independently confirmed the core
Fearless rules and the mistakes to avoid. That agreement was a useful
cross-check before any code depended on the rules.

Their feature ideas were not identical. Gemini proposed a resource
scarcity predictor and a what-if simulator. CoArena pushed for auditable
cross-game tracking, validation that explains its reasons, and export.
I adopted both directions: scarcity and what-if became the
differentiators, while reasons, auditability, and export became the trust
foundation.

## A real disagreement, resolved instead of averaged away

The clearest example was the Pool Scarcity Alert thresholds.

Gemini argued for yellow at 10 or fewer remaining champions in a role and
red at 6 or fewer, because one game can remove several champions from a
role. CoArena argued that the hard feasibility bound is below 2, when a
role can no longer be filled by both teams.

Both were answering slightly different questions. I adopted both:
10 and 6 as early warnings, plus a critical level below 2. The reasoning
is documented next to the thresholds in `lib/fearless.js`, so the numbers
are not magic constants.

## A suggestion I rejected

Gemini also proposed a Flex-Swap Visualizer. I rejected it for this
version and recorded why: the pools count per-role availability, not
player assignment, so swapping assignments would not change any lockout
or scarcity result. It would have looked impressive while answering a
question the tool does not actually ask. It stays on the list for a later
version if player assignment becomes part of the model.

## Verification caught what opinions could not

The dataset build script fails if the champion name set differs from the
Riot Data Dragon 16.23.1 source set. Two newer champions, Locke and
Zaahen, had verified names but unverified lane assignments, so the data
marks them `roleConfidence: "unverified"` instead of inventing a lane.

The test suite covers the 20-step draft order, the pick-locks and
ban-does-not rule, a Bo5 with exactly 40 champions locked before Game 5,
undo of picks versus bans, reset behavior, export and import validation,
scarcity thresholds, and what-if isolation. A separate browser
click-through caught two real interface bugs that the logic tests had
missed: a scarcity header referring to a nonexistent Game 6 in the final
game of a Bo5, and a missing favicon. Both were fixed and retested.

## JetBrains tools, stated exactly

The project was opened in WebStorm 2026.3.0.1, installed from the
official JetBrains tarball after its SHA-256 checksum was verified. The
IDE generated the committed `.idea/` project configuration itself. The
repository also carries `.junie/guidelines.md`, written for Junie and
JetBrains Air.

I am not claiming a Junie or Air coding session that did not happen, and
no JetBrains licence activation is claimed in this story. The honest
division of labor is this: AI consultation shaped and challenged the
design, WebStorm provided the real JetBrains project environment, and
automated tests plus a browser click-through decided what was actually
true.

## What I learned

The most valuable AI output was not code. It was disagreement with
reasons attached. When two assistants agreed on the rules, I could build
with more confidence. When they disagreed on thresholds, the disagreement
revealed that early warning and hard feasibility were separate needs.
And when a suggested feature did not change any number the tool reports,
rejecting it kept the product honest.
