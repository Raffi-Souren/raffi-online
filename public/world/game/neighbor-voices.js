/**
 * Ambient conversations follow errands, so a person's memories survive a
 * different pool order or portrait. Day and night lead to the same choice.
 * Keep choices in order. Each one owns the line heard on a later visit.
 */
const say = (label, reply, again) => ({ label, reply, again })

const routes = {
  'willow-deliveries': {
    name: 'Pip', role: 'Parcel courier',
    day: 'Hear that ticking? Somebody on Willow ordered a clock or a metronome.',
    night: 'Got one last box for Willow. Listen to that tick. Clock or metronome?',
    choices: [
      say('Sounds like a clock.', 'See, I thought that. Then it sped up on the stairs.', 'You were right. Cuckoo clock. I met the bird.'),
      say('Count it out.', 'One, two, three… You could put a bass line under that.', 'Hey, I’m still walking to the beat of that box.'),
    ],
    horn: 'I heard you through the box.', heat: 'Find another block. I’ve got doors to knock on.', bump: 'Hey, it says fragile!',
  },
  'willow-coffee-errand': {
    name: 'Lou', role: 'Beat maker',
    day: 'I recorded the café steamer for a beat. There’s a guy ordering toast over it.',
    night: 'Up late making beats. I sampled a milk steamer and caught a guy ordering toast.',
    choices: [
      say('Keep the order in.', '“Rye, butter, both sides.” Tell me that isn’t a hook.', 'My guy came back for toast. I played him his verse.'),
      say('Just use the steam.', 'Yeah. Fade in slow, make it sound like a train pulling up.', 'Cut the voice like you said. Now everybody thinks it’s the F train.'),
    ],
    horn: 'Wrong key!', heat: 'We can talk music when the sirens stop.', bump: 'There goes half my coffee.',
  },
  'willow-groceries': {
    name: 'Kit', role: 'Home cook',
    day: 'I went in for lemons. Now I’ve got six pounds of tomatoes.',
    night: 'Six pounds of tomatoes on the walk home. What am I making this late?',
    choices: [
      say('Sauce for the whole block.', 'I’ll need the big pot. My upstairs neighbor’s had it since March.', 'Got my pot back. You should’ve seen the line down the stairs.'),
      say('Bread, salt, that’s it.', 'And eat it over the sink. My dad used to do that.', 'You got me making tomato sandwiches. I’m on my third loaf.'),
    ],
    horn: 'Two hands full here!', heat: 'Keep going. My building’s had enough excitement.', bump: 'Easy on the tomatoes.',
  },
  'waterfront-jog': {
    name: 'Reese', role: 'Distance runner',
    day: 'I’m racing that ferry. It’s keeping suspiciously good time.',
    night: 'See the little green light out there? I’ve been racing it for a mile.',
    choices: [
      say('You’re closing the gap.', 'Good. Talk to me at the bend. I’m saving my breath.', 'I took it at the bend. Thanks for the push.'),
      say('Pretty sure that’s cheating.', 'Right? Nobody gave me two engines.', 'You’ll be pleased. I’m racing a much smaller boat now.'),
    ],
    horn: 'That my starting gun?', heat: 'I run alone. Especially with that many lights behind you.', bump: 'Hold your line!',
  },
  'venue-record-tote': {
    name: 'Ash', role: 'Opening DJ',
    day: 'Picking my opener. Got a whole bag of records and I’m stuck between two.',
    night: 'I’m on first. Two good openers in this bag. Pick one for me?',
    choices: [
      say('The slow one.', 'Give the bartenders a song before the room fills up. I like that.', 'Your slow one worked. The bartender knew every word.'),
      say('Straight to the drums.', 'Right off the needle. Better warn the person on sound.', 'I went straight to drums. Even the door guy came in.'),
    ],
    horn: 'Bad time to test the speakers.', heat: 'I’m not bringing trouble to the door.', bump: 'Watch the corners on these!',
  },
  'record-friends-a': {
    name: 'Ren', role: 'Record collector',
    day: 'Vic says a record with somebody else’s name on it is worth less. Settle this.',
    night: 'Vic and I are still arguing. Somebody wrote “For Dot” on the sleeve. Deal breaker?',
    choices: [
      say('That’s the best part.', 'Thank you. For all we know Dot was the drummer.', 'Found Dot on the back. She sang on the last cut.'),
      say('I’d want a clean copy.', 'Another one. All right, the messy ones are mine.', 'Saw a sealed copy for you. The price made me put it right back.'),
    ],
    horn: 'Try the bell at B-Side.', heat: 'Can we do this without the whole street watching?', bump: 'You almost put me through the window.',
  },
  'record-friends-b': {
    name: 'Vic', role: 'Sleeve restorer',
    day: 'Ren thinks I’m picky. Would you keep a coffee ring on a record sleeve?',
    night: 'We could be here all night. Ren wants to keep the coffee ring on this sleeve.',
    choices: [
      say('Clean it if you can.', 'Dry sponge, very light touch. Somebody understands.', 'Got that ring off. Even Ren had to look twice.'),
      say('It’s part of the art now.', 'I’ll tell the designer you fixed their layout with a small drip coffee.', 'Ren wants to frame the coffee stain. That’s on you.'),
    ],
    horn: 'Great. Now my ears are ringing.', heat: 'Let’s keep the shop out of whatever that is.', bump: 'Bit of space, please.',
  },
  'willow-stroll': {
    name: 'Jo', role: 'Dog walker',
    day: 'Pickle likes every person on Willow except the guy who brings the mail.',
    night: 'Pickle’s still waiting for the mail carrier. We’re working on manners.',
    choices: [
      say('Have him offer a treat.', 'Worth a try. Pickle’s very open to bribery.', 'Your treat idea worked. Pickle sits for the mail now.'),
      say('Maybe it’s the uniform.', 'You know, he loves that same guy in a baseball jersey.', 'You called it. The blue jacket came off and they were friends.'),
    ],
    horn: 'Please don’t start him up.', heat: 'We’re taking the long way home.', bump: 'Mind the little guy!',
  },
  'willow-neighbor': {
    name: 'Val', role: 'Block organizer',
    day: 'My block chat has fifty messages about one empty flowerpot. Should I weigh in?',
    night: 'It’s dark and they’re still texting about that empty flowerpot on Willow.',
    choices: [
      say('Plant something.', 'Mint. Everybody can pinch a little on the way home.', 'Your pot’s got mint in it. Now the chat’s trading recipes.'),
      say('Mute the chat.', 'For eight hours or forever? Never mind, I know.', 'Hey, guess who slept right through the recycling debate.'),
    ],
    horn: 'That’s going in the chat.', heat: 'I’m putting the phone away. You’re on your own.', bump: 'You just sent a voice note to my whole building.',
  },
  'willow-commute': {
    name: 'Cam', role: 'Night nurse',
    day: 'Just off nights. I’ve got an hour before the upstairs kid practices trumpet.',
    night: 'Heading in for the night shift. Upstairs, that kid’s still practicing trumpet.',
    choices: [
      say('What’s he playing?', 'The first four notes of Happy Birthday. Very ambitious fifth note.', 'He finally made it to “dear somebody.” Thought you’d want to know.'),
      say('I’d buy earplugs.', 'I’ve got a drawer full. I keep listening to see if he gets better.', 'Tried the earplugs. Took them out for the solo.'),
    ],
    horn: 'Half this block’s asleep!', heat: 'I’ve been on my feet twelve hours. Give me a quiet walk.', bump: 'Steady. You okay?',
  },
  'willow-window-shop': {
    name: 'Bo', role: 'Alterations tailor',
    day: 'See my reflection? Trying to decide how much to take off these cuffs.',
    night: 'These dark windows make a decent mirror. Where would you hem these?',
    choices: [
      say('Show off the shoes.', 'Just clear the tops. My first boss used to measure with a matchbook.', 'Took your advice. Now I’ve got to clean my shoes.'),
      say('Let them drape.', 'A little fold above the shoe. Easier to sit down too.', 'Left that fold in. My knees thank you.'),
    ],
    horn: 'I’m on the sidewalk.', heat: 'Finish your business first. I’ll be around.', bump: 'Careful with the sleeve.',
  },
  'fulton-shift': {
    name: 'Drew', role: 'Print courier',
    day: 'Two hundred fresh posters for Fulton. Every single one says “Futon Street.”',
    night: 'Late print run. Two hundred posters say “Futon Street.” What do I do?',
    choices: [
      say('Add the L by hand.', 'I’ve got a pen and a long train ride. That’ll do.', 'Two hundred little Ls. You owe me a pen.'),
      say('Call it a mattress sale.', '“Doors at eight, everybody out by bedtime.” Sold.', 'The printer liked your mattress joke. I got a free reprint.'),
    ],
    horn: 'There’s a loading zone up ahead.', heat: 'I can wait to make this delivery.', bump: 'Don’t crease the stack!',
  },
  'waterfront-walk': {
    name: 'Francis', role: 'Dog sitter',
    day: 'Every walk ends at the river. Some days I think she misses a boat.',
    night: 'She won’t head home till the last boat’s gone. Any theories?',
    choices: [
      say('She likes the lights.', 'Could be. She watches the kitchen light go on just as closely.', 'You were onto something. She follows the little red light all the way.'),
      say('Somebody fed her here.', 'I should ask the man on the pier. He always has a sandwich.', 'Half a sandwich, every Thursday. Good detective work.'),
    ],
    horn: 'That scares her!', heat: 'Let us get across before you do anything else.', bump: 'Watch the leash.',
  },
  'waterfront-friend': {
    name: 'Lee', role: 'Photographer',
    day: 'I get one more picture before my phone quits. Skyline or river?',
    night: 'One percent battery. Windows across the river or the lights in the water?',
    choices: [
      say('Get the skyline.', 'Hold on, somebody just opened a curtain. There.', 'You picked a good shot. My sister found her building in it.'),
      say('Shoot the reflection.', 'I’ll wait for a wake. I like it when the buildings bend.', 'I printed your river shot upside down. Took me a week to notice.'),
    ],
    horn: 'You shook the shot!', heat: 'I wasn’t filming you. Look, it’s just the river.', bump: 'Nearly dropped my phone in the river.',
  },
  'record-browse': {
    name: 'Al', role: 'First-time buyer',
    day: 'I finally got a turntable. Which end of B-Side do I start at?',
    night: 'I bought a turntable off my cousin. What’s the first record I should get?',
    choices: [
      say('A song you know by heart.', 'My mom played the same soul record every Sunday. I’ll start there.', 'Found Mom’s album. I knew where the skip should’ve been.'),
      say('Pick the wildest sleeve.', 'There’s one with a dentist on it in Lorna’s box. Think I’m brave enough?', 'The dentist record was good. I still hide the cover.'),
    ],
    horn: 'My first car sounded like that.', heat: 'That sounds serious. We’ll talk later.', bump: 'Give me a second to get by.',
  },
  'venue-walk': {
    name: 'Jay', role: 'Sound tech',
    day: 'Checking the club from outside. How much bass should get out onto Union?',
    night: 'How’s the bass out here? Upstairs keeps calling the booth.',
    choices: [
      say('Just enough to find the door.', 'That’s a good test. I’ll walk back from the corner.', 'Tried your corner test. I could find the club with my eyes shut.'),
      say('Let the neighbors sleep.', 'I can turn the subs inward. We tried it in a basement on Smith.', 'Turned the subs around. First quiet night on my phone in a month.'),
    ],
    horn: 'I’m trying to listen here.', heat: 'I need to keep this entrance clear.', bump: 'Easy. These ears pay the rent.',
  },

  // The second shift of walkers on the longer desktop routes.
  'hicks-river-run': {
    name: 'Max', role: 'Running coach',
    day: 'I’ve got twelve beginners meeting me on Hicks. How do I get them up the hill?',
    night: 'Planning a hill run for twelve beginners. How do I get them to come back?',
    choices: [
      say('Let the slowest lead.', 'We’ll put my brother up front. He knows all the places to stop.', 'My brother brought us in together. He wants a whistle now.'),
      say('Promise them bagels.', 'I can carry a dozen. Might have to train for the cream cheese.', 'The bagel run filled up again. You should’ve charged me for that idea.'),
    ],
    horn: 'We’ve got a whistle for that.', heat: 'Take that away from my runners.', bump: 'Passing on the left helps.',
  },
  'hicks-paper': {
    name: 'Frankie', role: 'Crossword regular',
    day: 'Seven letters. “One who works the room.” Ends in R.',
    night: 'Last clue before bed. “One who works the room.” Seven letters, ends in R.',
    choices: [
      say('A painter?', 'Wait. P, A… I’ve been thinking about politicians for an hour.', 'Painter fit. You got me a whole clean Sunday.'),
      say('A greeter?', 'That fits too. Now I have to reconsider the entire northeast.', 'Your greeter cost me two train stops. Worth it.'),
    ],
    horn: 'Four letters. Starts with H.', heat: 'I’d rather read about it tomorrow.', bump: 'You made me write in the wrong square.',
  },
  'henry-stroll': {
    name: 'Sal', role: 'Stoop chess player',
    day: 'Lost my queen on Henry. A pigeon walked right through our game.',
    night: 'I’m looking for a chess piece. Lost a queen to a pigeon on Henry.',
    choices: [
      say('Check the gutter.', 'If I find a little crown down there I’ll call it a draw.', 'Got my queen out of the gutter. Found two pawns down there too.'),
      say('Promote a pawn.', 'Get a pawn all the way across? You haven’t seen me play.', 'Promoted a pawn like you said. Had to use a bottle cap.'),
    ],
    horn: 'I’m thinking!', heat: 'That’s quite a following you’ve got.', bump: 'Take a step back. Just one square.',
  },
  'henry-lunch': {
    name: 'Chris', role: 'Lunch regular',
    day: 'The deli knows my sandwich before I open my mouth. Am I in a rut?',
    night: 'I had my usual sandwich for lunch. I’m thinking about the same thing for dinner.',
    choices: [
      say('It’s good to be a regular.', 'They save the heel of the bread for me. I’d miss that.', 'They named the sandwich after me. You were right about being a regular.'),
      say('Change one thing.', 'Hot peppers. Big day for me.', 'Got the peppers. Had to take my jacket off at my desk.'),
    ],
    horn: 'I can see the light from here.', heat: 'Keep my name out of this, all right?', bump: 'That better come out of wool.',
  },
  'court-errand': {
    name: 'Robin', role: 'Court interpreter',
    day: 'All day translating other people’s arguments. I need to hear something else.',
    night: 'I keep hearing the same argument in two languages. What clears your head?',
    choices: [
      say('Music without words.', 'Piano. There’s a kid playing scales in my building. I’ll open a window.', 'The piano worked. I knew the next note before the kid did.'),
      say('A walk by the water.', 'Good call. Nobody expects me to translate a foghorn.', 'I walked down to the river. My shoulders finally came down.'),
    ],
    horn: 'I can translate that one.', heat: 'I’ve spent enough time in court already.', bump: 'Excuse me would work.',
  },
  'campus-tour': {
    name: 'Pat', role: 'Visiting lecturer',
    day: 'My students asked for a walking tour. What would you show them first?',
    night: 'I’m taking a class around Brooklyn tomorrow. Where would you start?',
    choices: [
      say('The record shop on Bedford.', 'I could do a whole class on the little names in the credits.', 'Your B-Side tour got us a drummer. A student finally spoke up.'),
      say('Down by the cranes.', 'Half my classroom came through a port. We could start with the chairs.', 'We followed one chair all the way back to its maker. Thanks.'),
    ],
    horn: 'Got a question in the back?', heat: 'I’ll give you a little room here.', bump: 'Sorry, I’m still learning my way around.',
  },
  'campus-coffee': {
    name: 'Mika', role: 'Office pianist',
    day: 'They put a piano in the lobby at work. Do you think we’re allowed to play it?',
    night: 'There’s a piano in our lobby. Nobody’s left but security. Should I try it?',
    choices: [
      say('Try a few bars.', 'I can play until the part where my teacher used to take over.', 'Security knew the rest of the song. We finished it together.'),
      say('Ask the guard first.', 'I see him dust the keys every day. He might know a tune.', 'You had him figured out. Twelve years playing weddings.'),
    ],
    horn: 'A little flat there.', heat: 'Sorry, that’s my cue to go inside.', bump: 'Careful. That’s still hot.',
  },
  'willow-bakery': {
    name: 'Joss', role: 'Baker',
    day: 'I made a loaf shaped like the bridge. The middle keeps sinking.',
    night: 'Baking bread shaped like the bridge tonight. How do I keep the middle up?',
    choices: [
      say('Build a pier out of pretzels.', 'Salt on the bottom. Now I’m hungry again.', 'The pretzels held. We ate the bridge from both ends.'),
      say('Call it a tunnel.', 'I could fill it with chocolate. Save a whole day’s work.', 'Sold out of chocolate tunnels. You want naming rights?'),
    ],
    horn: 'I’ve got timers going off too.', heat: 'Give the bakery a wide berth, would you?', bump: 'Oof. I need both elbows for work.',
  },
  'bedford-bins': {
    name: 'Cal', role: 'Sample digger',
    day: 'There’s a cough on the only clean drum break I could find today.',
    night: 'Been looping four bars all night. The drummer coughs on the two.',
    choices: [
      say('Make the cough the snare.', 'Pitch it down a hair, leave the room sound on it. Yeah.', 'Your cough snare made the cut. Nobody’s spotted it yet.'),
      say('Try the next bar.', 'The bass comes in there. Might be better with the bass.', 'That extra bar? Bass player slid right into the hook.'),
    ],
    horn: 'Can you do that again in time?', heat: 'I’m going back to the bins till that blows over.', bump: 'My needle hand! Kidding. Careful though.',
  },
  'union-club': {
    name: 'Dani', role: 'Dance regular',
    day: 'I left my jacket at the club. Ticket’s in the pocket, naturally.',
    night: 'I checked my jacket and left the ticket in it. Help me think.',
    choices: [
      say('What else is in there?', 'Half a roll of peppermints and my old apartment key. That should do it.', 'Got my jacket back. You saved me a very cold walk.'),
      say('Try the lost and found.', 'They still have my umbrella from last spring. Might as well.', 'Took your advice. Came home with an umbrella and two jackets.'),
    ],
    horn: 'Sorry, thought that was my ride.', heat: 'My friends are inside. I’m staying out of this.', bump: 'Save it for the dance floor.',
  },
  'smith-night': {
    name: 'Sky', role: 'Backup singer',
    day: 'First time singing lead tonight. Where do I look when I go up there?',
    night: 'They want me out front for a verse. Where do I look?',
    choices: [
      say('Find one friendly face.', 'My aunt’s coming. I’ll sing it to her.', 'I found my aunt in the front row. She did the harmony.'),
      say('Look over their heads.', 'Right at the exit sign. I already know where that is.', 'I got through my verse. You and that little red sign got me through it.'),
    ],
    horn: 'I was trying to find my note.', heat: 'Too loud out here for me.', bump: 'Let me catch my breath.',
  },
  'columbia-crew': {
    name: 'Red', role: 'Crane operator',
    day: 'From the cab of that crane I can see clear across Brooklyn. Guess what I watch.',
    night: 'Best view on the night shift is up in the crane. Guess what I look for.',
    choices: [
      say('The ships coming in?', 'Those too. Mostly I look for my kitchen window.', 'Saw a ship today I thought you’d like. Whole deck full of buses.'),
      say('Somebody waiting up for you?', 'My kid sticks a paper star in the window. Big yellow thing.', 'You remember the star? We’ve got a moon up there now too.'),
    ],
    horn: 'Two short blasts means back up around here.', heat: 'Keep clear of the gate. We’ve got trucks coming.', bump: 'Careful where you step in the yard.',
  },
  'yard-shift': {
    name: 'Dusty', role: 'Warehouse drummer',
    day: 'Empty containers sound incredible. Me and the crew want to cut a record in one.',
    night: 'We get an empty container for an hour after shift. What should we record?',
    choices: [
      say('Stomp in your work boots.', 'All six of us? The foreman’s going to feel that in his chair.', 'Tried your boot rhythm. The foreman came in on the four.'),
      say('One quiet handclap.', 'Let it bounce all the way back. I can leave room for that.', 'I counted five echoes off that clap. Five!'),
    ],
    horn: 'That’ll wake the second shift.', heat: 'I’m due back at the gate. Good luck.', bump: 'Good thing I’ve got steel toes.',
  },
  'prospect-loop': {
    name: 'Terry', role: 'Relay runner',
    day: 'My little brother wants to race me. He’s gotten awfully tall.',
    night: 'I’ve been sneaking in extra laps. My little brother challenged me to a race.',
    choices: [
      say('Give him a head start.', 'He got three steps last year. I was looking at his back the whole way.', 'Gave him the head start. He waited for me at the finish.'),
      say('Ask for one yourself.', 'You’ve seen him run, haven’t you?', 'He gave me ten yards. I needed eleven.'),
    ],
    horn: 'I’m already going as fast as I can!', heat: 'I’ll finish this lap somewhere else.', bump: 'Plenty of room to pass.',
  },
  'bowl-warmup': {
    name: 'Sid', role: 'Home supporter',
    day: 'Our end of the stadium needs a new chant. What have you got?',
    night: 'Nobody can agree on a chant for the next game. Give me a start.',
    choices: [
      say('Two claps, then Brooklyn.', 'Easy enough for the back row. They’re always a beat late.', 'We tried your two claps. The whole end joined in.'),
      say('Sing the keeper’s name.', 'That’s fair. Last week the keeper did most of the work.', 'The keeper waved when we sang. That was your idea.'),
    ],
    horn: 'Save that for the final whistle!', heat: 'I’m not missing kickoff over this.', bump: 'That’s a foul where I’m sitting.',
  },
  'clinton-walk': {
    name: 'Marlowe', role: 'Ferry deckhand',
    day: 'I can still feel the deck moving under me. Does this street look level to you?',
    night: 'Last boat’s tied up. I’m still rocking. Is Clinton Street on a slant?',
    choices: [
      say('It’s pretty flat.', 'All right. I’ll give my legs another block to get ashore.', 'You were right about the street. My legs caught up around Bedford.'),
      say('There’s a little slope.', 'Thanks. I’ll tell the crew I got a second opinion.', 'The whole crew’s blaming the hill now. You started something.'),
    ],
    horn: 'Easy, we’re already ashore.', heat: 'I’m heading home. You take the other side.', bump: 'Still getting my land legs here.',
  },
}

export const NEIGHBOR_VOICES = Object.fromEntries(
  Object.entries(routes).map(([id, voice]) => [id, { id, ...voice }]),
)

export function neighborVoice(activityId) {
  return Object.hasOwn(NEIGHBOR_VOICES, activityId) ? NEIGHBOR_VOICES[activityId] : null
}
