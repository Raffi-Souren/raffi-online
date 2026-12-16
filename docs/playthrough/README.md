# Blue Loft, Willow Arcade and the East River

## A thumb press at Blue Loft

[PR #109](https://github.com/Raffi-Souren/raffi-online/pull/109) fixes an extra click sent when you lifted your finger. In Chromium at 390×844, holding Pause, Phone and Board for 110 ms each produced a click on the next screen with the previous input code. With the patch, all three actions worked and the extra click disappeared. [Input events](loft/buttons.txt) · [Unbroken trip log](loft/phone-stairs.json)

| Note after release | Calling Hagop’s pigeons | Back after reloading |
|---|---|---|
| ![Ani's note](loft/folded-note.png) | ![Hagop](loft/pigeon-call.png) | ![Back on the street](loft/continued-after-reload.png) |

The touch route took the stairs, opened the note, spoke to Hagop, called the pigeons, missed a jump, climbed back from the awning and glided down to the street. The saved player and the reloaded player both stood at (−481.09, 0, −162.13).

## A free ride or six gates

Board at East River Landing. The small arrow points to another fishing spot, while the second line tells you what you can catch where you are. The orange gates belong to **Start buoy run** in the log. The first one starts the clock. A missed gate now points back over the correct shoulder.

| Desktop, before | Desktop, free ride | Desktop, buoy run |
|---|---|---|
| ![Old ride](../east-river/browser/desktop-cruise.png) | ![Cruise](browser/desktop-cruise.png) | ![Gates](browser/desktop-run.png) |
| **Phone, before** | **Phone, free ride** | **Phone, buoy run** |
| ![Old ride](../east-river/browser/phone-cruise.png) | ![Cruise](browser/phone-cruise.png) | ![Gates](browser/phone-run.png) |

### East River Three

Find bluefish in open water, striped bass in the shade of the bridges and summer flounder at the piers. Cast in the gold band, tap at the dip and hold in the lulls. The release cue stays up until the fish stops pulling and tension drops. The same line can still snap. Your best lengths and run time last through trips ashore in the same city session. Reloading the World starts a fresh log.

| Catch | Catch log |
|---|---|
| ![48 cm bluefish](browser/desktop-caught.png) | ![Bluefish stamp](browser/desktop-log.png) |
| <img src="browser/phone-caught.png" width="285" alt="40 cm bluefish"> | <img src="browser/phone-log.png" width="285" alt="Phone fishing card"> |

Both desktop and touch runs caught a fish, reopened the card, resumed with Space, returned to shore, reboarded through the phone, checked the same length and switched between gates and free ride. Losing boat graphics returned to the same street. Losing city graphics brought up [desktop](browser/desktop-recovery.png) and [phone](browser/phone-recovery.png) recovery.

### Matched renders at 18:00

[Measurements by tier](river/summary.md) · [Pooled timings](river/summary-pooled.csv) · [Per-view measurements](river/views.csv) · [Transfer ledger](river/transfer.csv)

| Performance, same camera | Before | After |
|---|---|---|
| Desktop | ![Before](river/before/desktop-performance-18-turn.jpg) | ![After](river/after/desktop-performance-18-turn.jpg) |
| Phone | <img src="river/before/phone-performance-18-turn.jpg" width="250" alt="Before"> | <img src="river/after/phone-performance-18-turn.jpg" width="250" alt="After"> |

The [old](river/before) and [new](river/after) views replay the same steering at the dock, on the turn and with a striped bass. Buoys disappear on a free ride. All eight paired fish renders match exactly. The first phone Performance timing was unusually slow in the revised version. The table includes that trial and reports the two repeat runs separately. World startup adds 588 compressed bytes and boarding adds 1,532.

## Getting back from Willow Arcade

The repeat trip opened the desktop game shelf, entered the World, selected Arcade, checked all six games and returned immediately. It then reopened Arcade, waited 8.5 seconds after the six games appeared and went back again. Both visits retained the original city iframe and document in the revised version. A cold start can finish drawing the first city frame after Back.

| Chromium viewport | First return, before → after | Second return, before → after |
|---|---:|---:|
| Desktop 1280×900 | 0.18 → 4.79 s | 15 s timeout → 8.58 s |
| Phone 393×852 | 4.39 → 1.27 s | 15 s timeout → 7.40 s |

These are individual diagnostic runs with CPU sampling enabled. The first desktop return got slower in this pair. The second still took seconds on software graphics. On the old build the site received Back, then removing the 3D iframe took about 53 seconds on desktop and 71 seconds on the phone viewport. The follow-up limits pending frames and texture filtering on software renderers. Hardware graphics retain their settings. The city can prepare saves and register the race while hidden. It waits to draw until visible.

| Willow Arcade | Before | After |
|---|---|---|
| Desktop | ![Before](../willow-arcade/browser/desktop-aisle.png) | ![After](browser/desktop-aisle.png) |
| Phone | <img src="../willow-arcade/browser/phone-aisle.png" width="250" alt="Before"> | <img src="browser/phone-aisle.png" width="250" alt="After"> |

The cabinet test also launched Overtime and Borough Grand Prix, returned to the same city, deliberately lost the Arcade graphics context and used Retry 3D. [Desktop recovery](browser/desktop-arcade-recovery.png) · [Phone recovery](browser/phone-arcade-recovery.png)

## Test limits

These checks used software WebGL and synthetic keyboard, pointer and touch input. No physical iPhone, Safari audio unlock, hardware GPU speed, temperature or battery testing. Browser images show normal controls. The matched render series isolates the scene without the interface.
