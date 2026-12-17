# Terraforming Mars Tracker

1. Go here: https://bracketdash.github.io/hatchlings/apps/terraforming-mars/
2. Set your corporation's starting MegaCredits and production, and its card effects (steel and titanium values, greenery cost).
3. Use the raise buttons, conversions and standard projects as you play: TR and the board's bonuses follow along.
4. Tap Production phase at the end of each generation; after generation 14 it tells you whether Mars is terraformed.

Tests: `node tests/tracker.test.js` checks the limits, raising each parameter and its bonuses, the conversions and the generations; `tests/run.html` (served over http) drives the page.
