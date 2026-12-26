/**
 * CHANGELOG.txt in the Start menu: what's new on the site, newest day first.
 * Add a line whenever something ships — a mix, an experiment, a tweak or a
 * fix — so the site reads as somewhere someone still works on.
 */

export type ChangeKind = "new" | "mix" | "tweak" | "fix" | "retired"

/** Somewhere on the desktop a line can open. */
export type ChangeLink = "articles" | "room" | "radio" | "news" | "scores" | "talks" | "lectures" | "studio" | "world" | "games" | "blogroll" | "system" | "replay" | "startup" | "about"

export interface Change {
  kind: ChangeKind
  text: string
  open?: ChangeLink
}

export interface ChangeDay {
  /** New York date, YYYY-MM-DD. */
  date: string
  changes: Change[]
}

export const CHANGE_KINDS: Record<ChangeKind, { mark: string; label: string }> = {
  new: { mark: "+", label: "New" },
  mix: { mark: "♪", label: "Mixes" },
  tweak: { mark: "~", label: "Tweaks" },
  fix: { mark: "✓", label: "Fixes" },
  retired: { mark: "–", label: "Retired" },
}

export const CHANGELOG: readonly ChangeDay[] = [
  {
    date: "2026-12-26",
    changes: [
      { kind: "tweak", text: "East River racers pull harder through the gears and swing out to pass. Your car gets sharper steering, stronger brakes and a closer chase camera that looks into turns.", open: "world" },
      { kind: "new", text: "Pick any fighter in Stoop Fighter and play Stoop Ball on Red Hook Pier. Guard to set up a jump smash or sneak a low shot over the line.", open: "world" },
      { kind: "new", text: "After Bea’s last drop, chop Ray’s bass and tap in your own drums. Save a cut to play again at the B-Side listening booth.", open: "world" },
      { kind: "tweak", text: "East River rivals run faster. Start with a fresh engine and keep driving through hard hits all the way to the flag.", open: "world" },
      { kind: "fix", text: "Both fighters’ health bars and the clock stay in sight on phones, including when you play Stoop Fighter from Mash.", open: "world" },
      { kind: "new", text: "Catch the edge of the roof in Mash, then vault or counter. In Block Party Brawl, hold Pulse while moving and release on gold to send a crowd flying.", open: "world" },
      { kind: "tweak", text: "Borough Grand Prix opens on the Five Borough Cup. Willow Place now pours Dogfish Head 60 Minute IPA, Guinness Draught and Peroni Nastro Azzurro.", open: "world" },
    ],
  },
  {
    date: "2026-12-25",
    changes: [
      { kind: "fix", text: "The bell waits for both fighters, even on a slow connection. Win downstairs and you get room to land on the roof with your sound settings intact.", open: "world" },
      { kind: "new", text: "Super Mash Bros and Stoop Fighter are one building now. Pick the roof or the stoop from the same cabinet. Get knocked off the roof and you land on somebody's stoop: win one round and you climb back up with a life.", open: "world" },
      { kind: "new", text: "All twelve Stoop Fighters are rebuilt from the ground up: a selector in a satin robe, a courier samurai, a lion king, a gold-cracked rhino. Real cloth, moving hair and their own stances. The old corny ones are gone.", open: "world" },
      { kind: "new", text: "Stoop Fighter has proper health bars: they empty away from the clock, light up what the last combo took and leave the rest red. Rounds are gold 45s, combos are counted and a knockout says so.", open: "world" },
      { kind: "fix", text: "Old saves can get back on the road by the stadium. The gold line steers around the tailgate, and the map lists red smoke races first.", open: "world" },
      { kind: "new", text: "Downtown has a street life: a greenmarket on Montague, shops along the bottoms of the towers, a dog run, a square with a record for a fountain, and a garage dressed as a cassette. Its spools turn while your radio plays.", open: "world" },
      { kind: "new", text: "Sundown Pictures shows a film on the wall on Smith after dark. It stars Marni. Bring a chair or borrow one.", open: "world" },
      { kind: "new", text: "Red Hook is a working waterfront again: a freighter at the dock, brick stores, food trucks, a farm, a ball field, and ten silos that light up to whatever you have on the radio. There are benches.", open: "world" },
      { kind: "new", text: "The old dock railroad shows through the stones in Red Hook. On Yard Run, trust the rails: they lead from one stop to the next.", open: "world" },
      { kind: "new", text: "It’s match day every day in the Stadium District: a beer garden, a gate you can see the pitch through, scarves on the fence and murals round the ground.", open: "world" },
      { kind: "new", text: "The shops look like themselves now. The barber’s has a face and a flat top, the thrift store hangs a coat the size of a van, Casa Estrella has its patio and a wall of cards with Marni on one, and Atlantic Terminal’s clock is right.", open: "world" },
      { kind: "fix", text: "Mash keeps playing when your thumb slips between buttons. Fly in with a kick or hold down and Mash to slam the roof. Stoop Fighter now opens straight from the arcade floor.", open: "world" },
      { kind: "tweak", text: "Stoop Fighter has a four-match Arcade ladder. Pick a fighter, size up the next rival and work up to the final. Stripes and Roar have new faces and all twelve have new fight gear.", open: "world" },
      { kind: "new", text: "At Willow Place Arcade, pick one of 12 Stoop Fighters, shuffle in and land a knockout. Try Super Mash Bros, Pocket Prizes, the Five Borough Cup, new Block Party rivals, coffee in Dead Wax and survival in Alien vs Predator.", open: "world" },
      { kind: "new", text: "The arcade bar pours. Three beers, three wines and an egg cream, each beer and wine named for a machine. Take a sip, or carry the glass over and set it by the screen.", open: "world" },
      { kind: "new", text: "Raffi’s front door has a second way out: straight across the street to the arcade bar.", open: "room" },
      { kind: "new", text: "Dre is in at Fresh Line Barbers and Pilar has the counter at Atlantic Ave Thrift. Both have opinions.", open: "world" },
      { kind: "new", text: "The four stops on Deal Clock are real corners now: brownstone streets, a lit lobby behind each door and the address painted on the end wall. Up the block, windows come on one by one at dusk.", open: "world" },
      { kind: "new", text: "Earl, Moss, Ida and Teo wait at those doors. They wave you in, and the envelope flies from your window to their hand. Come in hot and it lands on the sidewalk.", open: "world" },
      { kind: "new", text: "Marisol is behind the bar at Casa Estrella, under cut paper and a star. Tacos are $3 until you play her patio. After that they’re on the house.", open: "world" },
      { kind: "tweak", text: "A game you start on the arcade floor now hands you back to that machine. Back to city sits right beside it.", open: "world" },
      { kind: "tweak", text: "On phones, the arcade’s start cards talk about the stick and the buttons, and Borough Grand Prix opens at its title when you hold the phone sideways.", open: "world" },
      { kind: "tweak", text: "On phones, Dockyard’s crew orders sit under your thumbs and Dead Wax’s pause button is big enough to hit.", open: "world" },
      { kind: "tweak", text: "Walk over from tennis or soccer and ride the waterfront board straight up the quarterpipe. Catch the rail on the way back and roll out through the new gate.", open: "world" },
      { kind: "new", text: "Follow the red smoke to race three or five cars through Brooklyn. Run two laps on the Waterfront, hit Nitro on the straight and spend your winnings on a new ride or upgrades at the Crib Garage.", open: "world" },
      { kind: "tweak", text: "Tire smoke is smoke now: soft, ragged, and as dark as the street it hangs over.", open: "world" },
      { kind: "tweak", text: "When traffic boxes in a patrol car, an officer gets out and walks over to your window.", open: "world" },
      { kind: "fix", text: "A notice that comes round again while someone’s talking no longer gets lost, so you’ll hear when your engine’s done, even mid-chase.", open: "world" },
      { kind: "fix", text: "The gold line on the map goes round a lawn full of chairs now, not through it. It also stops changing its mind when you take a turn wide.", open: "world" },
      { kind: "fix", text: "On a computer, job briefings are back in the full box at the foot of the screen, with a Continue button you can read.", open: "world" },
      { kind: "fix", text: "No more black shape that could bloom over a street on the higher graphics settings.", open: "world" },
      { kind: "fix", text: "The camera ducks under the lights outside Sunrise Deli and its neighbors, so nothing crosses your view at the door.", open: "world" },
      { kind: "fix", text: "Clip a parked scooter or skateboard and it skids out of your way. It used to stop a car dead.", open: "world" },
      { kind: "fix", text: "Wedged between two stopped cars? Keep your foot down and they roll out of your way.", open: "world" },
      { kind: "fix", text: "On Blackout night, Lena steps out from behind the road sign, and a relay offers its button only once the patrol is off your tail.", open: "world" },
      { kind: "fix", text: "Long texts in Raffi World show every word.", open: "world" },
      { kind: "tweak", text: "On phones, tap anywhere on a story in News to open it, and links in Notes are easier to hit.", open: "news" },
      { kind: "fix", text: "Downtown Dig’s start button and Minesweeper’s squares fit small phones held sideways.", open: "games" },
    ],
  },
  {
    date: "2026-12-24",
    changes: [
      { kind: "tweak", text: "On a skateboard, tap to adjust your line or hold to carve. Raf leans into the turn and the camera follows the bend, even when you ride switch.", open: "world" },
      { kind: "fix", text: "On Bedford, dancers find the beat again after a bump. Walk around the decks and speakers, or step up from the street to DJ an encore.", open: "world" },
      { kind: "tweak", text: "The East River button on Raf’s phone now points you to the street races and the boat.", open: "world" },
      { kind: "new", text: "Look for RAFFI on the blue door on Willow Place. Step into the Zoom Out apartment and choose Outside to come back to the same stoop.", open: "world" },
      { kind: "fix", text: "In Slow Jam, the hatchback sits on all four tires. Pull over at the drop with room on the right and the engineer opens the door and walks away.", open: "world" },
      { kind: "tweak", text: "Raf plants his feet when a briefing starts, lands each running stride and keeps his wrists steady through a jump.", open: "world" },
      { kind: "tweak", text: "On Willow Place and Bedford, look into the shop windows, walk under the scaffolds and catch the afternoon light on weathered brick and worn curbs.", open: "world" },
      { kind: "tweak", text: "Raf and the neighbors wear soft folds and layered sleeves. Watch the light move across a passing car’s windows and flared wheel arches.", open: "world" },
    ],
  },
  {
    date: "2026-12-23",
    changes: [
      { kind: "fix", text: "Retry always gives you the race back. Wreck the car or pick up Heat and one tap puts you on the line again, patched up and with nobody after you.", open: "world" },
      { kind: "tweak", text: "Walk into Casa Estrella, the barn or any of the small shops and you see the room, not the back of your head.", open: "world" },
      { kind: "fix", text: "On phones, race results stay clear of your Heat, cash and messages, and button labels keep to one line when you turn the phone sideways.", open: "world" },
      { kind: "fix", text: "Change station inside a shop during Blackout and it switches right away, not when you walk back out.", open: "world" },
      { kind: "tweak", text: "Race rivals wear their own crashes now. If Gus ploughs into a parked truck, his nose folds and he slows down a little.", open: "world" },
      { kind: "fix", text: "Dig three cuts from The Long Way Home, then follow the B-Side map to Otis’s drum count-in. Find the lit yard door, a working front exit and the scooter on both wheels.", open: "world" },
      { kind: "fix", text: "Leave Crate Quest and come back in the same tab with your records and your spot. Zola and Milo point out what’s missing, and Bea remembers the set you brought Mara.", open: "world" },
      { kind: "fix", text: "Start Crate Dig with Mara’s pixel record hunt, then meet Bea in 3D. Keep your bag through a refresh, walk straight down the aisle and replay Crate Quest from Phone → Missions.", open: "world" },
      { kind: "fix", text: "Find Bea across the bins at B-Side. Read the groove on each white label, follow Lorna’s jacket clues and see your first record go up on the wall.", open: "world" },
      { kind: "new", text: "Stop by B-Side and ask Vic about a record sleeve. Neighbors dress for their day, turn to talk and remember your reply when you come back.", open: "world" },
      { kind: "new", text: "Cross Bedford from B-Side in daylight. Five shops have real rooms, Odette’s has a walk-up window, and there’s a crossword going in the yard. Finish Crate Dig, then look at her wall again.", open: "world" },
      { kind: "tweak", text: "Hear your sneakers cross from sidewalk to asphalt and a sliding car catch grip, from the driver’s seat or the curb.", open: "world" },
      { kind: "tweak", text: "Fresh crosswalk paint follows the width of each street. Look for the coupe’s longer roofline, new rims and split brake lights on your next drive.", open: "world" },
      { kind: "tweak", text: "Raf has a new cut and round frames. Try the Bedford blazer, pewter trousers and bone sneakers for free at the thrift mirror.", open: "world" },
      { kind: "tweak", text: "Hear your sneakers roll from heel to toe on concrete, wood, metal and grass. Sprint for a quicker, heavier footfall.", open: "world" },
      { kind: "new", text: "Finish Flyer Drop and find Mae’s numbered Casa Estrella poster on Henry Street. Nell remembers the delivery, and playing the patio puts your name on the bill.", open: "world" },
      { kind: "tweak", text: "The first tape you find goes to the top of Radio on your phone. Tap the mix to take it for a drive on BADCO FM.", open: "world" },
      { kind: "fix", text: "Returning to High graphics or stepping back outside reuses the street’s shadow shaders.", open: "world" },
      { kind: "fix", text: "Waterfront boxing has smaller gloves and a guard that fits each fighter. Jabs land on the padding and the combo score stays clear of the faces.", open: "world" },
      { kind: "fix", text: "An older World window keeps the cash, sports records and prints you earned in another window.", open: "world" },
      { kind: "new", text: "Night Transfer is on the rack at Atlantic Ave Thrift. Pick up the quilted jacket for $24 or put yours back on at the mirror.", open: "world" },
      { kind: "tweak", text: "Drive Brooklyn from the welcome card. Radio can point you to a BADCO tape and Missions has the route to Nico’s new dispatch window on Fulton.", open: "world" },
      { kind: "fix", text: "Back away from a wall with one press. Scrapes follow the length of the car and heavy crashes land harder. Losing the cops brings your route back.", open: "world" },
      { kind: "fix", text: "On a phone, switching street races shows the new rival and starting instructions straight away.", open: "world" },
      { kind: "tweak", text: "Fifteen rides have their own engine notes. Hear the shifts and boost, tires loading up before a drift, each axle crossing the curb, and which side took a hit.", open: "world" },
      { kind: "fix", text: "Pedestrians start in a natural pose as they come into view. Opening the phone arms Rewind quietly in Pause.", open: "world" },
      { kind: "tweak", text: "On desktop, Raffi World keeps Help by Pause and hides Heat until a chase starts. Lose the patrol and your previous goal comes back.", open: "world" },
      { kind: "tweak", text: "The yellow question mark stays in the desktop taskbar, just like on a phone. Click it to play Downtown Dig.", open: "games" },
      { kind: "tweak", text: "One less button on foot in Raffi World. Push the stick until it glows gold to run. Swipe down on Jump to slide, or bring Run back in Pause under Touch controls.", open: "world" },
      { kind: "fix", text: "Switch stations and the whole street eases into the new light together: sky, lamps, car paint and wet road. Walking into another neighborhood no longer flips day to night.", open: "world" },
    ],
  },
  {
    date: "2026-12-22",
    changes: [
      { kind: "tweak", text: "Step outside on a phone to fill the screen. Tap the street for radio and camera, find the garage on the gold button and retry races from Pause.", open: "world" },
      { kind: "tweak", text: "Raffi World goes full screen. On phones, push the stick farther to run, swipe down on Run to slide and find extra buttons in Pause. Street chatter stays off to the side.", open: "world" },
      { kind: "fix", text: "Park matches now respect your graphics setting, including the smaller screen budget on Performance.", open: "world" },
      { kind: "fix", text: "Skip a Blackout light show and the next instrument still comes in on beat. A change in Heat no longer calls in an extra cruiser.", open: "world" },
      { kind: "fix", text: "Rear bumps push you down the road, loose parts come off the corner you hit and either racer can earn the contact bonus.", open: "world" },
      { kind: "new", text: "Take penalties at The Bowl the way you shoot hoops in the room: drag to aim, let go to shoot, or tap a side. Step on the lit spot for five kicks any time.", open: "world" },
      { kind: "fix", text: "Every room in Raffi World shows its way out. The map draws the room you are in with its exit, and the pitch has a lit tunnel where you walk in.", open: "world" },
      { kind: "new", text: "Crashes leave a mark on every car now. Noses fold, lamps go out, bumpers drop and hubcaps roll away. Hit a parked car and it slides into the next one with its alarm going.", open: "world" },
      { kind: "new", text: "From three bars of Heat, police go for your back corner to spin you out. Sirens bend as they pass, and a cruiser that hits too hard is out of the chase until another one comes.", open: "world" },
      { kind: "new", text: "Street races have contact. Sol leaves you room, Mina covers your line and Gus comes over on your door. Trade paint, still finish, and the payout is a little better.", open: "world" },
      { kind: "tweak", text: "Cabs, wagons and vans ride on softer springs. They heave over in a corner, nod when you brake and rock back after. The quick cars still sit flat.", open: "world" },
      { kind: "fix", text: "The garage no longer takes a passing cab for your car, so street races start when you press the button. Repaint bays are marked out in fresh paint instead of a black square.", open: "world" },
      { kind: "tweak", text: "Blackout listens now. Arrive loud and the block lights up watched: no cooling, no cover, and patrols waiting at your next relay. Roll in quietly to shake one off, or repaint the car and lose them all.", open: "world" },
      { kind: "fix", text: "At high Heat, patrol cars no longer jam each other at a corner or park in a ring just out of reach. Stop moving and one pulls up beside you.", open: "world" },
    ],
  },
  {
    date: "2026-12-21",
    changes: [
      { kind: "fix", text: "Parked cars leave room to turn at intersections. Your map pin stays put when Heat rises. Clear it to get directions to a repaint shop.", open: "world" },
      { kind: "fix", text: "Keep the street in view as a Blackout relay lights up. Quiet arrivals add no new Heat. A neighborhood pin clears when you join the game.", open: "world" },
      { kind: "new", text: "Beat Jules on the waterfront court to meet four more tennis regulars. Read Nico’s angles, chase Imani’s drop shots, pass Mateo at the net and keep Rosa guessing. Win 3–0 to mark a sweep.", open: "world" },
      { kind: "new", text: "Spend an afternoon on Bedford. Play dominoes with Otis behind B-Side, help Lorna match a stoop-sale find to a neighbor, or take a shift at Sunrise Deli. Amina keeps the counter open all night.", open: "world" },
      { kind: "new", text: "July 13, 1977. Bring five neighborhoods back in any order. Each relay brings back part of Union St Strut, then the whole block turns up for your set on Bedford Street.", open: "world" },
      { kind: "new", text: "Crate Dig is a real dig now. Six people have the six parts of Union St Strut: find the bass take that fits, follow a chain of wrong jackets, echo a drummer, trace a scratch, tune an organ, answer a horn. Then Bea hands you the faders.", open: "world" },
      { kind: "new", text: "Walk into B-Side Records. Flip through the crates, see some of Raffi’s own shelf and meet Skip the cat. Get a part first try and you earn its B-side, which plays in your next set at The Club.", open: "world" },
      { kind: "new", text: "Help Bea close up once a day. Three people can’t remember what it’s called. Find the record, earn a tip and fill the rare book, 25 real records in all.", open: "world" },
      { kind: "fix", text: "Mission markers sink into the pavement as you arrive, so they no longer stand in front of the person you came to see. The map arrow follows whichever stop is nearest.", open: "world" },
      { kind: "new", text: "Finish a job and you get a slip: what you did, what it opened and three stickers to earn. Your phone’s Contacts lets you run any finished job back for the ones you missed.", open: "world" },
      { kind: "new", text: "Your phone in Raffi World keeps field notes: what each job teaches, why it matters outside the game and where to go next. Crate Dig and Blackout now earn cards in Night School, in Notes.", open: "lectures" },
      { kind: "new", text: "Say hello to Otis behind Union St, Lorna on her stoop, Winston by the subway and Lonnie behind The Club. They keep their own hours and remember what you’ve talked about.", open: "world" },
      { kind: "new", text: "Every tape you find in Raffi World is on your radio. Press R to go round your stations and tapes, or play one from Radio or Tapes on your phone.", open: "world" },
      { kind: "new", text: "Some of my own records are out in the room: Mulatu of Ethiopia, Armenian Pop Music and Blonde behind the decks, with Omar S, Ara Kekedjian, Art Blakey, Idris Muhammad and Larry Heard around the shelf.", open: "room" },
      { kind: "new", text: "Boxing at the park is a real ladder now. Work up from Jules to Coach Rosa, five partners who each fight differently. Slip the big punches, dig to the body, and find six combinations to fill your book.", open: "world" },
      { kind: "tweak", text: "Tennis, soccer and boxing fill the screen, with the score on the picture and a short call when it’s time to swing, pass or guard. The tennis racquets and ball are a believable size now.", open: "world" },
      { kind: "tweak", text: "Soccer moved to the waterfront with the skyline behind the goal and a closer camera. Press, and Nico drops back to cover while the other side snatches at their shots.", open: "world" },
      { kind: "new", text: "Escort is now Slow Jam. Drive the engineer home and tune in to their requests for one second each. Every match settles the ride and adds $3 to the tip.", open: "world" },
      { kind: "tweak", text: "Roll into each Deal Clock lobby at 15 mph or less to keep Heat down and earn a dollar more for every smooth handoff in a row. The manager calls out a rushed finish.", open: "world" },
      { kind: "fix", text: "Calls finish typing sooner on slow devices. You still choose when to move on.", open: "world" },
      { kind: "new", text: "New in Night School: Peter Steinberger on personal AI agents at Stanford, and Bret Taylor of Sierra on renting intelligence and owning the context.", open: "lectures" },
      { kind: "tweak", text: "Night School in Notes now says whose work it is. Raffi’s writing, papers and talks sit together, and other people’s lectures have their own shelf with the speaker’s name first.", open: "lectures" },
      { kind: "tweak", text: "Locked cards in Notes → Lectures show what’s inside and the first step of the exercise. Mural cards show your latest print and flag when it’s only saved for this visit.", open: "lectures" },
      { kind: "new", text: "New in Lectures: Bret Victor’s Inventing on Principle, Andrej Karpathy’s deep dive into LLMs, and Red Bull Music Academy lectures from Madlib, Moodymann and Larry Heard.", open: "lectures" },
      { kind: "fix", text: "Practice drills start clean. Street lines from the walk over no longer follow you into the vault or onto the pitch.", open: "world" },
    ],
  },
  {
    date: "2026-12-20",
    changes: [
      { kind: "new", text: "Borrow Bea’s scooter to dig up six parts of Union St Strut, play the club, cross the lit tape vault and patch your set back on air. Load the van by crane, read the keeper and earn tips for a smooth ride.", open: "world" },
      { kind: "tweak", text: "Pick a path in Notes → Lectures. Find a wall in Night School, try a design idea and bring your work back to the shelf.", open: "lectures" },
    ],
  },
  {
    date: "2026-12-19",
    changes: [
      { kind: "new", text: "Come back to The Club after Set Time. Dance with the crowd, spin three new paid sets, replay Union St Strut or battle Dot with a beat you make yourself.", open: "world" },
      { kind: "new", text: "Race Sol, Mina and Gus from East River on your phone. Win all three for the Nightline coupe. On foot, jump a low barrier or roll out of a moving car.", open: "world" },
      { kind: "new", text: "Hold Space and release to ollie. Catch a rail, pop out and land in a manual to keep the line going. The waterfront park has new ramps and a five-stair set.", open: "world" },
      { kind: "new", text: "Hold the gold lanes cleanly for a boost against Mina on the Waterfront Circuit. At night, look for the tug’s lights on the river at Hicks.", open: "world" },
      { kind: "new", text: "Slide up on Gas or hold Shift to boost. Follow a cab, slip past its bumper or straighten out a drift to refill the tank.", open: "world" },
      { kind: "tweak", text: "Listen for the gears on a long straight and the tires in a tight turn. Streetlamps sway when you clip them, and the chase camera ducks under awnings.", open: "world" },
      { kind: "fix", text: "People step aside when you pull away, even in reverse. Hold the gas to ease around a streetlamp if your bumper gets caught.", open: "world" },
      { kind: "fix", text: "In Borough Grand Prix, bumping a rival costs speed. Pull alongside for a clean pass.", open: "games" },
    ],
  },
  {
    date: "2026-12-18",
    changes: [
      { kind: "tweak", text: "Patrol officers run up and reach for you when you stop. Catch someone with the bumper at speed and they’ll tumble clear, get back up and bring the Heat.", open: "world" },
      { kind: "tweak", text: "Nudge the stick to walk or push to run. The Downtown Dig runner has a new racing helmet and a pink hoodie. Stop for a moment and he’ll tap the visor." },
      { kind: "new", text: "Downtown Dig goes all the way to Pier 6. Grab the blue vinyl above the first block and throw it at CDs. It comes back." },
      { kind: "tweak", text: "Take either line at Hicks Hook. Once you’ve finished one way, the broken gold grooves show which side you still need.", open: "world" },
      { kind: "fix", text: "On touchscreens, the Arcade gives you time to pick a game before loading the 3D floor.", open: "world" },
      { kind: "new", text: "Marni walks across the desktop and naps between visits. Tap him twice for a pounce, or hide him in Start." },
      { kind: "tweak", text: "On the couch, Marni has his silver coat, green eyes and favorite toys. Rub a cheek and he leans into your hand.", open: "room" },
    ],
  },
  {
    date: "2026-12-17",
    changes: [
      { kind: "new", text: "Open Hicks VHS on the room TV to drive the waterfront. Set a personal best, replay your line and chase your own taillights.", open: "room" },
      { kind: "new", text: "Crate Dig brings a two-sided pressing home. Call the Blue Loft pigeons for a bookshelf print, or watch the rain from your window when it’s wet in New York.", open: "room" },
      { kind: "new", text: "Sign your best with three initials at Willow Place. The cabinet remembers them on this device until someone beats you.", open: "world" },
      { kind: "fix", text: "The Hicks Hook timer leaves room for street conversations and rewind notices on phones.", open: "world" },
      { kind: "tweak", text: "Pick a game as soon as the Arcade opens and skip loading the 3D bar.", open: "world" },
    ],
  },
  {
    date: "2026-12-16",
    changes: [
      { kind: "new", text: "Land kickflips and grinds to earn $1 per 100 points. Check your total in Me on the new phone, or take the Arc 22 scooter for a ride.", open: "world" },
      { kind: "fix", text: "Walk through the Downtown lobby to the record and take the stairs one step at a time. At East River, pick a car, brake at the amber marks and finish Hicks Hook both ways to earn a gold record.", open: "world" },
      { kind: "new", text: "Hicks Hook times your run to the water and back. Start from East River on your phone or the Crib Garage. Each car keeps its best time.", open: "world" },
      { kind: "tweak", text: "Cars lean into the road and settle under braking. The chase camera looks into bends. Release the brake and press again to reverse.", open: "world" },
      { kind: "fix", text: "Henry Street steps have solid sides, tennis taps line up with the court and you can finish a Night School brief after signing.", open: "world" },
      { kind: "fix", text: "The record shop starts Crate Dig when the mission is ready. Come back after the sixth record to dig through the back room.", open: "world" },
      { kind: "new", text: "Collect eight Night School study cards around the desktop and in Brooklyn. NOTES keeps the lectures, interviews and DJ sets you find.", open: "lectures" },
      { kind: "fix", text: "Jules moved the skateboard start down the plaza so you can reach Mae’s print table without starting a race.", open: "world" },
      { kind: "new", text: "Night School meets on three Brooklyn walls. Take a field lesson, spray your piece and bring home a print.", open: "world" },
      { kind: "new", text: "Virgil Abloh’s FREE GAME is on the Blogroll.", open: "blogroll" },
      { kind: "fix", text: "The TV in Raffi’s Room remembers mute while you change channels or step away. Pull a sleeve onto deck B, scratch the vinyl and tap the gold Start/Stop button to stop and resume in place.", open: "room" },
      { kind: "fix", text: "The chase camera clears lamp posts, headlights dim near walls and the yellow question mark shows how to sprint.", open: "world" },
      { kind: "tweak", text: "Drivers sit in their cabs and wheels climb curbs and stoops. Follow Hicks to the water or beat your longest rally at the park.", open: "world" },
      { kind: "new", open: "world", text: "The East River Three. Catch and release a bluefish, a striped bass and a flounder to fill your card. Your best lengths stay with you when you step ashore and board again in the same visit." },
      { kind: "tweak", open: "world", text: "The boat leaves the pier on a free ride. Open the log to race the six buoy gates. A missed gate points you back and the reel gives you longer to ease off." },
      { kind: "fix", open: "world", text: "The city waits to draw its first frame while you’re in Willow Arcade. Back to city also has less work to finish on computers using software graphics." },
      { kind: "fix", open: "world", text: "Lifting your thumb after a World action no longer taps through to the panel it opened. You can finish reading the folded note at Blue Loft." },
    ],
  },
  {
    date: "2026-12-15",
    changes: [
      { kind: "new", open: "room", text: "The room TV has a third channel. Turn to 09 for MTV Teenage Angst: music videos from I’m Just a Kid to Holiday." },
      { kind: "fix", open: "room", text: "Swipe all the way around the room in either direction, past the fireplace and the Ronaldinho jersey." },
      { kind: "fix", open: "world", text: "Waterfront Line recognizes your board, tricks pay on clean landings, and passengers wait in the car you picked them up in. Performance loads fewer textures and the higher settings draw fewer shadows." },
      { kind: "new", open: "world", text: "Find the Blue Loft behind Crib Garage. Take the stairs, climb the fire escape or jump from the garden roof, then ask Hagop how to call his pigeons." },
      { kind: "new", open: "world", text: "Catch the last light on Willow Place, then watch the bridge turn blue and the rain roll through the Strip. Choose Balanced or higher for the new city lighting." },
      { kind: "new", open: "world", text: "Step through Spin Cycle on Willow Place. Six cabinets are on free play in the arcade bar. Watch each machine play, then zoom straight through the glass." },
      { kind: "new", open: "world", text: "Board at East River Landing. Race the orange buoys, cut the engine under the bridge and cast for striped bass. The piers and open water have different catches." },
      { kind: "new", open: "blogroll", text: "Two new stops on the Blogroll. The Arcade inspired the cabinets behind Spin Cycle, and Vibe2Vibe inspired the view beyond my desktop." },
    ],
  },
  {
    date: "2026-12-14",
    changes: [
      { kind: "tweak", text: "The Tape Shelf in the Lab links to BADCO for more mixes from parties and gigs around New York." },
      { kind: "new", open: "world", text: "Tess has the last copy of a record at the Crib Garage cabinet outside the brownstone. Race her down the waterfront. Drift inside past the bollards or swing wide for the vinyl." },
      { kind: "new", open: "world", text: "Beat Tess and Mae prints you a two-color victory flyer with your real split. Hang it on the block and tag it. Lose and Tess leaves a rematch card." },
      { kind: "tweak", open: "world", text: "Jules has habits now. In tennis she plants wide and leaves the line open, Mateo dives the way you look in soccer, and in boxing it’s two jabs, then the body." },
      { kind: "tweak", open: "room", text: "Look out the window for traffic on the Brooklyn Bridge, then take the front door to Raffi World." },
      { kind: "fix", open: "room", text: "The booth and poster wall fit narrow phones. If 3D is unavailable, you can still browse the flyers and play a set." },
    ],
  },
  {
    date: "2026-12-13",
    changes: [
      { kind: "new", open: "room", text: "Marni’s on the sofa. Pet him, but keep an eye on his tail." },
      { kind: "new", open: "room", text: "Channel 07 has the scores. Turn the TV to 08 for MTV BADCO, starting with Hard Rock New Year’s Eve and winding back to the Williamsburg Hotel rooftop." },
      { kind: "mix", open: "room", text: "My monthly Spotify playlists and a few favorites are on the iPod. The Aiwa links straight to the latest month." },
      { kind: "new", text: "Use Send feedback in Start to report a bug or suggest a feature on GitHub." },
      { kind: "new", open: "articles", text: "Notes picks up new essays from my Substack each week. The latest one is “Outsourcing thinking.”" },
      { kind: "tweak", open: "room", text: "Eight BADCOMPANY flyers are up over the IBM. Click one to read the lineup or grab a spray can and tag the wall." },
      { kind: "new", open: "world", text: "Six arcade cabinets on Willow Place. Catch a slipstream in Borough Grand Prix, or head to the waterfront for soccer, tennis and boxing." },
      { kind: "tweak", open: "games", text: "Minesweeper, Brick Breaker and Snake stay on the desktop. Find Parachute on the iPod." },
      { kind: "new", open: "room", text: "There’s a hoop on the wall next to my college posters. Take ten shots and beat your best in Room Hoops." },
      { kind: "mix", open: "room", text: "Drag either record to scratch it. The iPod on my desk has a working click wheel." },
      { kind: "new", open: "room", text: "Zoom Out on the taskbar puts the desktop back on my desk in Brooklyn Heights. Flip through my records, look under the decks or take the front door into Raffi World." },
    ],
  },
  {
    date: "2026-12-12",
    changes: [
      { kind: "fix", text: "On phones, taskbar buttons stay put when the question block appears. Tap the same spot twice to minimize and restore a window." },
      { kind: "fix", open: "world", text: "Raffi World keeps the picture sharp when a phone limits the game to 30 frames a second, even with an occasional stutter." },
      { kind: "tweak", open: "studio", text: "Studio now frames each machine as you take it apart, with a cutaway for browsers that can’t run 3D. Copy link remembers the room or era." },
      { kind: "fix", open: "radio", text: "Escape closes the radio and leaves your window open. On a phone, the question block has its own spot on the taskbar." },
      { kind: "tweak", open: "world", text: "Raffi World lets you step outside while the street fills in. Lights come on at dusk, even if you started in the morning." },
    ],
  },
  {
    date: "2026-12-11",
    changes: [
      { kind: "tweak", open: "radio", text: "The boombox is tidier on phones: nothing on the tape window, the dial needle under the numbers, cleaner level meters, and a slimmer deck on small screens. With nothing loaded, Tune in sits higher." },
      { kind: "new", open: "studio", text: "The Architecture Studio has a fourth wing, The art of the mix: one mix done five ways, from two turntables and timecode vinyl to CDJs, all-in-ones and today’s open decks. Each setup is 3D and comes apart." },
      { kind: "tweak", open: "blogroll", text: "Projects moved into the Lab, and each card opens where its project lives here: GHOST DECK in REPLAY.EXE, the drift research in the Studio. Blogroll is back on the desktop." },
      { kind: "tweak", open: "studio", text: "The Studio’s 3D machines cast soft shadows and stand closer now, and the IDE and agents screens are big enough to read." },
      { kind: "new", open: "radio", text: "The radio is a pixel boombox now: speakers that thump, a blue LCD, an FM dial with a spot for each show, level meters, piano keys, and a handwritten label on every tape. Press LIVE to go back on the air." },
      { kind: "fix", open: "radio", text: "On iPhone and Safari, the next song on RAF RADIO no longer goes silent while the deck says it’s playing. If the browser holds it, the deck says Press play, and one tap anywhere starts it at the live second." },
    ],
  },
  {
    date: "2026-12-08",
    changes: [
      { kind: "new", open: "world", text: "The newsstand on Atlantic Ave carries the RAF DAILY lead and the latest score. Walk up and press Read to open the paper on Raf’s phone." },
      { kind: "new", open: "talks", text: "NOTES has one Talks tab now: slides, events, podcasts and press together. First deck up, also at raffi.computer/talks: Same Decision, Different Path, a guest session on agent drift in finance." },
      { kind: "new", open: "world", text: "Raf’s phone in Raffi World has a News tab: today’s RAF DAILY headlines and the scores for his teams, live from the same feeds as the desktop." },
      { kind: "new", open: "scores", text: "RAF DAILY opens with The Box: any game on now and last night’s results for Raf’s teams, above the first headline. Tap it for the full scores." },
      { kind: "fix", open: "world", text: "In Raffi World, backing up to a wall in chase view no longer swings the camera sideways: the view, the minimap and the stick stay lined up." },
      { kind: "fix", open: "world", text: "People on the street now step out of the way of officers and patrol cars during a chase, and the nightlife buildings by Casa Estrella no longer have black ground floors." },
    ],
  },
  {
    date: "2026-12-06",
    changes: [
      { kind: "new", open: "scores", text: "RAF DAILY ends with the scores: the Knicks, Mets, Jets, Inter, Liverpool, the USMNT and Armenia. Each one’s last result and next game, and the score live while they play. welcome.txt shows a game while it’s on." },
      { kind: "mix", open: "radio", text: "FLOOR SESSION 12-5-2026: a vinyl session from last night. Its tape waits outside the record store in Raffi World." },
      { kind: "mix", open: "radio", text: "END OF LOVE PRELUDE 11-20-2026, from the End of Love prelude party at Cactus Shop. Its tape is on Union St, by the club." },
    ],
  },
  {
    date: "2026-12-05",
    changes: [
      { kind: "new", open: "games", text: "Dead Wax, a pocket noir shooter in four shades of green. Someone took Raf’s one-of-one test pressing: dive in slow motion through four rainy tracks to get it back." },
      { kind: "tweak", open: "about", text: "The About makes sense now: what Raf does by day, where the music fits, and what this desktop is for." },
      { kind: "new", open: "world", text: "SET TIME plays its own funk song, UNION ST STRUT, and every record you hit is a note you hear. Miss one and that deck drops out until you catch the next. A Sound sync setting covers Bluetooth delay." },
      { kind: "tweak", open: "world", text: "Knock someone down and they go down like a person: a stumble, a sit, flat on their back breathing, then up in stages." },
      { kind: "tweak", open: "world", text: "The police shout now (PULL OVER!, STOP RIGHT THERE!), arrive from out of sight, and drive off when they give up instead of vanishing. Stop beside a patrol car and you will be arrested." },
      { kind: "fix", open: "world", text: "The club and Casa Estrella no longer sit on the road; a test keeps every shopfront and door off the street." },
      { kind: "tweak", text: "A new icon: a pixel r_ in old terminal green." },
    ],
  },
  {
    date: "2026-12-04",
    changes: [
      { kind: "new", open: "world", text: "In Raffi World, SET TIME is a real DJ set: records slide down three decks in time with the club’s music. Catch each one as it lands and keep the room up." },
      { kind: "new", open: "world", text: "Raffi World has police now. Heat brings patrol cars with lights and sirens; stop beside one and you’re arrested, fined and out of the car, and the job’s off." },
      { kind: "new", open: "world", text: "Drive into people in Raffi World and they go flying, then get up and give you a piece of their mind. It brings the police." },
      { kind: "new", open: "world", text: "Cars in Raffi World take damage: hard crashes make them smoke, slow down and finally quit. Any Reply All Repaint shop fixes them for free." },
      { kind: "fix", open: "world", text: "A Raffi World mission clock is a deadline now: when it hits zero, the job’s off." },
      { kind: "new", open: "system", text: "Find the global top 10 for each arcade game in My Computer → High scores. Place a run in the top 10 to earn a crate pass." },
      { kind: "new", text: "Three lives to reach Raf’s Records. Clear the level to dig, or use a crate pass from the arcade or the Raffi World finale. Carry the grail to the shop to keep it." },
      { kind: "tweak", text: "A tidier desktop: eight apps on it, and the rest (Blogroll, REPLAY.EXE, CHANGELOG.txt) in the Start menu. On a phone the apps are matching tiles on the wallpaper, zoomed in on the diver and the clouds." },
      { kind: "new", open: "news", text: "RAF DAILY keeps back issues: the last 48 hours of editions, 10AM, 3PM and 8PM, listed at the end of the paper." },
      { kind: "tweak", open: "about", text: "The About says less now: a few short lines in a quieter voice." },
      { kind: "tweak", text: "Downtown Dig keeps its secret, but it glints a little brighter now, and somebody’s been chalking the sidewalk." },
      { kind: "fix", text: "On a phone, a tape’s now-playing bar no longer covers the second row of apps." },
      { kind: "tweak", open: "startup", text: "RAF OS ask knows more: Raf’s sets and crate, the kind of music he plays, the name he used to go by, the Colgate opening set, the post-quantum shelf and the Breaking codes wing." },
      { kind: "tweak", text: "A lighter Start menu: the eight apps in a grid up top, and My Computer, the Blogroll, REPLAY.EXE, the changelog and welcome.txt below. It fits on a phone without scrolling." },
      { kind: "tweak", text: "raffi.computer has its own icon: a record on the desktop with RAF on the gold label and the tonearm down. It replaces the starter icon in your tabs and on your home screen." },
      { kind: "new", text: "Downtown Dig hands you a receipt at the shop: your records, your rank and a word from behind the counter. Somewhere on the block there's a grail: the set from the night Raf opened for Jidenna and iLoveMakonnen, and it isn't on any tape." },
      { kind: "new", open: "studio", text: "Breaking codes, a new wing in the Architecture Studio: how secrets were locked and how each lock fell, from Caesar to post-quantum. Every stop has something to break, and a scorecard shows what quantum computers change." },
      { kind: "new", text: "A post-quantum shelf in the Research library: Shor, Kyber, Dilithium, the SIKE break, Gidney's RSA estimate, and Anthropic's 2026 cryptography papers with the reply to them." },
      { kind: "new", text: "On a phone, the desktop is a home screen now: the apps sit low, four to a row, where your thumb is. The house in the taskbar clears the screen, and brings your windows back." },
      { kind: "new", open: "startup", text: "RAF OS opens on a menu now, like an old IBM terminal: Command ===>, F-keys and a status line. Ask it about Raf's work; every answer runs five times and shows how many runs agreed." },
      { kind: "new", open: "radio", text: "RAF RADIO is on the air: one station on New York time, so everyone tuned in hears the same second. Five shows a day, from Morning Crate at 6 AM to After Hours till sign-off." },
      { kind: "tweak", text: "The tapes, the iPod, the ? block and the World play your pick. Back to live returns you to the broadcast." },
      { kind: "new", open: "replay", text: "REPLAY.EXE: a mix and an agent run, replayed side by side. Both runs end the same way; the replay shows where their paths split." },
      { kind: "new", text: "CHANGELOG.txt, this file." },
      { kind: "new", open: "studio", text: "The Architecture Studio’s second wing, The art of code: five eras of coding as machines that come apart." },
      { kind: "new", open: "news", text: "A daily news wire on the desktop, three editions a day, now with World and Finance lanes." },
      { kind: "mix", open: "radio", text: "The radio deck takes three tapes: BADCO, CRATE, and CLICKWHEEL, the DJ sets off Raf’s iPod." },
      { kind: "tweak", text: "Each Architecture Studio room has a scene of its own." },
      { kind: "tweak", text: "One typeface across the site." },
      { kind: "fix", text: "Short links that work: /lab, /world, /raf-os and /news." },
      { kind: "retired", text: "At the controls moved to the Lab’s archive. Its link still works." },
    ],
  },
  {
    date: "2026-11-29",
    changes: [
      { kind: "new", open: "world", text: "Raffi World: Brooklyn street names on the HUD and the map, a barber and a thrift on Atlantic Ave, and the Hudson Line upstate to an antique barn with crates to dig." },
      { kind: "new", open: "world", text: "A DJ gig at Casa Estrella, played on Ghost Deck." },
      { kind: "new", text: "Six people around the city, each with a story." },
      { kind: "new", text: "Play Raffi World with a gamepad." },
      { kind: "tweak", text: "A touch HUD that gets out of the way while you move." },
      { kind: "fix", text: "On iPhone, a tape’s mix plays, and the World fills a sideways phone." },
    ],
  },
  {
    date: "2026-11-28",
    changes: [
      { kind: "tweak", text: "Driving in Raffi World: steering that follows the car, junctions that flow, and police on the streets." },
      { kind: "tweak", text: "Walking, running and street fights feel natural." },
    ],
  },
  {
    date: "2026-11-17",
    changes: [
      { kind: "new", text: "A 404 page that plays a mix, System Properties, and a Konami code." },
      { kind: "new", open: "world", text: "Raffi World gets street life, and graphics tuned to what each device can hold." },
    ],
  },
  {
    date: "2026-11-07",
    changes: [
      { kind: "mix", text: "Every raf and BadCompany mix on SoundCloud, Bowery Land first." },
      { kind: "tweak", open: "games", text: "Parachute: landing-pad bullseyes, streaks and wind. Personal bests across the games." },
      { kind: "fix", open: "games", text: "Minesweeper fixed, and Snake upgraded." },
    ],
  },
  {
    date: "2026-11-02",
    changes: [{ kind: "new", open: "blogroll", text: "The blogroll adds Ported2Browser." }],
  },
]

/** "Friday, December 4, 2026": the date as people say it. */
export function changeDayLabel(date: string) {
  const [year, month, day] = date.split("-").map(Number)
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(Date.UTC(year, month - 1, day, 12))
}

export const issuesUrl = "https://github.com/Raffi-Souren/raffi-online/issues"

// Only send the blank prompts. The visitor reviews and submits on GitHub.
function issueDraft(title: string, prompts: string[]) {
  const body = prompts.map(prompt => "### " + prompt + "\n\n").join("\n")
  return issuesUrl + "/new?" + new URLSearchParams({ title, body })
}

export const feedbackLinks = [
  { label: "Report a bug", href: issueDraft("[Bug] ", ["Where did it happen?", "Steps to reproduce", "What did you expect?", "What happened instead?", "Browser and device (optional)"]) },
  { label: "Suggest a feature", href: issueDraft("[Idea] ", ["What would you like to do?", "Where would this fit?", "How would it help?"]) },
  { label: "View issues", href: issuesUrl },
]
