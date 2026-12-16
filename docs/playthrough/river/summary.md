# East River at 18:00

Each pair uses the same steering inputs, hour, position, orientation and lens. The first value in each pair is the old boat. The second is the revised cruise.

| Viewport | Tier | Draw calls | Triangles | Software ms | World MB | Boarding MB |
|---|---|---:|---:|---:|---:|---:|
| 1280×800 | performance | 26 → 21 | 62860 → 62604 | 34.94 → 37.87 | 2.92754 → 2.92813 | 0.03342 → 0.03495 |
| 1280×800 | balanced | 30 → 22 | 74960 → 74704 | 92.83 → 88.57 | 5.29989 → 5.30048 | 0.03342 → 0.03495 |
| 1280×800 | high | 30 → 22 | 85424 → 85168 | 109.76 → 104.89 | 5.29989 → 5.30048 | 0.03342 → 0.03495 |
| 1280×800 | ultra | 30 → 22 | 94336 → 94080 | 144.49 → 109.46 | 5.29989 → 5.30048 | 0.03342 → 0.03495 |
| 390×844 | performance | 26 → 21 | 62668 → 62604 | 24.01 → 47.5 | 2.92754 → 2.92813 | 0.03342 → 0.03495 |
| 390×844 | balanced | 30 → 22 | 74726 → 74662 | 31.54 → 29.08 | 5.29989 → 5.30048 | 0.03342 → 0.03495 |
| 390×844 | high | 30 → 22 | 85190 → 85126 | 39.81 → 37.24 | 5.29989 → 5.30048 | 0.03342 → 0.03495 |
| 390×844 | ultra | 30 → 22 | 94102 → 94038 | 39.4 → 37.84 | 5.29989 → 5.30048 | 0.03342 → 0.03495 |

Across both builds, 48 scene images and 192 frames passed the camera, WebGL error and clean disposal checks. The scenes show the approach, turn and catch. They exclude browser controls.

Method

- The original boat produced a 60 Hz input recording. Replaying it on the revised cruise kept every camera pose matched even though sightseeing no longer counts gates.
- Each row reports the highest draw and triangle counts from 12 frames per build. Software timing is the median of nine warm frames, including simulation, scene update, draw and GL completion. Reading pixels and encoding images are excluded.
- Fixed tiers use 1× density with no MSAA. Desktop Performance renders at 910×569 internally. All other renders use the viewport size.
- ANGLE (Mesa, llvmpipe (LLVM 19.1.7 256 bits), OpenGL ES 3.2 Mesa 25.0.7-2+deb13u1). Software timing is sensitive to shared CPU load. It does not predict a hardware GPU, adaptive quality, browser pacing or a physical iPhone.
- MB uses decimal units. Each local Next response body was decoded and verified against its source hash. The World column includes unique ready resources assigned by tier, including initial styles. Boarding adds the lazy boat modules and stylesheet. The desktop shell, headers, caches, unrelated traffic and later streaming are excluded.

## Phone Performance repeat check

The first phone Performance timing showed a large difference, so two additional pairs repeated the exact route. All repeated poses, call counts, triangle counts and pixels matched each build’s first capture.

| Software ms | Initial | Repeat 1 | Repeat 2 | Pooled median |
|---|---:|---:|---:|---:|
| before | 24.01 | 23.32 | 24.44 | 24.01 |
| after | 47.50 | 23.08 | 21.22 | 23.70 |

The main table preserves the initial run. The pooled export in summary-pooled.csv includes all 27 warm samples per build for phone Performance and the original nine for the other settings. No run was discarded.
