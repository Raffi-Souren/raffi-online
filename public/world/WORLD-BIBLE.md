# RAFFI WORLD — World Bible

## September 9 follow-up — current player and control contract

The historical verification section at the end describes the published db25e8a rebuild. The following character/gameplay pass retains its NYC music, sports, printing, missions and relationship consequences.

Player walk2.8m/s and run6m/s use phase-blended source clips; holdShift or double-tapW/Up on desktop, holdRUN on touch. On-foot mouse/touch look remains at the chosen bearing while stopped. J/PUNCH is a brief non-injurious startle interaction with no damage/death reward; contact is valid only on foot, and loading resets transients. Skateboards have their own7.2m camera pullback, a physical deck silhouette, independent rider/board kickflip and aligned rail catch/slide/hop-off. Vehicle chase/ownership and collision contracts remain intact.

The player has the supplied-reference-inspired full front/downward wavy hair, dark round acetate glasses, green polo and warmer skin. Named hosts are reserved from ambient selection; nearby conversation partners get detail priority inside the existing cap. Citizens use bounded sidewalk detours around static and dynamic obstacles; population count remains bounded.

Touch control ownership excludes pinch mixing; zoom uses explicit buttons and DRIFT is distinct from BRAKE. Typed negation/questions/quotes/conditions/mixed intentions never commit obligations. A completed story reports its actual outcome. Graphics recovery offers only supported actions and verified save information.

Current evidence:453tests/build pass; runtime/assets `a6ed3a22f9b96efd42cc35f0eb806ce8c19606da1bb27577872b53bcaef28ab7`. Review and provenance are in HANDOFF/JANK and `artifacts/raffi-world-review/index.html`. Keep historical/current browser pacing separate; no physical-phone or photorealism claim.

> Current contract: September 9, 2026. The user's NYC modernisation brief and later
> tone/conversation/music overrides replace the original Phase 0 art restrictions.
> Historical sections below describe source systems, not permission to undo working play.

---

## 1. The pitch in one line

A compact NYC game about music, friends, soccer, neighborhood life, ambition,
and the occasional bad decision. Modern browser 3D, a responsive third-person
camera, and short missions with understandable stakes.

## 2. Tone and conversations

Characters have their own lives and believable motivations. Allow sincerity,
tension, humor and quiet. Corporate satire is occasional Mainframe flavor.
Player-facing pursuit is the police: Heat, a patrol, an arrest. Internal
compliance IDs remain compatible. No blood or death: people a car knocks down
get up and run, an arrest is a fine and a walk, and no real department's name
or markings appear. Never "busted" or "wasted". Reply All Repaint stays a
background joke.

The first typed encounter is Last Crate: return a personal collection, cover the
gig with replacement records, or negotiate a handoff. Each branch must have real
playable objectives and a remembered later consequence. Data defines requirements,
rewards and relationship changes. Local intent parsing accepts paraphrases;
questions and ambiguity never silently commit. Optional replies and walking away
remain available. Save decisions; rewards are idempotent. Typing owns input.

## 3. NYC and Brooklyn

Recognisably Brooklyn-inspired, deliberately compressed rather than geographically
exact. Heights: brownstones, stoops, canopy and promenade. Downtown: Brooklyn glass
and stone, office lobbies and Mainframe. Nightlife: record shops, clubs, bodegas and
flyers. Yards: Red Hook/Navy Yard brick, docks and containers. Bowl: an original NYC
stadium neighborhood and playable pitch. Existing district, street and save IDs
remain stable; visible names can evolve deliberately.

World bounds: `x ∈ [-640, 680]`, `z ∈ [-460, 420]`. One unit is one metre.
Compass: `-Z` is north, `+X` is east.

### THE HEIGHTS — spawn, northwest bluff

Brownstone rows on a grid, cobblestone side streets, mature street trees. A
fenced waterfront promenade along the north edge looks across the harbour at a
skyline the player can never reach — it is a fog card, and it should always
stay one. A suspension bridge anchors the north edge and carries the expressway
off-map.

The player's apartment is here. It is the save point and the wardrobe. Quiet
ambience: gulls, distant traffic, one air conditioner.

### DOWNTOWN — glass core, northeast of centre

Financial district. Setback glass towers, hard-edged plazas, a corporate campus
with an enterable lobby. Streets are wide and shadowed. Pedestrian density is
highest here at midday and drops to near zero at night.

**THE MAINFRAME** sits beneath the largest tower: a basement of humming
cabinets, raised floor tiles, and punch-card corridors. Cold blue, fluorescent,
**no fog** — it is the visual opposite of everything above ground and that
contrast is the point. Entered via the campus lobby.

### THE STRIP — nightlife, south of centre

Neon, low buildings, wet asphalt. A record store with browsable crates. A club
with a functioning DJ booth. Late-night food. A surface parking lot that acts as
the world's most reliable vehicle spawn. Best district in the `night` grade and
the game should show it off there first.

### THE YARDS — industrial waterfront, east

Shipping containers stacked in seeded rows, gantry cranes, freight rail, chain
link, wide empty lots. This is the driving district: ramps, loading docks, long
straights, nothing precious to hit. Almost no pedestrians.

### THE BOWL — stadium, southwest

A stadium ringed by a parking sea. Tailgate lots, a spiral pedestrian ramp,
floodlight pylons visible from every district as a navigation landmark. The
interior pitch is accessible and hosts the penalty shootout.

### Connectivity

Surface arterials connect the five districts; Willow Place supplies the opening
local street. The elevated expressway remains an authored future route, not a
claim of current runtime connectivity. Any mission using it must first provide
continuous drivable surfaces, ramps, barriers and camera clearance.

## 4. Camera law

