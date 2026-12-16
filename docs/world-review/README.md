# Raffi World · review desk

**[East River Landing · films, fishing and the promenade](../east-river/)** · [PR #108](https://github.com/Raffi-Souren/raffi-online/pull/108)

**[Willow Place Arcade Bar · Spin Cycle, six machines and the Blogroll](../willow-arcade/)** · [PR #107](https://github.com/Raffi-Souren/raffi-online/pull/107)

**[Phase 2 · Sunset, blue hour and wet streets](../cinematic-city/)** · [PR #106](https://github.com/Raffi-Souren/raffi-online/pull/106)

**[Phase 1 · See Blue Loft in the game](../blue-loft/)** · [PR #104](https://github.com/Raffi-Souren/raffi-online/pull/104)

**[Fixes in PR #102](https://github.com/Raffi-Souren/raffi-online/pull/102)** · [Blue Loft proposal and tier comparison](Blue-Loft.md) · [One-page plan](Raffi-World-Plan.pdf) · [Illustrated audit](Raffi-World-Fieldbook.pdf) · [Download the evidence](evidence.zip)

The PDFs record the original Phase 0 proposal and findings. This page records what changed in [the fixes branch](https://github.com/Raffi-Souren/raffi-online/commit/bca76cf9a5c7d534b1aae653680134bab43d668e) relative to [main at 40b7c50](https://github.com/Raffi-Souren/raffi-online/commit/40b7c50fc1ad1eadd3acab8c604041c7342e1ca0). The review branch holds evidence only and should stay out of the application merge.

## Play the three regressions

The same tests were run against both source trees. Each link opens the test output, including assertion failures on the original code. The gameplay cases use simulated inputs or the mission controller. Use the steps below to check them during ordinary play.

| Case | Steps | What should happen | Original | Patch |
| --- | --- | --- | --- | --- |
| Waterfront Line | Start Jules’s gig at the Heights waterfront, by the printing table. Stay on the board for six seconds. Pass the Clinton Street gate. Try starting again while mounted. | The run stays active, the counter shows 1/5, and the board is delivered at most once. Stepping off for more than five seconds still cancels. Previously the gig treated the board as a car. | [2 failed](regressions/main-waterfront-line.tap.txt) | [2 passed](regressions/patch-waterfront-line.tap.txt) |
| Trick rewards | At about 6 m/s press F or FLIP toward a wall about 4 m away. Then flip onto the long flatbar and hold right until balance breaks. Compare with rolling off straight. | A failed jump gives no board XP or gig bonus. Losing balance gives no clean grind award. A successful landing pays once. Previously the jump paid 4 XP and a bonus flip on takeoff. | [8 failed](regressions/main-skate-rewards.tap.txt) | [8 passed](regressions/patch-skate-rewards.tap.txt) |
| ESCORT | Pick up the passenger in the Yards. Stop 12 m before the destination. Leave the car, walk into the 8 m drop zone, then try a second car of the same model. | The waypoint returns to the original car. Drive it in to finish. A removed car resets pickup safely. Before, walking into the zone completed the ride. | [2 failed](regressions/main-mission-core.tap.txt) | [26 passed](regressions/patch-mission-core.tap.txt) |

The original save format and all IDs stay intact. Restoring an active mission from an old checkpoint still starts at its briefing. The extra car identity belongs to the active run only.

## Browser checks

These runs used the local production build at [b3d02e3](https://github.com/Raffi-Souren/raffi-online/commit/b3d02e36d4c6cf99a85c473713296ad8d648c1c1). That commit changes only the campaign check. Two fixed sleeps let the test try to advance a reward before the game had displayed it. The test now requires the reward to appear and uses the normal keyboard or touch input to read it. Every original assertion remains.

| Script | Environment | Result | Evidence |
| --- | --- | --- | --- |
| `test:world:missions` | Desktop Chromium, 1280 × 720 | Eight missions through Blackout, zero browser errors | [Report](browser/campaign-desktop.json) · [End screen](browser/finish-desktop.png) |
| `test:world:missions` | Headless Chromium, touch emulation at 390 × 844 | Eight missions through Blackout, zero browser errors | [Report](browser/campaign-phone.json) · [End screen](browser/finish-phone.png) |
| `test:world:crime` | Headless Chromium, 1280 × 720 | Three checks, zero browser errors | [Report](browser/crime-desktop.json) |

The campaign uses actual game controls for mission starts and scripted movement between checkpoints. It checks the normal passenger trip. The wrong-car and walk-away cases are covered by the regression tests above. The desktop campaign stalled on one attempt while loading Cold Boot. Two system Chromium runs of the street test timed out before the arrest label. The passing run used Playwright’s matching headless shell and the original timeouts.

These are software WebGL runs with debug overlays. The [release gate](https://github.com/Raffi-Souren/raffi-online/actions/runs/49638842685) runs the other nine World scripts. No physical iPhone or hardware frame-rate claim is made.

## What changed on screen

| Night at Willow Place | Draws before → after | Shadow draws | Visible triangles, both | Warm ms before → after | Estimated cold MB before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop Performance | 90 → 90 | 0 → 0 | 72,004 | 653 → 716 | 5.088 → 2.865 |
| Desktop Balanced | 185 → 185 | 67 → 67 | 98,017 | 2,003 → 988 | 5.238 → 5.239 |
| Desktop High | 509 → 423 | 320 → 234 | 114,986 | 4,412 → 3,903 | 5.238 → 5.239 |
| Desktop Ultra | 513 → 427 | 321 → 235 | 118,174 | 3,924 → 1,679 | 5.238 → 5.239 |
| Phone Performance | 44 → 44 | 0 → 0 | 56,771 | 400 → 63 | 5.088 → 2.865 |
| Phone Balanced | 125 → 125 | 62 → 62 | 74,270 | 1,242 → 233 | 5.238 → 5.239 |
| Phone High | 332 → 260 | 244 → 172 | 75,400 | 1,278 → 248 | 5.238 → 5.239 |
| Phone Ultra | 331 → 260 | 243 → 172 | 75,400 | 1,421 → 342 | 5.238 → 5.239 |

[Desktop comparisons](comparisons/pairs/desktop.jpg) · [Phone comparisons](comparisons/pairs/phone.jpg) · [Frame samples](comparisons/pairs/frames.csv) · [Camera poses and hashes](comparisons/pairs/metrics.json)

All ten paired JPEGs matched exactly, including the extra daytime High pair. These use the original renderer in ANGLE and Mesa llvmpipe at 960 × 540 and 390 × 844. This comparison waits for visible actors to load, so the Performance baseline has one more detailed actor than the original audit. Draws are from the first refresh. Frame times are medians of four synchronized software renders per tier under different CPU loads. The large timing swings on unchanged tiers show why these are diagnostics only. They cannot establish a real GPU speedup.

**Shadows.** High and Ultra retain three maps and the existing refresh frequency. The renderer now rejects rigid objects whose shadows cannot reach a particular depth range, while preserving off-screen shadows. In [11 paired High camera poses](measurements/shadow-sweep.json), shadow submissions fell from 3,478 to 2,695 with zero differing RGBA pixels. The [budget check](https://github.com/Raffi-Souren/raffi-online/blob/40b7c50fc1ad1eadd3acab8c604041c7342e1ca0/public/world/tools/camera-budget-smoke.mjs#L98-L115) counts **all** scene, shadow and post draws on Balanced, and counts visible triangles. High and Ultra still exceed 250 total draws at this view.

**Startup.** Performance stops requesting two unused maps until an upgrade. The files total 2,224,374 bytes. During a switch, a neutral texture remains usable until each real map arrives. A failed map is retried on the next upgrade. [Original failures](regressions/main-urban-surfaces.tap.txt) · [Passing tests](regressions/patch-urban-surfaces.tap.txt) · [Actual renderer upgrade and recovery](comparisons/pairs/map-upgrade.json)

Cold totals include the World document, static modules, data, initial assets and three asynchronous stylesheets. The [original ledger](measurements/first-load-production-40b7c50.csv) contains production body measurements. The protected preview requires sign-in. The [patch estimate](measurements/boot-comparison.csv) subtracts the two map bodies on Performance and adds a measured 1,873-byte local Brotli quality 3 delta across nine changed modules to each tier. Decoded startup files total 6,510,858 bytes on Performance and 8,895,920 on other tiers. Headers, the desktop shell, deferred actors, bins and live feeds are excluded.

## What to build next

**[The Blue Loft lives in Brooklyn Heights](Blue-Loft.md)** on the block between Willow Place and the promenade. The proposal fixes one hero, three routes, three secrets, one encounter and two ways down. Its acceptance checks include uncut normal-play footage. The loft is outside PR #102.

[One-page priority order](Raffi-World-Plan.pdf) · [The five district studies](Raffi-World-Fieldbook.pdf) · [All 30 before views and four original tier captures](baseline) · [Raw camera data](baseline/manifest.json)

The district set covers noon, golden hour and night at 1280 × 800 and 390 × 844. These are matched lighting grades with the crowd held for comparison. No game footage or physical iPhone results are implied. The concept art is illustrative. No third-party video frames are distributed with the review.
