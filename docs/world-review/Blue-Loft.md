# The Blue Loft · approval brief

**Proposed location — Brooklyn Heights, above Willow Place.** The goal is one coherent daylight block near the existing home and promenade. No block has been built yet. Keep the street, district, save and mission IDs. The rooftop photograph in the comparison below uses the nearest existing roofs.

[Back to the evidence](README.md) · [Original one-page plan](Raffi-World-Plan.pdf) · [Fieldbook with five district studies](Raffi-World-Fieldbook.pdf)

## A first minute worth playing twice

A keeper whistles from a blue pigeon loft. A flock crosses a fire escape. Take the quick route over the roofs, find the back stairs, or leave him to his morning. Miss a jump and catch the awning below. Try again without a load screen. Reach the keeper and he remembers how you got there.

> “You took the stairs? Smart. They fly here for the bread, too.”

He taps the loft twice. Echo his rhythm to call the birds down, using his hands as a cue with the sound off. Follow their flight at dusk to a garden across the alley. Leave the conversation at any time. No activity starts until the player accepts.

**One hero.** Play as Raf throughout, with his current white tee, stone trousers, trainers and gold frames on a fresh start. Keep saved wardrobe choices, including the green polo. The figure at the waterfront illustrates mood and is not a proposed replacement for Raf. Favor readable, warm, stylized characters and buildings, believable scale and light. Avoid promising illustrated face detail or filling every street with props.

**Connect the room.** For a first visit from the window’s “Head out to Raffi World” route, frame the same bridge from the promenade, then lead the eye inland with a passing flock. Preserve the normal front-door route, saved position, active missions and return locations. No forced camera move under reduced motion. This connection is a proposal for review.

## What counts as done

| Acceptance check | Playable proof |
| --- | --- |
| Three routes to the same roof | One assisted stair path, a fire escape with a vault and ledge pull-up, and a faster scaffold and pipe route crossing two roofs. Each works from the street without teleporting. |
| Responsive movement | Short and held jumps differ. A buffered press and a late press near an edge work once. Land with a readable crouch. Preview the landing before the apex and keep it visible on a phone. Slide under a barrier, climb until stamina runs low, recover on a landing. |
| A safe way back | Use a windbreaker to slow a descent. Read the wind from laundry. Walk down the stairs as an alternative. A missed catch returns control on an awning or the street without trapping the player or forcing a reload. |
| One keeper and three secrets | A folded note under the rail, a painted feather behind a water tank and the garden at dusk. Let the keeper teach the two-tap call or offer a hint. Leave, retry, save and return. A discovery pays once, and no secret blocks progress. |
| Continuity | A complete visit from the room preserves audio, camera preferences, keyboard focus, saved clothing, old slots and mission progress. Test a return from an activity and the no-WebGL recovery screen. |
| Cost and evidence | Keep Performance within its existing cost and gate new effects at Balanced or above. Check the existing Balanced limit of fewer than 250 total draws and 150,000 visible triangles. Report peak and sustained measurements for all tiers alongside startup bytes. |
| Proof of play | Supply uncut, ordinary-input video from street to roof and back on desktop and touch, including a missed jump, retry, conversation, secret and safe descent. Capture a second route and a save reload. Disclose device, rendering tier and any emulation. Do not substitute a debug camera for play footage. |

Each pure movement rule needs tests, including timing boundaries at 30, 60 and 120 Hz. Extend the feel smoke. Run all eleven World browser checks, full tests, lint and build. Deliver matched before/after frames, a cost table, a changelog entry and remaining device checks in its own PR. A real iPhone run is required to claim iPhone speed or touch feel.

## Visual targets by tier

These are targets for later phases. The stills show what runs on main at `40b7c50`. Game captures share a pose within each set. Concept artwork suggests a direction and does not guarantee visual fidelity. All routes, cues, people and secrets must be playable at every setting.

| Tier | Willow Place and loft | Waterfront | Night corner |
| --- | --- | --- | --- |
| Performance | Simple silhouettes, a readable blue loft, low-detail flock and keeper gestures | Static skyline card, supported bridge and clear railing | Painted windows and a prelit sign. No new weather or reflection passes. |
| Balanced | Warmer light, layered windows, moving cloud texture and a few nearby details | Distant skyline, graded water and bridge bulbs | Lamp spill, rain, darker paving and broken roughness. No live reflections. |
| High | Detailed nearby props, sharper clothing edges and directional shadows | Broken reflections of the skyline and lights, with distance haze | Selective neon and headlight reflections in puddles. Test cost first. |
| Ultra | Higher shadow resolution and denser detail only within measured limits | Longer sight lines and more detailed water at the same shore | Refine reflections and wet edges within the frame budget. No always-on blur. |

### Rooftop approach

![Concept and four camera-matched tier views over Willow Place](comparisons/rooftop.jpg)

### Promenade approach

![Bridge concept and the closest four game views from the existing railing](comparisons/promenade.jpg)

### A light on the corner

![Corner concept and the four tiers from the original source camera](comparisons/night-wash.jpg)

The gameplay proof belongs to the future Blue Loft PR. These are frozen views from the original renderer running in software, without the HUD. [Camera and rendering details](comparisons/capture.json)