Perspective chase is the default. Preserve C/V/CAM cycling, Q/X orbit, Classic
ISO and Bird's Eye options. In every view a ride steers relative to itself (D
turns the nose right; backing up, it swings the tail right), never toward a
screen direction. Foot movement is camera-relative; the collision-aware
boom, drag look and frame-rate-independent damping keep the actor readable. Driving
uses damped chase, mild speed distance/FOV and look into turns. No automatic hood
switch. Space/E interactions and mobile controls preserve their established meanings.

## 5. Modern presentation and local assets

WebGL2 is the baseline. PBR materials with coherent albedo/normal/roughness, sun/sky,
shadows, plausible local lights, tone mapping, anti-aliasing and restrained bloom.
Modern daylight must hold up without fog hiding unfinished models. Geometry needs
complete sides/roofs, coherent scale, readable silhouettes and grounded contact.
Depth of field and motion blur default off. High-tier AO/CSM are measured options;
WebGPU is optional and must not become a separate world implementation.

Use small curated original/CC0 assets, local under assets with source/author/license/
modification/size/LOD manifests. Prefer 1K–2K maps and a provisional 10–20 MB first-play
transfer budget. Blender is optional if unavailable; use reproducible local scripts,
aligned Three GLTFLoader/SkeletonUtils, AnimationMixer and glTF inspection/validation.
Source-art previews are not acceptance evidence; verify appearance in the live game.

Auto conservatively chooses Low/Medium/High from capability and observed frame time
with hysteresis. Low targets mobile ~540p/30 fps; Medium ~720p–1080p/60 fps on a named
reference device. Report real resolution, effects, backend, median/p95 frame time,
visible/shadow/post draws and loading. Headless software GPU is correctness evidence,
not a consumer-device performance claim. Initial Medium scene goals <250draws and
<150kvisible triangles can be revised with measured visual benefit. Instance compatible
actors and spatially chunk static geometry. Near skinned characters are allowed.

### Colour grades

| Grade | Fog | Key | Shadow tint | Mood |
|---|---|---|---|---|
| `dusk` | `#E86A9C` → `#F4B26A` | `#FFE9C4` | `#3A2A55` | Magenta and amber sunset haze |
| `haze` | `#C9BE8E` | `#FFF4D2` | `#4A4530` | Daylight: balanced sun and sky, restrained haze |
| `night` | `#1B2340` | `#8FA8FF` | `#0C1024` | Wet asphalt, neon reflections |

Time of day cycles these. The pause menu can force one. A radio station can
override the world grade while it plays.

## 6. Heat and recovery

Five Heat tiers keep the existing pursuit rules and internal IDs
(`game/police-core.js` maps Heat to a tier). A police drone, an officer on foot
and escalating groups of white patrol cars with a red-and-blue bar and a siren
make the pressure visible. You are only arrested once you stop, crawl or are on
foot beside a patrol: a fade that says ARRESTED, a fine out of the wallet (never
more than you have), out of the car, the job you were on called off, Heat gone,
and you walk from where you stand. A patrol car that has pulled up and stopped
reaches a car's length past its intercept radius (the officers get out); once
you stop, the car pulling alongside closes in to make it.

Nobody pops in or out where you can see it. When the tier changes, units
already out stay on you; only the difference arrives, from a junction in the
spawn band the camera can't see (behind you, round a corner), already rolling.
Units no longer needed turn the siren off and drive, walk or fly away, and are
put away once out of sight and 30 m off, or lost in the fog past 190 m. One on
its way out turns back if the Heat climbs again. A repaint or the REPLYALL code
sends them off the same way; loading a save clears them at once.

People on the street make room for the police (`pursuitUnitNear` in
`pursuit.js`, `stepAside` in `game/npc-navigation.js`). Within their own flee
radius (6 to 9 m) of an officer on foot or a patrol car pulled up or crawling,
they step out of its way at a hurried walk: straight back from one standing
still, to a little past that radius, or square out of the path of one on the
move, 3.5 m off its line. Then they stand and watch it, and go back to what
they were doing once it is half as far again away, or gone. A car driving past
only moves people within 3.2 m of it, who step back off the kerb. A drone moves
nobody, nor does a unit heading off, and nobody in a shop sees any of it.

