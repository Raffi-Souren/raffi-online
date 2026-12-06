# Backlog

Ideas and open items for later. Nothing here is scheduled; pick one up and
move it into a branch when it's time.

## Scores for the teams Raffi follows

Live and recent scores, next fixtures, for:

| Team | Sport | Competitions to cover |
| --- | --- | --- |
| Knicks | NBA | regular season, playoffs, NBA Cup |
| Mets | MLB | regular season, postseason |
| Jets | NFL | regular season, playoffs |
| Inter Milan | soccer | Serie A, Champions League, Coppa Italia |
| Liverpool | soccer | Premier League, Champions League, FA Cup, League Cup |
| USA | soccer | national team: qualifiers, Gold Cup, World Cup, friendlies |
| Armenia | soccer | national team: qualifiers, Nations League, friendlies |

Open questions before building:

- USA soccer: the men's team, the women's team, or both?
- Armenian soccer: the national team only, or a club in the Armenian Premier League too?
- Where it lives: a Sports lane in RAF DAILY (it already has lanes and back
  issues), a small scoreboard window on the desktop, or both. A ticker on a
  bodega TV in Raffi World would be a fun extra.
- Data source: needs a look at free tiers, rate limits, terms and coverage
  (the national teams and Armenia are the ones most likely to be missing).
  Fetch server-side and cache, so visitors never hit the provider directly
  and no key reaches the browser.

## Open from earlier work

- Raffi World: `threatNear` in `public/world/engine/main.js` reads
  `pursuitSnapshot().actors`, which pursuit never returns, so it never sees
  police. Check what calls it, then read the units the snapshot does return.
- Raffi World: a teal building near Casa Estrella renders its ground floor black.
- Poolsuite-inspired feel: boot screen, cueing delight, gold-deck unlock (paused).
- Visitor room: a tag wall tied to Raffi World (paused mid-way).
