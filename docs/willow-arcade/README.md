# Willow Place Arcade Bar

[Open the arcade](https://v0-raffisourenkhatchado-git-149e82-raffi-notgoodcompas-projects.vercel.app/?app=world&arcade=1) · [High graphics](https://v0-raffisourenkhatchado-git-149e82-raffi-notgoodcompas-projects.vercel.app/?app=world&arcade=1&tier=high) · [Blogroll](https://v0-raffisourenkhatchado-git-149e82-raffi-notgoodcompas-projects.vercel.app/?app=blogroll) · [PR #107](https://github.com/Raffi-Souren/raffi-online/pull/107) · [Checks](https://github.com/Raffi-Souren/raffi-online/actions/runs/49714320295)

Six machines, free play, and an egg cream on the chalkboard. Look for the neon door between the washing machines and the corner on Willow Place. The World phone has directions under **Arcade**. The preview may require a Vercel login. The images below open without one.

![The aisle reflecting the lights on High](browser/desktop-high.png)

### A lap through the bar

Tap the floor to walk or use WASD. Drag to look around. Tap a machine once to step up, then tap again to play. The arrows also let you move between cabinets. Try **Bar → Another pick → Show me** to find Overtime. The games take over the full World window. **Arcade** returns to the last cabinet. **Back to city** resumes the same city iframe.

| Local production build | Desktop at 1280 × 800 | Phone at 390 × 844 |
|---|---|---|
| Previous game menu | [Before](browser/desktop-before.png) | [Before](browser/phone-before.png) |
| Walk in | [Aisle](browser/desktop-aisle.png) | [Aisle](browser/phone-aisle.png) |
| Ask for a game | [Counter](browser/desktop-bar.png) | [Counter](browser/phone-bar.png) |
| Step up | [Overtime](browser/desktop-cabinet.png) | [Overtime](browser/phone-cabinet.png) |
| Force graphics loss | [Recovery](browser/desktop-recovery.png) | [Recovery](browser/phone-recovery.png) |
| Blogroll → Inspiration | [Credits](browser/desktop-blogroll.png) | [Credits](browser/phone-blogroll.png) |

<img alt="The six cabinet shortcuts fit across the phone" src="browser/phone-aisle.png" width="30%"> <img alt="Drinks, taps and the house pick" src="browser/phone-bar.png" width="30%"> <img alt="The soccer cabinet at playing distance" src="browser/phone-cabinet.png" width="30%">

The menu images come from 279de65. Its menu code is identical at f46c7ed. The opening High image comes from a separate direct-link run. On the shared software renderer one cold load took longer than the 60-second test window. Repeating it without a second browser running captured the aisle successfully. The comparisons in the table come from [cae9f90](https://github.com/Raffi-Souren/raffi-online/tree/cae9f90ef36e6c946b1367537230100d61fdf557) with Chromium and software WebGL on Performance. The [integration test](https://github.com/Raffi-Souren/raffi-online/blob/cae9f90ef36e6c946b1367537230100d61fdf557/scripts/willow-arcade-smoke.mjs) searched both inspiration links, visited the bar, launched Overtime by keyboard and touch, opened Borough Grand Prix through the directory and checked the original city iframe. It lost the room's WebGL context on purpose, counted all six games in recovery and restored the 3D view with Retry.

### Hardware

| Machine | Controls | Marquee sculpture |
|---|---|---|
| Borough Grand Prix | Steering wheel | Race car |
| Overtime | Roller ball | Stadium |
| Block Party Brawl | Single stick | Equalizer |
| Dockyard | Keyboard and trackball | Sailboat |
| Signal Lost | Twin sticks | Radio dish |
| Dead Wax | Mixer | Turntable |

[See all six machines on High](room/desktop-high.jpg) · [Phone views](room/phone-high.jpg) · [Five-second Borough GP preview](https://raw.githubusercontent.com/Raffi-Souren/raffi-online/cae9f90ef36e6c946b1367537230100d61fdf557/public/arcade/screens/borough-gp.mp4)

Each screen uses a staged frame from the corresponding game. Borough GP also has a silent preview of a simulated pass on the bridge. It loads when that cabinet is in focus on Balanced or above, with motion allowed and data saver off.

### Inside the room

The earlier menu rendered no 3D scene. Entering the new room requests 2.967 MB of room files. The optional clip adds 0.433 MB. These counts exclude shared World modules, the React host, fonts, headers and the games themselves. The city pauses and the room code loads separately.

View | Tier | Internal pixels | Peak main draws | Peak main triangles | Peak total draws | Median ms | Slowest ms
--- | --- | ---: | ---: | ---: | ---: | ---: | ---:
Desktop | Performance | 911 × 569 | 141 | 117,580 | 141 | 622 | 1,485
Desktop | Balanced | 1510 × 944 | 141 | 144,548 | 142 | 2,215.5 | 3,608
Desktop | High | 1510 × 944 | 141 | 165,708 | 257 | 2,258 | 3,307
Desktop | Ultra | 1510 × 944 | 141 | 179,564 | 257 | 1,771 | 2,338
Phone | Performance | 489 × 1059 | 139 | 117,576 | 139 | 546 | 614
Phone | Balanced | 489 × 1059 | 139 | 144,544 | 140 | 545.5 | 703
Phone | High | 489 × 1059 | 139 | 165,704 | 275 | 1,663.5 | 2,377
Phone | Ultra | 489 × 1059 | 139 | 179,560 | 275 | 827.5 | 890

Render measurements cover the entrance, all six machines and the bar. Each timing includes drawing through GPU completion with ANGLE and Mesa software WebGL on a shared CPU. The first environment capture, readback, video and HTML are excluded. The same view at home was checked twice. Performance stays under 250 draws and 150,000 triangles. Balanced also fits. On High and Ultra the extra curves exceed that triangle target and a floor reflection brings the total over 250 calls at the entrance.

[All eight grids](room/) · [Frame costs](room/arcade.csv) · [Per-frame measurements](room/arcade.json) · [Counter, ceiling, poster and machine tap checks](room/navigation.json)

### Outside Spin Cycle

![Willow Place in both builds at dusk and after dark](desktop.jpg)

[Phone comparison](phone.jpg) · [All 32 street images](street/) · [Cameras and raw frame costs](frames.json) · [Compressed downloads by file](transfer.csv)

Both builds use identical cameras, weather, clock and seed. The pair of values in a cell runs from f46c7ed to cae9f90. Single values are unchanged. Draws and triangles are peaks across 18:00 and 22:00. The times are medians across six warm software renders per cell. The first load column sums compressed HTTP body bytes from local Next production servers for the initial World resources. Adding the entry to the street atlas and wiring up the controls adds 2,148 bytes. The six street cabinets and door together still cost two draws and 1,920 triangles.

View | Tier | Main draws | All draws | Visible triangles | Median ms | First MB
---|---|---:|---:|---:|---:|---:
Desktop | Performance | 55 | 57 | 54,055 | 237 → 297 | 2.9213 → 2.9234
Desktop | Balanced | 69 | 155 | 62,152 | 2,051 → 1,595 | 5.2936 → 5.2958
Desktop | High | 106 | 313 | 64,925 | 4,168 → 4,316 | 5.2936 → 5.2958
Desktop | Ultra | 106 | 313 | 64,961 | 5,693 → 3,808 | 5.2936 → 5.2958
Phone | Performance | 40 | 42 | 44,237 | 56 → 59 | 2.9213 → 2.9234
Phone | Balanced | 50 | 133 | 51,957 | 227 → 286 | 5.2936 → 5.2958
Phone | High | 75 | 275 | 53,826 | 298 → 323 | 5.2936 → 5.2958
Phone | Ultra | 77 | 276 | 53,912 | 382 → 379 | 5.2936 → 5.2958

### Credits and limits

[The Arcade](https://arcade.dude.work/) inspired the walk through the machines. [Vibe2Vibe](https://www.vibe2vibe.it/) inspired the zoom out into Raffi's room. Both appear in Blogroll → Inspiration. The bar uses the MIT [Playable Portfolio renderer and light bake](https://github.com/TheDudeCommits/playable-portfolio/tree/3b870e0e798f6abee550a0c4e09019917151d820), local CC0 materials, original Brooklyn screen prints and a hand-built soda counter. [Source and hash inventory](https://github.com/Raffi-Souren/raffi-online/blob/cae9f90ef36e6c946b1367537230100d61fdf557/public/world/assets/manifests/willow-arcade.json)

A physical iPhone, native Safari touch, heat and hardware GPU speed remain unverified. Software frame timings cannot predict live frame rates. The room grids precede an input-only fix that kept taps on the ceiling and posters from activating the bar.