The nearest unit in earshot (48 m; a drone's speaker 36 m) shouts every few
seconds, over itself on the screen with a megaphone yelp, or at the screen's
edge on its side when it is behind you (`game/police-callouts.js`): PULL OVER!
while you drive, ENGINE OFF! once you stop, STOP RIGHT THERE! on foot, YOU'RE ON
CAMERA. from a drone. Calling it off, the last one in earshot says WE LOST THEM.
from a distance or STAND DOWN. if it is right there. Each tier's dispatch
caption plays once as the chase steps up; the units speak for themselves after.

Parking slowly inside a Reply All Repaint bay clears Heat and changes the car's
two-tone paint. Escape without contact also lets Heat decay. Active mission
waypoints take priority over repaint guidance. Corporate dialogue belongs around
Mainframe; neighborhood encounters have ordinary human stakes.

## 7. RADIO and the music-reactive city

Six stations, cycled with a button while driving. Each carries a `bpm` and an
optional `grade` override in `radio.json`. While a station plays, the world
quantises to its bpm: streetlight flicker, crosswalk signal cadence, club
lighting, and pedestrian walk-cycle phase. Changing the station changes the
city's tempo and colour. The record store crates unlock and reorder stations.

This is the DJ set as level design, and it is the cheapest large win in the
build: one clock, many subscribers.

## 8. REPLAY GHOSTS — the signature mechanic

Every NPC runs a small decision policy over a fixed tool set:
`walk`, `enter`, `talk`, `buy`, `flee`, `idle`. Every decision and resulting
action is appended to a ring buffer covering the last 90 seconds.

`REWIND` in the pause menu re-runs the buffered window with the same world seed
and the same policies, then draws the previous run's actor paths as translucent
coloured ghosts beside the new run.

What the player sees: NPCs overwhelmingly make the **same decisions** and
visibly take **different paths** to execute them. An overlay reads
`decision agreement: NN%` and `path agreement: NN%`, computed live from the two
runs.

**The divergence must be real.** It comes from honest non-determinism in
pathfinding tiebreaks and in collision resolution order, not from hardcoded
numbers. If the percentages are ever faked the mechanic is worthless.

## 9. Performance and simulation contract

The old 60k-triangle, 120-draw, 8MB and fixed-isometric limits are superseded by
section 5. Initial Medium targets are fewer than 250 total scene/shadow/post draws
and 150k visible triangles. A measured increase needs a visible benefit and an
explicit recorded decision. First-play transfer targets 10–20MB; decoded textures
and render targets are separate costs. Low targets about 540p/30fps on iPhone 12
class hardware; that claim requires a real sustained phone run.

Gameplay advances at 60Hz with at most eight catch-up ticks per frame. Extra stall
time is reported and discarded, avoiding a runaway backlog. Actor transforms and
camera focus interpolate between the latest simulation states; rendering restores
simulation transforms before collisions, save reads or subsequent ticks. Input
edges run once per display frame. Hidden/minimized games and modals do not accrue
catch-up time. Replay decisions and mission clocks use the simulation clock.

Measure a 60-second moving route after warm-up, recording browser/GPU, viewport,
internal resolution, median/p95, hitches, visible/shadow/post work, transferred
bytes and decoded texture estimates. Metal-backed headless Chromium on the Mac
is named hardware evidence, with the headless condition disclosed; SwiftShader
numbers are correctness evidence only. Neither establishes mobile thermal behavior.
The block consistency pass also requires a foreground browser run on the same
route and build, with document focus/visibility recorded. A screenshot's total
triangle submissions include shadows and must not be compared to visible-only
geometry or a differently framed/warmed route without explaining both conditions.

## 10. Glossary

- **Grade** — one of the three named colour LUTs.
- **Block** — one grid cell of a district's tile map.
- **Archetype** — a parametric family (building, vehicle, NPC) expanded by seed.
- **Tool** — one of the six verbs an NPC policy may emit.
- **Compliance** — the wanted level.
- **Fog card** — unreachable painted backdrop geometry, e.g. the far skyline.

## 11. Naming rules

NYC and Brooklyn references are welcome. Use a deliberately compressed city with
original businesses, characters, vehicles and music. Do not imply a precise street
reconstruction or import another game's branded assets. Internal district, seed,
mission and save identifiers stay compatible even when visible names change.

## Current gameplay additions and milestone order

Keep the existing eight-mission flow and fix regressions; do not rebuild systems
merely because older audits called them absent. First deliver one convincing block,
walking/car play and a second district. Then living traffic/audio, complete core loop,
Last Crate decisions, map/recovery and host/mobile verification. Broader effects follow.
Preserve Crate Quest and record-hunt rewards. Add tangible original/licensed sleeve and
flyer reveals (No Sleep: NYC Nightlife Flyers 1988–1999 is visual reference, not a raw
licensed art pack), and the user's real Ghost Deck demo as an optional embedded booth.
Saves include autosave/manual slots; active mission saves resume authored checkpoints.
The home yellow question block keeps its songs and opens clickable/typed game cheats.
Explicit map pins survive choosing a ride or subway travel. An active mission keeps
its own route; accepting a new story objective can replace a manual pin.

The current visual gate is one coherent daylight Brooklyn block: actual ordinary
traffic archetypes, closest-visible animated people, branching street trees,
recessed storefront displays and an intersection. Keep collisions/ownership,
story decisions and music discoveries intact. Prioritize nearby detail and cheaper
distance representations. Preserve walking/vehicle clearances and use a few
purposeful activities before adding population. Normal UI has contextual prompts,
a brief district arrival cue and no developer overlay or permanent perspective
player ring. Deliver matched camera before/after frames and uncut normal-input
walking/driving footage; fixture renders do not replace playable evidence.

Acceptance brief: /Users/rsk/Downloads/raffi-world-nyc-modern-rewrite-prompt.md,
plus subsequent user messages in this task. Keep reviewable changes on the feature
branch. Do not merge or deploy production without authorization.

The population addendum requires twelve distinct adult identities prepared in
Blender: actual fitted body, facial and garment geometry, varied hair, stable seed
assignment and recognisable near/far LODs. Colour swaps alone do not count as new
people. Preserve individual animation mixers and grounded movement. Source packs
stay outside the public payload; `tools/download-population-source.py` pins the
Blender runtime/MPFB revision and records source hashes. Review a front/side/walking
lineup and grayscale silhouette comparison before accepting the cast.

Waterfront Pickup is an optional connected park. Jules accepts typed or tappable
tennis/soccer/boxing choices; questions explain without committing. Tennis is first
to three with positioning, timing and placement. Soccer is a compact2v2 with useful
passing, supporting teammates and defenders. Boxing is friendly scored sparring
with distance, guard, stamina and counters. Each activity owns its camera/input and
freezes with pause or host interruption; exploration position and parked vehicles
stay intact. Practice/watch/abandonment grant no match result. Results save once,
and Jules remembers both wins and losses. All three choices must work before the
park is called complete. Use ordinary-input entry/play/exit and save/reload footage.

Mae's live-print table connects Raffi's documented NYC design/printing and popup
work to an optional making activity. Players choose original artwork, a poster,
record sleeve or shirt, and two inks; align the screens and pull coverage manually.
The actual offsets and ink coverage reproduce the saved edition, which can be
exported as a PNG. The first completed print unlocks FLIP SIDE, and Mae remembers
the latest format. An abandoned print grants nothing. Browser storage holds compact
validated recipes rather than image blobs. No paid assets or copied flyer-book
pages are required for this activity.

Reference access: the supplied X status URLs were retried during the September9
pass and returned403/cache misses or no indexed result. Do not attribute unseen
technical advice to those posts. The supplied Something Big world page is a
client-rendered visual reference. MPFB/MakeHuman source, the Quaternius animation
library and Three.js source are the inspectable implementation references; the
asset manifests record the exact inputs actually used.


## September 9 local verification

The completed local pass has 441 passing unit tests, a passing production build,
and matching runtime/asset fingerprints across the final street/park/sports
recordings and 182-view Medium complexity gate (145,491 visible triangles /
191 total draws). The accepted fingerprint is
`1d03e7d3c8ed0fa0abf79fb7cd1140422b5ef911f22ef6fad4095d1c2c7533a1`.

On the M4 Pro, the 60-second focused foreground routes measured 33.3 ms median /
34.9 ms p95 in every tier, with no frames over 50 ms. Metal headless measured
8.3 / 10.3 ms. A bare DOM animation and bare WebGL clear reproduce the same
foreground/headless pacing split. This is a measured session constraint, not a
claim of 120 fps foreground play or 60 fps certification. Low renders 916×572
at this viewport; Medium and High render 1440×900 internally. First-play local
transfer including warm-up was approximately 7.4–8.4 MB. Scene-material texture
estimates are approximately 61–106 MB; render targets, driver overhead and geometry
buffers are excluded. No sustained real-phone thermal result is claimed.

The review page, direct captures, uncut silent videos and machine-readable reports
are kept outside the public game payload at `artifacts/raffi-world-review/`. See
JANK.md for preservation evidence and remaining visual limits. No deployment is
included in this pass.

## October 30 feel pass (Phase 1: movement and collisions)

Walking keeps its 2.8 / 6.0 m/s contract but now has weight. `game/locomotion-core.js`
(pure, tuned in `data/movement.json`) accelerates toward the wanted velocity at
12 / 14 m/s² and stops at 16 m/s². Facing turns on an exact critically damped
spring capped at 540°/s walking and 360°/s running, so a 180° input plants and
pivots instead of popping. Reversing at speed brakes at 22 m/s² first. The body
leans into turns and tips forward when accelerating; animation rate is
stride-matched within 0.7–1.4×.

The walking player uses `slideCircle` (collide-and-slide) in `engine/physics.js`.
Motion is projected onto every surface already touched, so a wall keeps the
speed along it and a concave corner stops cleanly. A body that starts more than
5 cm inside a solid is pushed out first and counted in `slideStats.stuckEvents`.
`moveCircle` and `resolveCircle` keep their exact results for NPCs, cars and
street combat, and hash insertion order is unchanged for replay.

Collisions stay polite (section 2). Walking into someone is a brush, a stumble or
a sprint buckle by closing speed (`game/bump-core.js`). They are shoved 0.35–1.2 m,
turn to look, and push back a bounded share; a sprint adds a 1.5 s wary retreat.
Each person reacts once per 1.2 s. A bump never adds Heat, never hurts and never
knocks anyone down. Lamp posts, neon poles and signals sway on a damped spring
(at most 4°) in the merged city geometry (`engine/prop-wobble.js`, no extra draw
calls); hydrants and bollards clang. Car impacts over 2 m/s into the surface now
shake the camera and play a hit, louder over 9 m/s.

All juice goes through `game/feel.js`: shake is scaled by a 0..1 feel intensity
and dropped under reduced motion, which also zeroes the on-foot head bob. The
on-foot camera follows on a critically damped spring; cars keep the tight
follow. No effect changes simulation time, so there is no hit-stop and replay
determinism is untouched. Kickflips buffer a press for 120 ms and allow a pop
within 100 ms of rolling off a rail.

Evidence: `pnpm run test:world:feel` (in the release gate) measures wall slide,
corner hold, a sprint bump, a pole sway and settle, a car impact with reverse
escape, and reduced motion, all in simulation time. Frame-rate independence is
pinned in `locomotion-core.test.mjs` (30 vs 144 Hz) rather than in the browser,
where CI renders at a few frames per second.

## October 30 city life (Phase 2: radio, tapes, phone, Lab fronts)

**BADCO FM.** A seventh station (`BDCO` in `data/radio.json`) plays the real
BADCOMPANY mixes. The World never decodes audio itself. When it is embedded in
the desktop it asks the host with `raffi-world:radio-mix` (`play` / `stop`), and
`RaffiWorldWindow` plays a mix through the desktop's shared SoundCloud player
and answers with `raffi-world:radio-now` (the title, shown as a toast). Opened on
its own page, offline from the desktop, or while a story scene owns the music,
the station's synth plays instead (`hostPlaysStation` in `engine/audio-core.js`).
Cars remember the station they were left on and play it again when you climb back in.

**Tapes.** A cassette for every mix in `data/audio-library.ts` (24 today) sits on
sidewalks and stoops (`data/tapes.json`, ids and titles checked against the
library). Two instanced meshes draw the whole set. Walking within 1.4 m (2.3 m
in a vehicle) picks one up once: a pop, the pickup sound and a count. The found
list is saved under localStorage `raffi:tapes-found`, which the Lab's Tape Shelf
reads to stamp a gold sticker on that cassette. Finding a tape never locks or
unlocks a mix anywhere on the site. The first tape opens BADCO FM; after that the
remaining tapes show on the minimap and the world map.

**Raf's phone.** P, the PHONE button on touch, or the desktop Phone button opens
an XP-styled flip phone that pauses the street like the other overlays. Its apps:
Radio (tune any unlocked station, or turn it off), Tapes (your count; unfound
tapes show only their district), Contacts (whoever has work; picking one sets a
road route and objective), Lab, and Map. Escape, P or Close puts it away.

**Lab storefronts.** A lit sign for each Lab room stands on a sidewalk
(`labFronts` in `data/world.json`). Walk up, press E, and that room opens in the
desktop's Lab window (`raffi-world:open-lab`, slug validated against
`data/lab`). On its own page the room opens in a new tab. The rooms live on the
desktop, so the street points at them instead of copying them indoors.

