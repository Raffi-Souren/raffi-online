# Promenade before → after

Before uses the cinematic-city tree at 3a65f1f394b0. After uses the east-river working tree with the boarding sign and a closer Performance skyline anchored at water level. Raw manifests record base commit IDs.

Matched 18:00 Brooklyn Heights boarding views at DPR 1 using the World renderer in ANGLE on Mesa llvmpipe. The camera, player, tier, seed and time are fixed for each pair. Visible counts cover the main scene. Totals include shadow and post passes on the initial render. Timing is the median of three warmed renderFrame calls, including gl.finish and excluding image readback. Tier settings are selected manually in sequence. Shared CPU load makes these software timings unsuitable for judging device frame rate. The harness omits the browser HUD and active gameplay.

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
