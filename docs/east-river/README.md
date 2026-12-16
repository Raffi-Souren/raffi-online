# East River Landing

[Board the boat](https://v0-raffisourenkhatchado-git-ced474-raffi-notgoodcompas-projects.vercel.app/?app=world&entry=river&auto=1) · [Sunset on High](https://v0-raffisourenkhatchado-git-ced474-raffi-notgoodcompas-projects.vercel.app/?app=world&entry=river&auto=1&tier=high&hour=18) · [Code and checks](https://github.com/Raffi-Souren/raffi-online/pull/108)

Vercel redirects anonymous visitors to its login page. The films, stills and tables here are public.

![The launch off the Brooklyn waterfront](views/desktop-high-18-dock.jpg)

[Sunset run](sunset.mp4) · [Night ride](night.mp4) · [Noon to night](proof-dock.jpg) · [The catch](proof-catch.jpg)

In the first film, the pilot steers through the first two pairs of buoys. In the second, the boat passes under the bridge at night. Both use the game's own 3D scene and physics on a fixed clock with scripted steering, without the browser controls, sound or cuts. [Compare the desktop and phone views at noon](views/high-12.jpg), [sunset](views/high-18.jpg) and [night](views/high-22.jpg).

## How to play

Walk to the orange sun on the Brooklyn Heights Promenade, west of the courts. Press **E** or **Board**. The World phone has **East River** beside Close, with directions and a shortcut to the boat. A save or invitation keeps its own starting point.

- **Take the ride.** Leave Cruise on to travel under both bridges and turn at the far end. Drag horizontally to steer. Push forward for speed and pull back to brake. The buttons, arrows and WASD also work.
- **Run the gates.** Pass between six pairs of orange buoys. The clock starts at the first gate and stops at the last. Missing one leaves it open. Pause to restart.
- **Fish the shade.** Select Fish and cast in the gold. When the float goes under, tap to set the hook. Hold to reel during a lull and release when the tension bar turns orange. Bluefish favor open water, striped bass shelter under the bridges and summer flounder are out by the piers.
- **Come back.** Drive lifts the anchor. Shore or Escape returns to the same spot in the city. Times, fish and personal bests last for the current outing.

## One trip through the phone window

<img src="browser/host-shore.png" width="23%" alt="The boarding sign on the promenade"> <img src="browser/host-cruise.png" width="23%" alt="Driving under the bridge"> <img src="browser/host-arcade.png" width="23%" alt="The arcade inside the World window"> <img src="browser/host-resume.png" width="23%" alt="Returning to the original fishing session">

This 390 × 844 pass used the full site on the local production server with motion enabled. The player boarded, turned by dragging on the water, started fishing and switched to the arcade. The camera moved through the racing cabinet into Borough Grand Prix. **Back to city** resumed the same fishing session. **Shore** returned to the promenade.

## Phone and desktop

<img src="browser/phone-cruise.png" width="30%" alt="Cruising below the bridge"> <img src="browser/phone-float.png" width="30%" alt="Fishing over the stern"> <img src="browser/phone-caught.png" width="30%" alt="A bluefish on the line">

The [browser captures](browser/) use the World controls and the actual on-screen game. The paired views below show how the landing changes the promenade at the same place and hour. The city uses its normal renderer up to boarding. During the ride, simulation and input in the city pause while a dedicated water scene runs. Loading the river adds no boat, fish or water renderer requests to World startup.

| 18:00 on the promenade | 1280 × 800 | 390 × 844 |
|---|---|---|
| Before | [Desktop](promenade/desktop-before-boarding-dusk-high.jpg) | [Phone](promenade/phone-before-boarding-dusk-high.jpg) |
| With the landing | [Desktop](promenade/desktop-after-boarding-dusk-high.jpg) | [Phone](promenade/phone-after-boarding-dusk-high.jpg) |

[All four settings and camera records](promenade/). Same seed, character, camera, time and tier. The promenade captures isolate the renderer, player and static scene. They omit traffic, crowds and controls. Costs below are from software ANGLE on the shared CPU. The last column uses the median of three warm frames, so compare visual changes and geometry counts separately from timing noise.

| View | Tier | Main draws | Main triangles | Total draws | Total triangles | Frame ms |
|---|---|---:|---:|---:|---:|---:|
| desktop | performance | 24 → 22 | 10193 → 10201 | 26 → 24 | 10197 → 10205 | 789.86 → 693.64 |
| desktop | balanced | 21 → 22 | 16028 → 16050 | 61 → 62 | 49840 → 49777 | 2402.22 → 2570.63 |
| desktop | high | 21 → 22 | 16100 → 16122 | 63 → 64 | 58634 → 58696 | 5000.96 → 3198.76 |
| desktop | ultra | 21 → 22 | 16140 → 16162 | 63 → 64 | 58674 → 58736 | 5126.61 → 2395.38 |
| phone | performance | 21 → 21 | 9778 → 9831 | 23 → 23 | 9782 → 9835 | 111.22 → 339.65 |
| phone | balanced | 20 → 21 | 15623 → 15680 | 60 → 61 | 49435 → 49407 | 908.07 → 1350.93 |
| phone | high | 20 → 21 | 15695 → 15752 | 63 → 64 | 58231 → 58328 | 1111.6 → 1093.54 |
| phone | ultra | 20 → 21 | 15735 → 15792 | 63 → 64 | 58271 → 58368 | 1142.96 → 1447.68 |

## On the river

There was no playable river in the previous version. These are peak rendered calls and triangles, with median warm frame time across the dock, turn and catch. The figures include the river, launch and skyline. Each viewport had three cold and nine warm samples per tier. All 96 samples reported no GL error. The runs used ANGLE with software rendering on two shared CPU cores, with no multisampling. Timings include rendering through `gl.finish`, before image readback. They cannot predict a phone's hardware frame rate.

| Tier | Desktop calls | Triangles | ms | Phone calls | Triangles | ms |
|---|---:|---:|---:|---:|---:|---:|
| Performance | 26 | 62,860 | 315 | 26 | 62,668 | 347 |
| Balanced | 30 | 74,960 | 413 | 30 | 74,726 | 289 |
| High | 30 | 85,424 | 496 | 30 | 85,190 | 193 |
| Ultra | 30 | 94,336 | 420 | 30 | 94,102 | 282 |

[All views](views/) · [Sunset measurements](views/views.csv) · [Noon and night](views/noon-night.csv) · [Transfer by file](transfer.csv)

The file-by-file transfer test used local Next production builds at 3a65f1f and dcb8161. Compressed World response bodies grew by 3,968 bytes before boarding. The separate ride downloads 33,416 more bytes of JavaScript and CSS. Three.js is already loaded. The sums exclude the desktop shell, headers, cache effects and later streaming.

| Quality | World before | World after | On boarding |
|---|---:|---:|---:|
| Performance | 2.9234 MB | 2.9274 MB | 0.0334 MB |
| Balanced | 5.2958 MB | 5.2997 MB | 0.0334 MB |
| High | 5.2958 MB | 5.2997 MB | 0.0334 MB |
| Ultra | 5.2958 MB | 5.2997 MB | 0.0334 MB |

## Checks and limits

The console tests use digital steering to clear all six pairs and the same visible tension cues to catch all three species at 30, 60 and 120 Hz. The browser smoke exercises a real outing, a catch, returning to the same city, the phone shortcut, and separate graphics failures on the boat and in the city. Both routes passed against the production build at 18:00 on Performance. The desktop landed a 48 cm bluefish and the phone landed a 43 cm one. The “returned” screenshots show the message after deliberately losing the boat's graphics context. The “recovery” screenshots show the result of losing the city's context next. The phone is Chromium touch emulation with reduced motion. Physical iPhone performance, mobile Safari, thermal behavior and real touch latency remain untested.

The [artwork inventory](https://github.com/Raffi-Souren/raffi-online/blob/dcb8161024b9a266eee6b9d5fdba7c6100006083/public/world/assets/manifests/east-river.json) records the original work, license and content hashes. No reference footage or third-party game assets ship with the river.