**Clock and pins.** The HUD clock, phone clock and default sky grade follow
America/New_York time (`?clock=local` keeps your own; `?hour=` still forces one).
A click, tap or right-click on the world map drops a pin on the nearest street,
and the pin survives entering and leaving an interior.

Evidence: `pnpm run test:world:city` (in the release gate) walks up to a tape,
stands on it again, reloads, tunes BADCO FM on the phone with no desktop, opens a
Lab storefront, pins the map by right-click through an interior round trip, and
works the phone by touch. `city-life.test.mjs` covers pickup idempotency,
storage tolerance, BADCO FM's fallback rule, New York time across daylight
saving and the storefront slugs.

## November 16 street life (Phase 2b: cash, skills, gigs, texts, camera)

The city gives you things to do between missions, and remembers that you did
them. All of it is optional, none of it gates a mission, a mix or a tape, and
the tone stays section 2: nobody gets hurt and nothing is stolen.

**Cash and skills.** `game/life-core.js` (pure) and `data/life.json` hold the
rules. The wallet is whole dollars, never negative. Four skills grow with use and
have five levels: Legs (metres sprinted) lengthens the sprint from 12 s to 26 s;
Wheels (metres driven) and Board (metres skated, kickflips) raise the pay of
their own gigs by 5% a level; Hustle (gigs finished) opens bigger gigs. A new
level is a dry one-line toast. The profile is saved under localStorage
`raffi-world:life:v1`, apart from the save slots like found tapes, and a damaged
or foreign profile reads as a fresh one.

