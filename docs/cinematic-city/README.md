# Raffi World · The last light on Willow Place

[Phase 2 · PR #106](https://github.com/Raffi-Souren/raffi-online/pull/106) · [Before at 279de65](https://github.com/Raffi-Souren/raffi-online/tree/279de6577fb3709c205f6eff8ace561a8dc04cf0/public/world) · [After at f46c7ed](https://github.com/Raffi-Souren/raffi-online/tree/f46c7ed2f423488bc12feb15b2d7477e97f50dd7/public/world) · [GitHub checks](https://github.com/Raffi-Souren/raffi-online/actions/runs/49705495707)

Start with the bridge. As the light fades from peach to blue, apartment lights appear across the river. By 22:00 the sign outside The Function catches in the puddles on Union Street.

**[Phone comparison](phone-high.jpg)** · [Desktop comparison](desktop-high.jpg) · [Driving in the rain](car/grove-gt-sheet.jpg) · [All 56 full-size images](frames/)

![Before and after on High at Willow Place, the bridge and Union Street](desktop-high.jpg)

## Follow Myrtle home

[Watch the 13-second camera study](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/astra/world-review/docs/cinematic-city/myrtle.mp4) · [Shot sequence](myrtle.jpg) · [Uncut walks with ordinary controls](../blue-loft/)

The station exit, bikes and plaza around 5:57–6:22 in [this street sequence](https://x.com/arrakis_ai/status/2132947747968073738) show how the next thing to do can come into view before you finish the last one. On Willow Place the board and the mural share a sightline. The stairs beside the painted bird lead up to Hagop, and his flock shows you where the garden is. Across the street, the glow between the washers points to [the arcade](../willow-arcade/).

The short uses four scripted camera shots on the Balanced build at 18:00. It triggers the real pigeon call animation at 7.25 seconds. The camera, cuts and hidden HUD are for this study only. All 312 images were rendered individually at 960 × 540 and encoded at 24 fps without sound. No outside footage is included. Visible geometry peaked at 132,240 triangles. Two of the aerial frames went above the 250 draw target, peaking at 253. The frame rate is the playback rate.

## Play the preview

[Blue hour on the promenade](https://v0-raffisourenkhatchado-git-8a7eb3-raffi-notgoodcompas-projects.vercel.app/world/index.html?entry=window&tier=balanced&hour=19) · [A rainy night on High](https://v0-raffisourenkhatchado-git-8a7eb3-raffi-notgoodcompas-projects.vercel.app/world/index.html?tier=high&hour=22)

Vercel may ask you to sign in. A fresh visit through the window starts on the promenade. An existing save keeps its own starting point. Try the phone camera on High at night. Cycle Sharp, Portrait and Pan. Point the camera at a bright sign behind Raf, then turn around and see what the street reflects. Screen-space reflections fade near the frame edge and cannot show objects outside the image.

## The same shot on each setting

| Hour in Brooklyn | Desktop · 1280 × 800 | Phone · 390 × 844 | What to look for |
|---|---|---|---|
| 18:00 | [Willow Place](desktop-gold.jpg) | [Willow Place](phone-gold.jpg) | Long shadows on brick, planters and moving clouds |
| 19:00 | [Promenade](desktop-blue.jpg) | [Promenade](phone-blue.jpg) | A skyline behind both towers, lit windows and a life ring |
| 22:00 | [Union Street](desktop-rain.jpg) | [Union Street](phone-rain.jpg) | Rain, dark asphalt and the reflection of the club sign |

Performance retains the original look. Balanced adds district tints, height haze, cloud drift, sunset shafts where the sun is visible, river light, rain, wipers, street props and nearby resident detail. High and Ultra add screen-space reflections and optional portrait focus and panning blur in the phone camera. Reduced motion stops cloud drift, rain, wipers and spray and removes the Pan option.

![Matched phone-size views](phone-high.jpg)

## A drive past The Function

The Grove GT accelerated from 10 m/s under 58% throttle. The simulation ran for 52 steps at 60 Hz. A scripted camera recorded the actual car, wheels, wiper stroke and mist while surrounding traffic stayed still. These four detail shots only cover the new build.

![Grove GT approach, windshield, wheel mist and departure](car/grove-gt-sheet.jpg)

[Approach](car/grove-gt-approach.jpg) · [Windshield](car/grove-gt-glass.jpg) · [Wheel mist](car/grove-gt-spray.jpg) · [Departure](car/grove-gt-tail.jpg) · [Simulation data](car/grove-gt.json)

## Switching graphics at the Blue Loft

Switching from High to Balanced could leave the render target with zero depth bits. The old image below shows streets through a missing scaffold. The corrected image shows the rail in front of the camera. All 12 frames of the separate 640 × 400 probe held 24 depth bits after the change.

![Scaffold detail across the live setting change](crossing-duck.jpg)

[Depth readings](transition/depth-probe.json) · [Before](transition/before-slide.jpg) · [After](transition/after-slide.jpg) · [Rooftop jump](crossing-jump.jpg) · [Crossing measurements](crossing.md)

The High scaffold view fell from 173,021 to 143,754 visible triangles, with 159 main draws and 364 total draws after the change. The warm software median rose from 3,485 to 4,004 ms at that spot. The roof jump fell from 151,414 to 118,152 triangles and from 3,115 to 2,565 ms. These stress views are separate from the street table.

## Cost on the three street views

The three street views use the same seed, clock, camera and viewport on both revisions. The table shows the peak of each count across the three views. Main draws cover visible geometry. All draws include shadows and post-processing. The time column gives the range of the three warm frame medians in milliseconds. One value means the measurement was unchanged.

| Viewport | Tier | Main draws | All draws | Visible triangles | Software ms | First MB |
|---|---|---:|---:|---:|---:|---:|
| Desktop | Performance | 111 | 113 | 115,767 | 73–142 → 73–173 | 2.891 → 2.921 |
| Desktop | Balanced | 111 | 193 → 215 | 139,513 → 140,267 | 354–1,365 → 458–1,032 | 5.263 → 5.294 |
| Desktop | High | 126 → 122 | 400 → 305 | 143,828 → 144,324 | 626–2,223 → 664–2,191 | 5.263 → 5.294 |
| Desktop | Ultra | 127 → 123 | 399 → 305 | 143,828 → 144,412 | 719–2,407 → 721–2,291 | 5.263 → 5.294 |
| Phone | Performance | 84 | 86 | 96,953 | 31–66 → 28–74 | 2.891 → 2.921 |
| Phone | Balanced | 84 | 166 → 187 | 116,318 → 117,072 | 115–209 → 137–338 | 5.263 → 5.294 |
| Phone | High | 84 → 83 | 340 → 247 | 116,318 → 116,987 | 153–319 → 173–328 | 5.263 → 5.294 |
| Phone | Ultra | 84 → 83 | 339 → 247 | 116,318 → 117,075 | 188–390 → 188–410 | 5.263 → 5.294 |

The six Performance comparisons matched pixel for pixel. The High setting reduced peak total draws on desktop from 400 to 305, while Balanced rose from 193 to 215 as the lower sun drew more shadows. The 250-draw target applies to the main image. High and Ultra can still exceed 250 with shadow and post passes included.

First load grew by **30,727 bytes per tier**. I measured compressed HTTP response bodies for the initial World resource set on both local Next production servers. The measurements include styles, exclude the desktop shell and deferred residents, and use decimal MB. CDN compression and caching can differ.

[Per-scene table](comparison.md) · [224 frame records](frames.csv) · [Poses and hashes](samples.json) · [Camera coordinates](views.json) · [HTTP measurements](transfer.csv) · [Transfer totals](transfer.json) · [Source hashes and separate compression estimate](boot.csv) · [Estimate method](boot.json)

## In the browser at Crib Garage

![A cab crosses the wet road as a neighbor walks a terrier past the garage](browser/tier-high.png)

[Performance](browser/tier-low.png) · [Balanced](browser/tier-medium.png) · [High](browser/tier-high.png) · [Ultra](browser/tier-ultra.png)

Chromium drew these four frames on the local production build using SwiftShader at 1280 × 720. The graphics smoke switched tiers during one session, so the cab and pedestrian move between frames. The developer overlay and HUD are visible. The frame rate in that overlay reflects the software renderer.

### Production browser checks

The [graphics smoke](browser/report.json) verified that both settings retained 24-bit depth on the return to Balanced and then High. The phone camera produced three distinct, nonblank PNGs for Sharp, Portrait and Pan. Automatic quality lowered resolution during simulated slow frames and restored it on recovery.

The phone-size campaign check completed all eight missions. The three street crime checks passed. With WebGL disabled, keyboard focus landed on the game shelf button. With a required city file unavailable, the recovery screen offered a retry instead. Both paths returned to the game shelf.

[Campaign completion on a phone viewport](browser/campaign.png) · [WebGL unavailable](browser/webgl.png) · [Required asset unavailable](browser/asset.png)

### How to read the results

The game renderer ran under Node with a canvas adapter, ANGLE and Mesa llvmpipe. Each sample contains a first frame and three warm frames with 34 ms of simulation time between them. The timer covers rendering through GPU completion and excludes image readback and culling setup. There were no GL errors in the samples. Each image uses the last warm frame. The three street cameras hold the crowd in place, hide the HUD and omit the player at the club. Both viewports use a pixel ratio of one. Internal resolution follows each tier and is recorded in the CSV.

Software times on a shared CPU vary with other work. They do not establish play speed on a GPU. These are fixed camera checks. Physical iPhone performance, touch, battery, thermal behavior and hardware GPU drivers still need testing.

[Gameplay from the preceding Blue Loft phase](../blue-loft/) · [Original plan and audit](../world-review/)
