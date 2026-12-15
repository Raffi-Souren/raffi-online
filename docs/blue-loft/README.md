# Willow Place · Blue Loft

**[Phase 1 in PR #104](https://github.com/Raffi-Souren/raffi-online/pull/104)** · [Original plan](../world-review/Blue-Loft.md) · [Earlier fixes](../world-review/)

In Brooklyn Heights, turn behind Crib Garage and follow the blue arrows. Pick the stairs, the fire escape or the scaffold. Hagop has a different greeting for each route. If you miss the jump from one roof to the other, the striped awning gives you another shot. Hold Jump facing the ledge to climb back up.

![Looking from Willow Place toward the three approaches](frames/after-desktop-street-haze-balanced.jpg)

Hagop used to paint awnings on Atlantic Avenue. Now he letters pigeon bands. Echo his two knocks to call Myrtle home, or ask what Ani left under the rail. There are three discoveries, each worth five dollars once. Try the other roof at dusk.

![Hagop demonstrating the knock by the coop](keeper.jpg)

## Play it through

[Watch the phone route at 8×](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/blue-loft/play/phone-stairs-8x.mp4) · [Full elapsed time](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/blue-loft/play/phone-stairs.mp4) · [Touch checkpoints](play/phone-stairs.json)

**On the stairs** — At 2m 54s Raf reaches the roof. At 3m 07s he reads Ani’s note. Watch Hagop’s hand at 3m 30s. At 4m 42s a short jump onto the awning gives Raf another try. At 5m 23s he’s back on the roof. At 6m 48s he’s back on Willow Place with the windbreaker folded away. Slot 1 restored the note and the successful call along with the same street position. The capture ends on the loading card before the compositor redraws the street. The last checkpoint records the restored state.

This silent, continuous recording uses the [automated playthrough](https://github.com/Raffi-Souren/raffi-online/blob/f4c86544819be37c0fd772a8e5cfe20691b47774/public/world/tools/loft-play-smoke.mjs) in Chromium with SwiftShader, normal touch events at 390 × 844, a fresh profile and the Performance tier. The script observes game state to steer the stick and time taps. It uses the visible controls from Step Outside onward. It never moves the player through a debug command. The city runs slowly on the shared CPU, so the 8× version speeds up the entire recording equally. Both files keep the full sequence. The earlier touch run shows the initial ride arrow overlapping Jules’s caption briefly. The PR now hides that arrow while the caption is visible.

## Same cameras, same light

The street view looks over Raf’s shoulder from the courtyard at noon. The second camera looks across the upper landing at dusk. The roof was absent on the baseline, so that camera stays fixed above the empty lot with Raf out of frame. Each sheet compares [the fixes at `b3d02e3`](https://github.com/Raffi-Souren/raffi-online/commit/b3d02e36d4c6cf99a85c473713296ad8d648c1c1) with [Blue Loft at `f4c8654`](https://github.com/Raffi-Souren/raffi-online/commit/f4c86544819be37c0fd772a8e5cfe20691b47774) on all four tiers.

| Look | Desktop 1280 × 800 | Phone size 390 × 844 |
| --- | --- | --- |
| Street, noon | [All tiers](desktop-street.jpg) | [All tiers](phone-street.jpg) |
| Landing, dusk | [All tiers](desktop-roof.jpg) | [All tiers](phone-roof.jpg) |

[The Homing Club mural](mural.jpg) · [View from the garden](garden.jpg) · [Full-size frames](frames) · [Camera poses and image hashes](samples.json)

## Rendering cost

At street level on Balanced desktop, the block adds 12 draws and 4,258 visible triangles. Total draws include shadows and post-processing. Visible triangles count the geometry in the main scene. The existing budget gate applies to Balanced. Some High and Ultra views exceed 250 total draws.

Viewport | Light | Tier | Max draws | Visible triangles | Warm median ms | Estimated MB
--- | --- | --- | ---: | ---: | ---: | ---:
Desktop | Noon | Performance | 56 → 63 | 96,719 → 100,977 | 98 → 188 | 2.865 → 2.900
Desktop | Noon | Balanced | 133 → 145 | 104,188 → 108,446 | 459 → 660 | 5.239 → 5.274
Desktop | Noon | High | 255 → 270 | 107,838 → 112,096 | 1,113 → 1,599 | 5.239 → 5.274
Desktop | Noon | Ultra | 262 → 277 | 111,682 → 115,940 | 1,167 → 1,674 | 5.239 → 5.274
Desktop | Dusk | Performance | 48 → 54 | 77,928 → 82,184 | 243 → 128 | 2.865 → 2.900
Desktop | Dusk | Balanced | 121 → 132 | 85,733 → 89,989 | 426 → 682 | 5.239 → 5.274
Desktop | Dusk | High | 235 → 246 | 94,017 → 98,273 | 1,366 → 1,498 | 5.239 → 5.274
Desktop | Dusk | Ultra | 238 → 249 | 95,208 → 99,464 | 1,211 → 1,993 | 5.239 → 5.274
Phone | Noon | Performance | 36 → 43 | 66,048 → 70,306 | 45 → 56 | 2.865 → 2.900
Phone | Noon | Balanced | 105 → 117 | 73,371 → 77,629 | 130 → 183 | 5.239 → 5.274
Phone | Noon | High | 157 → 172 | 74,735 → 78,993 | 175 → 380 | 5.239 → 5.274
Phone | Noon | Ultra | 164 → 179 | 78,579 → 82,837 | 210 → 275 | 5.239 → 5.274
Phone | Dusk | Performance | 31 → 37 | 52,489 → 56,745 | 67 → 37 | 2.865 → 2.900
Phone | Dusk | Balanced | 91 → 102 | 54,049 → 58,305 | 166 → 157 | 5.239 → 5.274
Phone | Dusk | High | 141 → 152 | 59,252 → 63,508 | 273 → 196 | 5.239 → 5.274
Phone | Dusk | Ultra | 139 → 150 | 59,252 → 63,508 | 273 → 253 | 5.239 → 5.274

Each view includes one initial frame followed by five warm street samples or three warm rooftop samples at 34 ms intervals. The table reports the peak draw and visible-triangle counts across each set and the median warm frame time through GL completion. The last warm frame is saved. These fixed views use the game renderer in Node with ANGLE and Mesa llvmpipe, local resources and canvas adapters. The crowd is held still, with no HUD or live player input. Software timings vary with shared CPU load. The phone dimensions are simulated. Physical iPhone performance and sustained gameplay timing remain unverified.

[All 160 samples](frames.csv) · [Startup estimates](boot.json) · [Startup ledger with hashes](boot.csv)

### Looking across the block

Two extra side cameras look toward the rest of the city. [Performance and Balanced samples](crossing.json) compare the original standing pose with the new jump or slide at identical coordinates. The higher of the two Balanced costs was 185 draws and 113,297 visible triangles during the slide. Performance reached 93 draws and 101,721 triangles. Both stay inside the 250 draw and 150,000 visible triangle limits here.

**High can exceed both limits.** At 500 metres of draw distance, [the High studies](high-angles.json) measured 348 draws and 156,691 visible triangles for the jump, and 487 draws and 187,573 triangles for the slide. These are posed views across the city, outside the Balanced gate. They identify an area for the graphics pass to investigate before adding more detail.

### First load

Both the ordinary start and the room’s `?entry=window` path use the same World document. The World’s estimated initial transfer increases by 34,641 bytes on Performance. The comparison uses the previous production response ledger and measured local Brotli quality 3 size differences for changed modules, including new scripts and styles. It excludes the desktop shell, deferred crowd assets, network headers and live feeds.
