# Willow Place Arcade

The two figures in each cell show the baseline (cae9f90) and the revised stage (3a65f1f). The table uses the same three views on both builds at 1280 × 800 desktop and 390 × 844 phone CSS pixels. The supersampling rate varies with the tier.

| Viewport | Quality | Render size | Main draws | Main triangles | All draws | All triangles | Median ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Desktop | performance | 911×569 | 141 → 143 | 117580 | 141 → 143 | 117580 | 327 → 1847 |
| Desktop | balanced | 1510×944 → 1920×1200 | 141 → 144 | 144548 → 144562 | 142 → 145 | 144550 → 144564 | 996 → 6360 |
| Desktop | high | 1510×944 → 1920×1200 | 141 → 144 | 165708 → 165722 | 257 → 263 | 327608 → 327636 | 1071 → 8132 |
| Desktop | ultra | 1510×944 → 1920×1200 | 141 → 144 | 179564 → 179578 | 257 → 263 | 354592 → 354620 | 1291 → 10532 |
| Phone | performance | 489×1059 | 139 → 141 | 117576 | 139 → 141 | 117576 | 251 → 1145 |
| Phone | balanced | 489×1059 → 1170×2532 | 139 → 142 | 144544 → 144558 | 140 → 143 | 144546 → 144560 | 534 → 7968 |
| Phone | high | 489×1059 → 1170×2532 | 139 → 142 | 165704 → 165718 | 275 → 281 | 331400 → 331428 | 414 → 10457 |
| Phone | ultra | 489×1059 → 1170×2532 | 139 → 142 | 179560 → 179574 | 275 → 281 | 359112 → 359140 | 392 → 8570 |

Cold arcade-only opening manifest, including Three.js and all cabinet posters, contains 46 files on each revision. Raw bytes 5,200,672 → 5,210,745. Estimated transfer with gzip level 6 on text 3.388 MB → 3.392 MB. WebP artwork contributes 2.908 MB on both. Actual network transfer varies with server compression and cached modules. These totals exclude the parent page, headers and lazily loaded video.

The counts are peaks across the entrance, Borough GP and bar. All passes include floor reflections and final colour processing when enabled. The one-time lighting probe runs during setup. The revised High and Performance captures also include a frame halfway to the game, one near the tube and the frame triggering a single launch. These extra frames appear only in the CSV and JSON.

Software WebGL used Three.js under Node with ANGLE and Mesa llvmpipe. The phone view uses a 3× pixel ratio and coarse pointer. Stills use settled cameras and reduced motion. The zoom enables motion. High uses the local game preview decoded at 20 fps and Performance retains the still game screen. The captures omit the surrounding HTML and gameplay following the launch callback.

Times are wall-clock milliseconds from starting the frame through gl.finish, before pixel readback and JPEG encoding. The median is from a warm entrance frame and the first frame at each of the two other stops. Concurrent builds and rendering share two virtual CPU cores. This is a diagnostic sample only. Frame rates on real graphics hardware, physical iPhone behaviour and browser video playback remain unverified.