**Stamina.** Sprinting drains a meter that shows only while it is in use. Empty
means winded: a walk until it is back to 30%. It refills after 0.9 s of not
sprinting, faster standing still. A mission never drains it, so authored timings
are unchanged. Coffee at any food cart ($4) refills it and makes the sprint free
for 60 s.

**Side gigs.** Five gigs in `data/life.json`, each given by someone already in
the city, each starting at a gold ring on a sidewalk (E on foot) or from Gigs on
the phone. Crate Run (Bea) and Crosstown Run (Nico, Hustle 2) are timed
deliveries in stop order; Flyer Drop (Mae) is a delivery sized for feet or a
board; Waterfront Line (Jules) is a gate loop that only counts on a skateboard,
brings its own board, and pays for kickflips; Find the DJ (Lena) hides a pop-up
set at a rotating spot with no pin, only signal bars in the objective line. A
finish pays a base plus seconds left and tricks, both capped. Running out of time
or leaving the board ends it with no pay and no penalty. Best times are kept. A
mission or a loaded save drops a running gig.

**Texts.** Contacts text when something happens: a first tape, a gig won or
missed, a new level, a first coffee or photo. `texts` in `data/life.json` are
matched by event; a milestone skipped past still arrives, and each text is sent
once. A text never talks over the toast that caused it: it waits six seconds.
The PHONE button shows a dot while any are unread.

**Phone.** Four more apps: Gigs (pay, pitch, best time, drop), Texts, Me (wallet,
the four skill meters, the valet) and Camera. The valet ($20) drops the last car
you drove on the nearest open street. Tapes can sell a tip ($25) that pins the
nearest tape you are missing; each tape is paid for once.

**Camera.** The street holds still while you orbit within 12 m of yourself
(drag, arrows, pinch or scroll), with five looks: Street, Disposable flash, XP
Bliss, Sodium night and Mono zine. Looks are colour filters over the finished
frame, so they cost the renderer nothing and never touch the city's grade. Snap
saves a PNG of exactly that frame with a small raffi.computer stamp.

Evidence: `pnpm run test:world:life` (in the release gate) sprints until winded,
starts Crate Run from its ring and delivers it, buys a coffee, calls the valet,
reads the texts, takes a photo through the real download, reloads, and works the
phone by touch. It also checks every gig point and every tape against the
generated city (clear of solids, off the road). `street-life.test.mjs` covers
profile tolerance, levels, the wallet, stamina at 30/60/144 Hz, each gig kind,
pay caps, best times, text matching, and that every gig can be finished in its
time at a plausible pace.

## November 17 graphics pass (the best picture a device holds smoothly)

**Tiers.** Performance, Balanced, High and a new Ultra. Ultra draws at the
display's own density up to 1440p-class pixel counts, with three 2048
shadow cascades, full-resolution ambient occlusion and a 620 m view.
Players can still pick any tier in the pause menu.

**Auto.** Auto mode starts from what the GPU looks like
(`engine/quality-core.js`): High on a dedicated or Apple desktop GPU,
Balanced on integrated graphics and recent iPhones or Adreno 7xx phones,
Performance on other phones, and Performance with nowhere higher to go on
a software renderer such as CI's SwiftShader. Phones never try Ultra.
While you play, a governor watches frame times. Under steady slow frames
(over 21 ms for at least a second) it lowers the render resolution in 10%
steps to 70%, and only then drops a tier. After six seconds of steady
60 fps or better it raises resolution back, then tries the next tier up. A
tier that cannot hold is undone within eight seconds and becomes the
ceiling, remembered for this GPU on the next visit, so nothing flip-flops.
One long frame (a shader compile, a tab switch) is not a trend. The pause
menu shows what Auto settled on, e.g. "Graphics: Auto (High)".

**Image.** All post-processing is in `engine/post.js`:
- Anti-aliasing on every tier: MSAA on High and Ultra, FXAA (three.js's,
  vendored) on Balanced and Performance.
- A contrast-adaptive sharpen, clamped to the neighbourhood so it never
  halos, restores detail when the scene is drawn below screen resolution.
- Bloom is dual-filter over four or five levels, so neon tubes and lamps
  get a bright core and a wide halo. A Karis average stops one blazing
  pixel from flickering the whole glow.
- Ambient occlusion turns its sample spiral per pixel and is smoothed by
  a depth-aware filter, so it reads as contact darkening without rings.
- AgX tone mapping and the sRGB encode are done in our own shader (three
  only tone-maps output drawn straight to the screen). A one-step dither
  stops skies and fog from banding.

