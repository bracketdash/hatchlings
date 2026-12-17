# Puzzle Calendar Solver

This is a tailored solver for a daily puzzle calendar.

## Live UI

https://bracketdash.github.io/hatchlings/apps/puzzle-calendar/

- Tap a month to change the month
- Tap a day to change the day
- Flip through different solutions for the same day with the arrow buttons

## Command line usage

### Setup

```
npm install
```

### Find the first solution

Runs an algorithm that returns the first solution found for the target day.

```
node solve mar 12
```

### Look up the optimal solution

Looks up the solution for the target day in a previously generated "best path" through the year.

This "best path" requires the fewest average piece moves between days.

```
node lookup mar 12
```

Tests: `node tests/solutions.test.cjs` checks that every stored solution lays the eight pieces so only that day's month and date show; `tests/run.html` (served over http) drives the page.
