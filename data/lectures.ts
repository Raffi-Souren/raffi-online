export type LectureId =
  | "free-game"
  | "games"
  | "crates"
  | "studio"
  | "replay"
  | "garage-school"
  | "rail-wall"
  | "hicks-wall"

export const STUDY_PATHS = {
  street: "Street design",
  sound: "Sound",
  play: "Games & systems",
} as const
export type StudyPath = keyof typeof STUDY_PATHS

export interface LectureSession {
  path: StudyPath
  question: string
  practiceApp?: LectureSession["app"]
  id: LectureId
  title: string
  hint: string
  app: "blogroll" | "world" | "crates" | "games" | "lab" | "replay"
  /** A mural card: the wall's place in Raffi World, as its pin names it. */
  wall?: string
  prompt: string
  items: {
    title: string
    source: string
    url: string
    kind: "Talk" | "Interview" | "Set" | "Exhibition" | "Course"
  }[]
}

export const LECTURES: readonly LectureSession[] = [
  {
    id: "free-game",
    path: "street",
    question: "How does a neighborhood fit on a T-shirt?",
    title: "From street sign to shirt",
    hint: "Collect the study card beside FREE GAME in Blogroll.",
    app: "blogroll",
    practiceApp: "world",
    prompt: "Find a sign in Raffi World. Sketch it on a shirt. How much can you leave out before you lose the block it came from?",
    items: [
      {
        title: "Naomi Campbell Meets Virgil Abloh",
        source: "Vogue",
        url: "https://www.youtube.com/watch?v=DdRcWYiJecs",
        kind: "Interview",
      },
      {
        title: "Virgil Abloh: The Codes",
        source: "The Shed",
        url: "https://www.theshed.org/program/602-virgil-abloh-the-codes",
        kind: "Exhibition",
      },
    ],
  },
  {
    id: "games",
    path: "play",
    question: "Could one earlier turn save your next run?",
    title: "The turn you chose",
    hint: "Open Snake, Brick Breaker, Minesweeper or a Willow Arcade cabinet.",
    app: "games",
    prompt: "Play Snake twice. On the second run, keep a path back to the center open. Which turn changed the ending?",
    items: [
      {
        title: "Games · A short talk by Stuart Lee",
        source: "University of Oxford",
        url: "https://podcasts.ox.ac.uk/games-short-talk-stuart-lee",
        kind: "Talk",
      },
      {
        title: "Bret Victor · Inventing on Principle",
        source: "CUSEC · 2012",
        url: "https://worrydream.com/InventingOnPrinciple/",
        kind: "Talk",
      },
    ],
  },
  {
    id: "crates",
    path: "sound",
    question: "Which drum, voice or scratch could tie two records together?",
    title: "The next record",
    hint: "Play Downtown Dig, then pull a record at Raf’s Records.",
    app: "crates",
    prompt: "Listen to your pick, then hit Shuffle. Find a sound they share and count the beats to where you’d bring in the second record.",
    items: [
      {
        title: "Making Music with Sound Archives",
        source: "University of Oxford · X and Rawz at the Pitt Rivers Museum",
        url: "https://podcasts.ox.ac.uk/making-music-sound-archives",
        kind: "Talk",
      },
      {
        title: "Stretch Armstrong at 214 Mulberry",
        source: "Aimé Leon Dore",
        url: "https://www.youtube.com/watch?v=_hYIWAxNTC4",
        kind: "Set",
      },
      {
        title: "Classic Never Get Old!",
        source: "mindspray",
        url: "https://www.youtube.com/watch?v=olajGopdELY",
        kind: "Set",
      },
      {
        title: "paris vol. 6",
        source: "aprtment life",
        url: "https://www.youtube.com/watch?v=y0KlhFlMpE4",
        kind: "Set",
      },
      {
        title: "Madlib",
        source: "Red Bull Music Academy · New York 2016",
        url: "https://redbullmusicacademy.com/lectures/madlib-2016",
        kind: "Talk",
      },
    ],
  },
  {
    id: "studio",
    path: "play",
    question: "Where did the work of an old chip go?",
    title: "Inside the machine",
    hint: "Open Architecture Studio in the Lab.",
    app: "lab",
    prompt: "Pull a machine apart in the Studio. Pick one layer, jump ahead an era and find the part that took over its job.",
    items: [
      {
        title: "Onur Mutlu · Computer Architecture, Lecture 1",
        source: "Carnegie Mellon University · 2015",
        url: "https://www.youtube.com/watch?v=zLP_X4wyHbY&list=PL5PHm2jkkXmi5CxxI7b3JCL1TWybTDtKq",
        kind: "Course",
      },
      {
        title: "Steve Jobs’ 2005 Stanford Commencement Address",
        source: "Stanford University",
        url: "https://www.youtube.com/watch?v=UF8uR6Z6KLc",
        kind: "Talk",
      },
      {
        title: "Andrej Karpathy · Deep Dive into LLMs like ChatGPT",
        source: "Andrej Karpathy · 2025",
        url: "https://www.youtube.com/watch?v=7xTGNNLPyMI",
        kind: "Talk",
      },
    ],
  },
  {
    id: "replay",
    path: "sound",
    question: "What would you ask a DJ who took two different paths to the same drop?",
    title: "Two takes, one question",
    hint: "Choose “To the split” in REPLAY.EXE.",
    app: "replay",
    prompt: "Stop the mix at the split. Write one question for the DJ about that move. Play both takes and see if your question changes.",
    items: [
      {
        title: "Kanye West · 2013",
        source: "The Breakfast Club",
        url: "https://www.youtube.com/watch?v=zOHhaMvk-XM",
        kind: "Interview",
      },
      {
        title: "Kanye West · 2015",
        source: "The Breakfast Club",
        url: "https://www.youtube.com/watch?v=toWk6mybzVE",
        kind: "Interview",
      },
      {
        title: "Charlamagne Tha God Interviews Kanye West",
        source: "Charlamagne Tha God",
        url: "https://www.youtube.com/watch?v=zxwfDlhJIpw",
        kind: "Interview",
      },
      {
        title: "Moodymann",
        source: "Red Bull Music Academy · London 2010",
        url: "https://www.redbullmusicacademy.com/lectures/moodymann-henny-and-kenny",
        kind: "Talk",
      },
      {
        title: "Larry Heard",
        source: "Red Bull Music Academy · Moscow 2018",
        url: "https://www.redbullmusicacademy.com/lectures/larry-heard-2018",
        kind: "Talk",
      },
    ],
  },
  {
    id: "garage-school",
    path: "street",
    question: "What rhythm do you hear in a Brooklyn stoop?",
    title: "A beat for the stoop",
    hint: "Trace every mark at Crib Garage and sign your wall.",
    app: "world",
    wall: "Crib Garage",
    prompt: "Tap out the stairs you painted. Add a dot on each step where you hear the kick drum. How does the climb sound now?",
    items: [
      {
        title: "Virgil Abloh · Insert Complicated Title Here",
        source: "Harvard Graduate School of Design",
        url: "https://www.youtube.com/watch?v=qie5VITX6eQ",
        kind: "Talk",
      },
    ],
  },
  {
    id: "rail-wall",
    path: "street",
    question: "Can two colors show the moment a skater leaves the rail?",
    title: "A rail in two inks",
    hint: "At the Skate Park, hit all marks, use two inks and sign.",
    app: "world",
    wall: "Skate Park",
    prompt: "Trace the rail twice. Let the second color lift off where you’d pop an ollie and meet the first line again at the landing.",
    items: [
      {
        title: "Virgil Abloh · Theoretically Speaking",
        source: "Rhode Island School of Design",
        url: "https://digitalcommons.risd.edu/visitingartistsandspeakers_video/5/",
        kind: "Talk",
      },
      {
        title: "Kerwin Frost Talks to Tremaine Emory, Bloody Osiris and A$AP Nast",
        source: "Complex",
        url: "https://www.youtube.com/watch?v=JBHQUatDe5E",
        kind: "Interview",
      },
    ],
  },
  {
    id: "hicks-wall",
    path: "street",
    question: "Can a mural say something different on foot and at speed?",
    title: "Hicks at two speeds",
    hint: "At Hicks Lookout, hit all marks, use two cap sizes and sign.",
    app: "world",
    wall: "Hicks Lookout",
    prompt: "Paint the turn with the Fat cap. Hide a word inside it with the Fine cap. Ride past, then walk back and see when you can read it.",
    items: [
      {
        title: "Virgil Abloh · Everything in Quotes",
        source: "Columbia GSAPP",
        url: "https://www.youtube.com/watch?v=nkMWMBsCd9k",
        kind: "Talk",
      },
      {
        title: "Jay-Z in Conversation with Dean Baquet",
        source: "The New York Times",
        url: "https://www.youtube.com/watch?v=XbuQAbG2AZ0",
        kind: "Interview",
      },
    ],
  },
]
