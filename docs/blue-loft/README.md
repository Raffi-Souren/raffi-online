# Willow Place · Blue Loft

**[Phase 1 in PR #104](https://github.com/Raffi-Souren/raffi-online/pull/104)** · [Latest changes at `279de65`](https://github.com/Raffi-Souren/raffi-online/commit/279de6577fb3709c205f6eff8ace561a8dc04cf0) · [Earlier fixes](../world-review/) · [Original plan](../world-review/Blue-Loft.md)

Turn behind Crib Garage in Brooklyn Heights and follow the blue arrows. Pick the stairs, the fire escape or the scaffold. Hagop has a different greeting for each route. If you miss the jump between roofs, the striped awning gives you another shot. Face the ledge and hold Jump to climb back up.

![Looking from Willow Place toward the three approaches](frames/after-desktop-street-haze-balanced.jpg)

## Watch Raf make the climb

| Route | Quick watch | Full elapsed time | Input and checkpoints |
| --- | --- | --- | --- |
| Scaffold and pipe, phone at dusk | [32 seconds at 8×](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/blue-loft/play/phone-pipe-8x.mp4) | [4m 20s](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/blue-loft/play/phone-pipe.mp4) | [Touch at 390 × 844](play/phone-pipe.json) |
| Back stairs, phone | [54 seconds at 8×](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/blue-loft/play/phone-stairs-8x.mp4) | [7m 12s](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/blue-loft/play/phone-stairs.mp4) | [Touch at 390 × 844](play/phone-stairs.json) |
| Fire escape, desktop | [68 seconds at 8×](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/blue-loft/play/desktop-escape-8x.mp4) | [9m 05s](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/blue-loft/play/desktop-escape.mp4) | [Keyboard and mouse at 1280 × 800](play/desktop-escape.json) |

Hagop used to paint awnings on Atlantic Avenue. Now he letters pigeon bands. Echo his two knocks to call Myrtle home, or ask what Ani left under the rail. There are three discoveries, each worth five dollars once. Try the other roof at dusk.

![Hagop demonstrating the knock by the coop](keeper.jpg)

| What to look for | Back stairs | Fire escape |
| --- | --- | --- |
| Reach the loft | 2m 54s | 3m 56s |
| Read Ani’s note | 3m 07s | 4m 20s |
| Call the pigeons | 3m 33s | 4m 44s |
| Miss the jump and catch the awning | 4m 42s | 5m 49s |
| Pull back up | 5m 23s | 6m 20s |
| Land on Willow Place and save | 6m 48s | 8m 24s |

These are silent, continuous recordings from a fresh profile in Chromium 151 using SwiftShader and the Performance tier. The [playthrough script](https://github.com/Raffi-Souren/raffi-online/blob/bd48394ac3363c2e9235bfc7817cfb5cfd2096e7/public/world/tools/loft-play-smoke.mjs) observes the game to steer and uses ordinary controls from Step Outside onward. It never moves the player through debug commands. Software rendering on the shared CPU slows down the city. The quick versions speed up the full recordings evenly. Times in the table follow the test clock and may differ from the video by several seconds.

The stairs and fire escape recordings predate the final promenade changes. The stairs run shows a brief overlap of the first ride arrow and the opening caption that the PR now prevents. The stairs video ends on the loading card just before the street redraws. The final checkpoint shows that slot 1 restored Raf’s position, the note and the call. The desktop run includes [a stop halfway down Willow Place and extra recording time around the save](play/recording-changes.diff). It shows the restored street. All three routes also passed movement simulations at 30, 60 and 120 Hz.

### A rooftop visit at dusk

The new [scaffold run](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/blue-loft/play/phone-pipe-8x.mp4) uses the production build at `3856720`. Hold forward and Jump to climb the scaffold. Release Jump at the beam. Use Slide, then hold Jump again to climb the yellow pipe. Look for tomatoes on your right.

| Garden | Catch the ledge | Call Myrtle | Ani’s note |
| --- | --- | --- | --- |
| ![Tomato bed at dusk](play/garden.png) | ![Pulling up to the other roof](play/gap.png) | ![Matching the two knocks](play/knock.png) | ![All three discoveries](play/note.png) |

On the first run the jump registered late and Raf landed on the [striped awning](play/late-jump.png). On the recorded run the second thumb pressed Jump about half a metre earlier. Raf caught the lip and pulled himself onto the next roof. After the garden, he found the feather behind the water tank, answered Hagop, then read Ani’s note. He saved next to the rail. The video ends on the Continue card. The [last two checkpoints](play/phone-pipe.json) show the same rooftop position, three finds and completed call after reload.

## From the room to the river

On a fresh visit, choose **Zoom Out → Explore → Brooklyn Heights → Head out to Raffi World → Enter Raffi World**. The opening faces the bridge, with the first tower framed above the promenade and Blue Loft pinned inland. Moving, jumping or looking around releases the camera. Ordinary starts, named arrivals and existing slots keep their own entry.

| View from the same spot | Before | After |
| --- | --- | --- |
| Performance, phone game area | ![Earlier span](arrival/phone-before.jpg) | ![Stone arches from the railing](arrival/phone-after.jpg) |
| Balanced, desktop | [Earlier span](arrival/desktop-before.jpg) | [Both towers](arrival/desktop-after.jpg) |

[Bridge camera poses and costs](arrival/paired.json) · The fixed camera comparisons omit the interface. The phone game area measures 374 × 682 inside the 390 × 844 desktop shell.

## In the desktop window

These frames show the actual game interface on the Performance tier. Each run started with a fresh profile. After Raf jumped and landed, the test forced WebGL context loss, checked the recovery button had focus and chose **Reload the game**. A second jump confirmed that the new game was playable.

| Chromium 151 · SwiftShader | Hagop’s invitation | View after the introduction | Lost context | After reloading | Steps |
| --- | --- | --- | --- | --- | --- |
| Touch emulation · 390 × 844 | [Arrive](arrival/phone/first-promenade.png) | [Waterfront](arrival/phone/promenade-after-intro.png) | [Recovery](arrival/phone/context-lost.png) | [Back in play](arrival/phone/retry-promenade.png) | [Report](arrival/phone/report.json) |
| Keyboard · 1280 × 800 · reduced motion | [Arrive](arrival/desktop/first-promenade.png) | [Waterfront](arrival/desktop/promenade-after-intro.png) | [Recovery](arrival/desktop/context-lost.png) | [Back in play](arrival/desktop/retry-promenade.png) | [Report](arrival/desktop/report.json) |
| Keyboard · 1280 × 800 · normal motion | [Arrive](arrival/desktop-normal/first-promenade.png) | [Waterfront](arrival/desktop-normal/promenade-after-intro.png) | [Recovery](arrival/desktop-normal/context-lost.png) | [Back in play](arrival/desktop-normal/retry-promenade.png) | [Report](arrival/desktop-normal/report.json) |

The three arrival reports use the final build at `279de65`, which includes the room TV changes from #105. The normal-motion desktop test initially timed out while capturing the room. The test now checks that Explore is enabled and waits for WebGL to finish drawing a frame before it [captures the room](arrival/desktop-normal/zoom-out.png). The 30-second screenshot timeout and all original checks remain. This test observes the renderer and changes no game code.

## Same cameras, same light

The street view looks over Raf’s shoulder from the courtyard at noon. The second camera looks across the upper landing at dusk. The roof was absent on the baseline, so that camera stays fixed above the empty lot with Raf out of frame. Each sheet compares [the fixes at `b3d02e3`](https://github.com/Raffi-Souren/raffi-online/commit/b3d02e36d4c6cf99a85c473713296ad8d648c1c1) with Blue Loft at `bd48394` on all four tiers.

| Look | Desktop 1280 × 800 | Phone size 390 × 844 |
| --- | --- | --- |
| Street, noon | [All tiers](desktop-street.jpg) | [All tiers](phone-street.jpg) |
| Landing, dusk | [All tiers](desktop-roof.jpg) | [All tiers](phone-roof.jpg) |

[The Homing Club mural](mural.jpg) · [View from the garden](garden.jpg) · [Full-size frames](frames) · [Camera poses and hashes](samples.json)

## Rendering cost

At street level on Balanced desktop, the block adds 12 draws and 4,576 visible triangles. Total draws include shadows and post-processing. Visible triangles count the geometry in the main scene. The existing budget gate applies to Balanced.

Viewport | Light | Tier | Max draws | Visible triangles | Warm median ms | Estimated MB
--- | --- | --- | ---: | ---: | ---: | ---:
Desktop | Noon | Performance | 56 → 63 | 96,719 → 100,993 | 98 → 123 | 2.865 → 2.902
Desktop | Noon | Balanced | 133 → 145 | 104,188 → 108,764 | 459 → 579 | 5.239 → 5.276
Desktop | Noon | High | 255 → 270 | 107,838 → 112,992 | 1,113 → 1,462 | 5.239 → 5.276
Desktop | Noon | Ultra | 262 → 277 | 111,682 → 116,836 | 1,167 → 1,576 | 5.239 → 5.276
Desktop | Dusk | Performance | 48 → 54 | 77,928 → 82,200 | 243 → 101 | 2.865 → 2.902
Desktop | Dusk | Balanced | 121 → 132 | 85,733 → 90,307 | 426 → 474 | 5.239 → 5.276
Desktop | Dusk | High | 235 → 246 | 94,017 → 99,169 | 1,366 → 1,408 | 5.239 → 5.276
Desktop | Dusk | Ultra | 238 → 249 | 95,208 → 100,360 | 1,211 → 1,516 | 5.239 → 5.276
Phone | Noon | Performance | 36 → 43 | 66,048 → 70,322 | 45 → 56 | 2.865 → 2.902
Phone | Noon | Balanced | 105 → 117 | 73,371 → 77,947 | 130 → 207 | 5.239 → 5.276
Phone | Noon | High | 157 → 172 | 74,735 → 79,889 | 175 → 254 | 5.239 → 5.276
Phone | Noon | Ultra | 164 → 179 | 78,579 → 83,733 | 210 → 288 | 5.239 → 5.276
Phone | Dusk | Performance | 31 → 37 | 52,489 → 56,761 | 67 → 38 | 2.865 → 2.902
Phone | Dusk | Balanced | 91 → 102 | 54,049 → 58,623 | 166 → 156 | 5.239 → 5.276
Phone | Dusk | High | 141 → 152 | 59,252 → 64,404 | 273 → 208 | 5.239 → 5.276
Phone | Dusk | Ultra | 139 → 150 | 59,252 → 64,404 | 273 → 255 | 5.239 → 5.276

Each view includes one initial frame followed by five warm street samples or three warm rooftop samples at 34 ms intervals. The table reports the peak draw and visible triangle counts across each set and median warm frame time through GL completion. The last warm frame is saved. These fixed views use the game renderer in Node with ANGLE and Mesa llvmpipe, local resources and canvas adapters. The crowd is held still. Software timings vary with shared CPU load. The phone dimensions are simulated. Physical iPhone performance and sustained hardware timing remain unverified.

[All 160 samples](frames.csv) · [Startup estimates](boot.json) · [Startup ledger with hashes](boot.csv)

### Looking across the block

Two extra side cameras look toward the rest of the city. [Performance and Balanced samples](crossing.json) compare the original standing pose with the new jump or slide at identical coordinates. The higher of the two Balanced costs was 185 draws and 113,313 visible triangles during the slide. Performance reached 93 draws and 101,737 triangles.

**High can exceed both limits.** At 500 metres of draw distance, [the High studies](high-angles.json) measured 348 draws and 156,707 visible triangles for the jump, and 487 draws and 187,589 triangles for the slide. These posed views across the city fall outside the Balanced gate. The graphics pass should investigate the geometry behind the scaffold before adding more detail.

### First load

Both the ordinary start and the room’s `?entry=window` path use the same World document. The World’s estimated initial transfer increases by 36,424 bytes on Performance. The comparison uses the previous production response ledger and measured local Brotli quality 3 size differences for changed modules. It excludes the desktop shell, deferred crowd assets, network headers and live feeds.

## Checks and reproduction

[PR #104 verification](https://github.com/Raffi-Souren/raffi-online/actions/runs/49674336240) passed at `279de65` with 979 tests, none skipped, clean lint, a production build and nine World checks. The Balanced camera test recorded 182 samples, with peaks of 166 draws and 144,602 visible triangles. The local gameplay build before the TV update had 977 passing tests. The files under `public/world` are identical in both builds. The extra [phone campaign](checks/campaign.json) and [desktop crime](checks/crime.json) runs completed eight missions and three checks respectively, without browser errors. [PR #102 verification](https://github.com/Raffi-Souren/raffi-online/actions/runs/49674334210) passed at `f1e8744` with 932 tests and none skipped. Its [campaign](checks/fix-campaign.json) and [street crime](checks/fix-crime.json) checks passed separately. Controller input was simulated. A answered, X opened a visible clue and B or Start exited. Holding a button across the dialog boundary never repeated the action in the test.

To repeat the supplemental checks, use the production build at `279de65`. Place [the scaffold script](checks/pipe-touch.mjs) and [the room script](checks/room-window-smoke.mjs) beside `public/world/tools/loft-play-smoke.mjs` so they can import the same dependencies. The scripts use imports relative to this location. Start the local site on port 3000. With Playwright Chromium installed, run the scripts from the repository root.

```sh
RAFFI_LOFT_MOBILE=1 node public/world/tools/pipe-touch.mjs
RAFFI_APP_URL=http://127.0.0.1:3000 RAFFI_LOFT_MOBILE=1 node public/world/tools/room-window-smoke.mjs
RAFFI_APP_URL=http://127.0.0.1:3000 node public/world/tools/room-window-smoke.mjs
RAFFI_APP_URL=http://127.0.0.1:3000 NORMAL_DESKTOP=1 node public/world/tools/room-window-smoke.mjs
```

Still to check by hand are sound and radio continuity, camera comfort, controller feel, physical iPhone touch and sustained GPU performance. The scripted tap timing and software-rendered movies cannot settle those questions.