**Light.** three r183 retired PCF-soft shadows. The renderer now asks for
PCF with a radius (2 texels on Balanced, 2.5 High, 3 Ultra), which
samples a rotated disc for a real penumbra. Reflections come from a
generated environment that now carries the sun's glow and a seeded
skyline ring, lit windows and streetlight haze after dark, so car paint,
glass and wet streets reflect a city. Night ambient is lower (moon 0.7,
sky 0.82) so lamp pools, windows and neon carry the street. Texture
filtering is 16× anisotropic on desktop.

Evidence: `pnpm run test:world:graphics` (in the release gate) loads every
tier and checks it raises no WebGL or three.js complaint and draws the
passes it promises: FXAA where there is no MSAA, bloom levels, AO,
shadow maps and penumbra. It also checks that Medium stays under 250 draw
calls, that pictures are not blank, that Auto keeps a software GPU on
Performance, and that the governor shrinks the render target to 70% under
slow frames and restores it. `quality-core.test.mjs` pins GPU recognition,
start plans, learned ceilings, the resolution-before-tier order, probes
that get undone, cooldowns, 120 Hz displays, and that a single hitch does
not count.

## November 28 driving pass (steering, traffic, pursuit)

A walkthrough on main found the same key steering a car opposite ways
depending on which way it faced, cars that turned like cursors, traffic that
spent most of its time waiting, pursuit cars that never moved, and street
lights standing in junctions. This pass fixes the driving.

**Controls.** Every view steers a ride relative to the ride: W gas, S brake
then reverse, A/D steer, D turns the nose right and, backing up, swings the
tail right. Classic, Street 3D and Bird's Eye used to aim at a screen
direction while W/S stayed gas and brake. Street 3D drifts back behind the
car a moment after the last manual look. Driving reads keys and stick
square, so W+D is full gas and full lock; a small thumb nudge steers gently.
Boards and scooters still push off with any stick direction.

**Handling.** Cars follow a kinematic bicycle model: they turn by their front
wheels (so a parked car cannot rotate, and the tightest turn is about 4.6 m)
and lateral grip caps cornering at about 1.2 g for a sedan and 1.6 g for the
sports cars, beyond which the car pushes wide and the tyres squeal. Each
archetype has a wheelbase (0.6 of its length; a bus turns like a bus).
Steering eases to lock in about 0.2 s and recentres faster. The handbrake
scrubs speed and lets the tail come round. Reverse is a gentle gear capped at
15–27 km/h. Boards keep their nimble turn-rate model. The chase camera trails
a touch through turns.

**Traffic.** Junctions grant movements, not whole intersections: movements
whose paths never come within two half-cars of each other go together, so
opposite straights share a green and a queue platoons through behind its
leader; a left turn yields to oncoming straights, and a car that has waited a
whole cycle goes first. A car enters only when its exit holds it and every car
granted the same exit ahead of it. Cars follow the Intelligent Driver Model
(cruise, follow, stop smoothly at lines and for obstacles), slow into turns,
each at its own pace, and scan ahead along their own path, through the curve
of a turn. Routing never enters a road that can only end in a cul-de-sac. A
car stuck behind a stopped one passes it in the other lane when that lane is
clear well past the pass, and oncoming cars wait at the edge of a pass under
way, so two never meet head-on. A rammed car slides with the impulse, then
rejoins its lane or, if knocked too far, stays put as a parked car. Every car
on the street, pursuit units included, is an obstacle. Brake lights show
whenever a car slows.

**Pursuit.** Pursuit cars (17, 20 and 23 m/s at Heat 3, 4 and 5) drive the
streets on the player's car physics: A* over the lane network on traffic's
lane curves, starting from the street they are on, braking for each bend by
its curvature, three-point turns, backing out when pinned, overtaking inside
the kerbs, and holding their spot on arrival. Approach points beside or
around the player are snapped onto the street. Only close in with a clear,
car-wide line do they leave the lanes. Spawns sit on a lane facing the
shortest route to the player.

**Street lights.** Lights were spaced to each street segment's end, which put
the post in the crossing road at junctions (47 in the city). They now stand
on the corner pavement.

Evidence: `movement-controls.test.mjs` (every view and heading steers the
same way, no pivot, grip-limited cornering, reverse, handbrake, steering
rack), `mobile-input.test.mjs` (square driving axes), `traffic-core.test.mjs`
(ten minutes with no overlap, no stranded car and no wait over 30 s; passing
a parked car; passing against oncoming traffic both ways; shunts; a left turn
yielding), `pursuit-drive.test.mjs` (four multi-block routes over 92% on the
street, coming about, backing out) and `street-furniture.test.mjs` (no light
in a roadway). Ten simulated minutes on three seeds: cars moving 97–98% of
the time (was 51–87%), longest wait 7–9 s (was 154–544 s).

## November 28 phone, messaging and mission flow

A mission bot played DEAL CLOCK end to end like a person (real keys on
desktop, real touch on a phone) and tracked every message on screen. The
briefing could surface late in the middle of the drive, every passing line
took the full dialogue box, a thumb steering hard braked the car, and the
first mission sent the player behind a tower from a car parked facing the
other way. This pass cleans up that flow.

**Two weights of message.** A line the player must read (a briefing, or a
result on foot) is the full text box, waits for NEXT and goes to the front of
the line. Everything else (a tip, a call, a stop, a bark) is a subtitle:
the speaker inline, a line or two, gone in 2–5 s depending on its length,
typed fast. Pursuit barks play only into silence, ride tips play once a
session, and no more than three passing lines ever wait (the oldest drop).
A line to read takes over from a passing line at once, and any follow-up the
passing line carried still runs. A mission result (passed or failed) that
lands while driving is a call to drive through, because a box that waits for
NEXT would stop the car dead in the street; on foot it waits to be read.
Either way the HUD already shows the next step. Being caught is a caption
read during the hold and fade, and control comes back on its own. Compliance
barks are labelled POLICE. Toasts step aside only for a line to read, and one held longer
than 6 s is dropped rather than shown out of context; a repeat extends the one
showing. The EXIT prompt goes once the car is under way (above 3 m/s) and comes back
below 1 m/s. On a phone, subtitles sit just
under the map, clear of the objective, the buttons and the thumbs, and the
box names no keyboard key.

