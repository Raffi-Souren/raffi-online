# Backlog

Ideas and open items for later. Nothing here is scheduled; pick one up and
move it into a branch when it's time.

## Scores: what's left

SCORES shipped on December 6, 2026: the Knicks, Mets, Jets, Inter, Liverpool,
the USMNT and Armenia's national team, from ESPN's public site feed
(`lib/sports.ts`, `app/api/sports`, `app/components/ScoresWindow.tsx`).
Ideas for later:

- A ticker on a bodega TV in Raffi World.
- A Sports lane in RAF DAILY, with the night's results in the 10AM edition.
- The feed is unofficial and undocumented. If it moves, `lib/sports.test.ts`
  runs on saved responses and will keep passing: check the live window too.

## Open from earlier work

- Raffi World: `threatNear` in `public/world/engine/main.js` reads
  `pursuitSnapshot().actors`, which pursuit never returns, so it never sees
  police. Check what calls it, then read the units the snapshot does return.
- Raffi World: a teal building near Casa Estrella renders its ground floor black.
- Poolsuite-inspired feel: boot screen, cueing delight, gold-deck unlock (paused).
- Visitor room: a tag wall tied to Raffi World (paused mid-way).