**Phone driving.** The stick steers; it is also the pedals only when pushed
mostly up or down (vertical at least 0.6 of horizontal, and past 0.12), so a
thumb steering hard with a slight sag never brakes. A held GAS or BRAKE owns
the pedals, and the stick only steers while one is held. Steering has one dead
zone, the stick's own 10% (a second one in the car code used to swallow the
first quarter of thumb travel), so a light thumb steers a little. Nothing on
the game page can be selected or long-pressed into iOS's copy / look-up
callout, so a held press or a double tap is always a press; text fields still
type.

**Routes.** The minimap routes from the nearest stretch of street the player
can reach in a straight line (not the nearest junction, which can be behind
them or across a building), along the network, and off at the street nearest
the goal. A goal close by, or along the player's street, is a straight line.
Pursuit cars use the same rule to get out of a plaza.

**DEAL CLOCK.** The four stops are an ordered lap of the Vantage block:
the loaner points east across open plaza at the first stop on the east
street, and each stop leads straight on to the next (north street, west
street, south street), one left turn each. CRATE DIG's parking-lot record (and
the story pickup on the same spot) sits on the pavement beside the building it
used to be inside.

**Walking, running and fights.** On foot the idle, walk, run and sprint clips
play together on one shared phase that turns with ground speed, so a planted
foot keeps pace with the ground at any speed, and each clip cross-fades into
the next between their authored speeds (1.85, 3.8 and 5.7 m/s): a steady walk
is all walk, a steady run all sprint, and only a change of pace blends. A
street jab plants the feet for its wind-up and strike and squares up to the
nearest person in front. A punched pedestrian flinches for a beat, turns and
speeds up; pedestrians accelerate and face the way they go. In the park
sports, footwork uses the same blend forwards, walks backwards when backing
off, and shuffles when stepping sideways.

## November 29 iPhone pass (taxi, tapes, HUD, sound, scraps, street stories)

**Cars stay facing their way.** Render interpolation (`engine/render-poses.js`)
puts back each object's exact Euler angles after drawing. Restoring the
quaternion alone made three.js re-derive (π, π − yaw, π) past a 90° heading,
and the next `rotation.y` write mirrored the object, so cars (and walkers)
heading that way flipped between two headings every step.

**A tape's mix plays on iPhone.** A World mix that has not started (Safari
holds a request with no tap behind it) starts on the next tap inside the World,
and the World says "tap the screen to hear it" if it is still waiting. The
World's own audio also unlocks on `touchend`/`pointerup`.

**A contextual touch HUD** (`game/hud-context.js`, rules in
`hud-context-core.js`). When nothing calls for them the secondary pieces fade:
zoom, radio, camera and the question block show while stopped, after a tap on
the view, after getting in or out and at the start; Phone also while a text is
unread; Heat, clock and cash also while there is heat and for a few seconds
after the cash changes; the objective also for a few seconds after it changes.
Driving leaves the map, Pause and the driving controls. A keyboard player keeps
the full readout. Two fingers pinch the camera. On an upright phone zoom sits
beside Phone, Heat folds to two lines, and toasts sit under the map.

**Footsteps and hits.** A step sounds when an animated foot lands
(`engine/player-character.js`), with distance stepping as the fallback; it is a
layered heel and sole, varied every step and heavier at a run
(`audio-core.js stepVariation`). Car hits layer a thump, the panel and a rattle,
with scrape, debris and glass on bigger ones, scaled by the hit.

**Some people square up** (`game/scrap-core.js`). This amends section 2's
polite collisions: each pedestrian has a fixed temper. Most still flinch, some
have a word, and about one in five squares up to a jog or sprint into them, or
to a jab: hands up, a line, telegraphed jabs that land only in reach and knock
you back a step, never down. Three clean hits either way, walking off, or 20 s
ends it; if they lose they back off. A bump still never adds Heat, and nor does
a jab in a scrap they started; jab a tough one first and it does.

**Street stories** (`data/street-stories.json`, rules in
`street-stories-core.js`). Six original characters stand around the five
districts with a three-part story each. TALK plays the next part when its gate
opens (some play time since the last part, or night: the city clock, the city
lit for night, or else five minutes of play); otherwise a short line says when
to come back. The last part may pay a thank-you. Map dots ring when there is
something new to hear. Progress saves the part reached.


## November 29 evening pass (Raf's look, shops, the train, the gig)

**Raf's look** (`engine/player-look.js`, rules in `player-look-core.js`,
wardrobe in `data/looks.json`). Raf walks out in a plain white tee, stone
chinos, thin gold wire frames and a trimmed beard with a clean neckline. The
GLB is never edited: at load every texel of the baked map is given the body
part its triangle belongs to (refined per texel from the bind pose, so the tee
strip and the waist have straight edges), then garments are repainted by body
part with their baked shading kept. The baked acetate frames are found as dark
connected head geometry and left out of the triangle list; thin rims (or
shades) ride the head bone, as does any cap, fitted from the hair's extent.
Pieces are original: no brands or logos. The consignment rack's runway fits
(painted work jacket, raw-edge blazer, shell with reflective bands, split-toe
boots, shield shades) are original takes on the look, not copies.

**People go down** (`game/knockdown-core.js`). This amends section 2 again: a
sprint into someone often puts them on the pavement, a run sometimes, a jab
about half the time, a second jab always, and the jab that wins a scrap. They
tip over from the feet away from you, lie a beat, get up and keep away. Tough
ones square up instead; story characters stay standing; nobody is hurt. A shove
is still an accident: no Heat, and once up they carry on. A jab costs Heat as
before and leaves them wary.

**Street names.** The grid is Brooklyn: Hicks, Henry, Clinton, Court, Vantage,
Smith, Columbia, Van Brunt one way; Montague, Fulton, Atlantic, Bergen, Union,
Prospect the other. The HUD names the street you step onto; the map labels all.

**Shops on Atlantic Ave** (`game/storefronts.js`, `game/shops.js`). Fresh Line
Barbers (Heights) and Atlantic Ave Thrift (Downtown) have shopfronts and rooms.
Every cut is paid for and leaves you fresh: gig clients tip 25% more for ten
minutes and passers-by notice. The thrift sells vintage, the consignment corner
the runway pieces, and the mirror changes you into anything you own.

**The Hudson Line** (`game/upstate.js`, rules in `finds-core.js`, data in
`data/finds.json`). Atlantic Terminal sells a $6 round trip upstate to the
Hudson Antique Barn: a few seconds out the train window, then four record
crates and a clothes rail to dig once a trip each, for an invented record for
your crate, a one-off piece (found nowhere else), or a few dollars from June.

**The DJ gig** (`game/dj-gig.js`, rules in `dj-gig-core.js`). Marisol books you
the first time you pass Casa Estrella on Bergen St (♪ on the map). The booth opens the user's real Ghost Deck full
screen with a set clock and crowd meter over it; the desktop mix and the city's
radio step aside. The game only knows how long you played: a minute or more
pays by the minute (capped at six), half again for a full crate, plus fresh-cut
tips. The crowd is six townspeople on the dance clip.

**Playtest fixes.** A station you pick stays picked through jobs and cars;
driving shows MPH; locked stations say how to unlock them. A standard gamepad
plays it (`engine/gamepad-core.js`): left stick moves or steers, right stick
looks, triggers are the pedals, A interacts, B runs or brakes, X punches, Y is
the radio, RB drifts, LB changes the view, Start pauses, Select is the phone.

## December 5 street pass (SET TIME, clocks, run-overs, police, damage)

**SET TIME** (`game/set-time.js`, rules in `set-time-core.js`). The booth takes
the whole screen: records slide down three lanes (Deck A, FX, Deck B) onto the
decks. (The music and its sync are now the set's own song: see the evening
pass below.) A count-in, four bars of grace, stray taps free, a crowd meter that
drains slowly with misses; pause, walk off, a graded result card. Pads, A S D / J K L / arrows, and a gamepad's X A B. The mission
hears the verdict when you leave the card. The old booth counted every beat you
didn't press as a miss and was lost in about three seconds.

**Mission clocks bind.** A clock on screen is a deadline: at zero the job fails
and Nico calls. CRATE DIG gets 6:00 and BLACKOUT 7:00 so they can be beaten on
the streets. SET TIME shows none; its music is the clock.

**Run-overs** (`game/car-hit-core.js`). Below 3.5 m/s a car noses up to people
and stops. Faster, street pedestrians are thrown along the bumper to their side,
fall (knockdown-core), get up and run; the car loses a tenth of its speed. It
costs 10–24 Heat by speed, so two hard hits bring a patrol car. Story
characters, hosts and anyone squaring up stay solid.

**Police** (`game/police-core.js`, `pursuit.js`). See §6. Jabs feed the same Heat.

**Damage** (`game/car-damage-core.js`, `car-damage.js`). Crashes over 4 m/s dent
the car, more the harder; past half it smokes, past four fifths it pours dark
smoke and loses up to 45% of its top speed and half its pull, and at full the
engine quits. Damage takes the engine's pull, never the brakes: a car going
faster than its beaten engine can manage stops pulling and rolls on, and one
that dies at speed coasts to a stop rather than halting on the spot. A bar
under the speed shows what is left; a Reply All Repaint bay fixes it for free.
Damage belongs to the car.

## December 5 evening pass (SET TIME's song, streets, knockdowns, police)

**SET TIME plays its own song** (`game/set-time-song.js`). UNION ST STRUT is an
original funk track, 112 BPM in E with a light swing, synthesized in the
browser from code: a stick count-in, then intro, groove, build, drop, breakdown
and an outro with a crash. Every record on the chart is a hit you hear: Deck A
is the bass, FX the snare and claps, Deck B the clav, horns and organ (kick,
hats and scratches play on their own). The whole song is scheduled ahead on the
audio clock (`engine/audio.js` `startTrack`), so it never drifts from the
records; a miss drops that deck's part out of the mix until your next hit
brings it back. The beat you play to is the one you hear: the clock is the
audio output's own, smoothed, and a Sound sync setting on the ready card
(−150 to +300 ms, kept on the device) covers Bluetooth delay. The result card
says how early or late you ran on average and, if it looks like the speaker,
what to set. The station waits while the song plays, then picks up where your
dial is; the set never changes your station.

**Streets clear of buildings.** The club now stands north of Union St (its door
and queue follow the `club-door` spawn point), Casa Estrella's front sits back
off Bergen's sidewalk, and its door lets you out on the pavement.
`tools/street-clearance.test.mjs` keeps every shopfront, landmark frontage and
street door off the asphalt and sidewalks.

**Knockdowns like a body** (`game/knockdown-core.js` keys, laid on the skeleton
by `engine/knockdown-pose.js`). This replaces the stiff tip-over of the November
29 pass. The hit snaps the head and chest back and carries them half a metre;
the knees buckle so they sit before they go back, hands reaching behind; the
back meets the pavement at 0.68 s (the thud) with a small rebound while the legs
swing up and flop; they lie flat, breathing, one arm out and a hand to the head.
They get up in stages: up on an elbow, sit up on both hands, feet under them
leaning over the knees, a push up and a wobble. 3.33 s in all. The feet and
hands are placed with two-bone IK on the ground under the hips; the rig turns
about the hips, not the feet. Nobody is hurt.

**Police arrivals, departures and shouts.** See §6.

