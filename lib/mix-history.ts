/**
 * The art of the mix: one job, bringing the next record in on the beat, done
 * five ways, from two turntables to open decks. Track A plays at 124 BPM and
 * track B was cut at 121, so every era has to speed B up by about 2.5%. Each era
 * is a setup that comes apart in layers (bottom to top), and a screen, or a
 * sleeve, in that era's look. Pure data, shared by the 3D scene and the page.
 */

export type MixEraId = "vinyl" | "timecode" | "cdj" | "standalone" | "open"

export interface MixEraLayer {
  label: string
  description: string
}

export interface MixEra {
  id: MixEraId
  label: string
  years: string
  tagline: string
  story: string
  /** Bottom to top: the order the setup comes apart in. */
  layers: readonly MixEraLayer[]
  /** The same mix, as this era showed it to the DJ. */
  screen: {
    title: string
    lines: readonly string[]
    status: string
  }
  /** Where the newer claims come from. */
  sources?: ReadonlyArray<{ label: string; url: string }>
}

/** The job every era does: track A is playing, track B comes in on its beat. */
export const NOW_PLAYING_BPM = 124
export const NEXT_RECORD_BPM = 121

/** The pitch change, in percent, that brings the next record up to the one playing. */
export function pitchFor(from: number, to: number): number {
  return (to / from - 1) * 100
}

/** Where a record ends up once its pitch fader moves this many percent. */
export function tempoAt(bpm: number, pitch: number): number {
  return bpm * (1 + pitch / 100)
}

export const MIX_ERAS: readonly MixEra[] = [
  {
    id: "vinyl",
    label: "Two turntables",
    years: "1970s–90s",
    tagline: "Your ears are the sync button.",
    story: "Two direct-drive turntables and a mixer. Find the first kick of the next record in your headphones, let it go on the beat, then ride the pitch fader until the two kick drums stop galloping. Technics’ SL-1200 line, from 1972, became the club standard: the platter sits right on the motor, holds its speed, and takes a beating.",
    layers: [
      { label: "Table", description: "Decks either side, mixer in the middle. Bass from the speakers is the enemy: it feeds back through the needle." },
      { label: "Motors", description: "Direct drive: the platter sits on the motor itself, so it reaches speed in a moment and holds it." },
      { label: "Mixer", description: "Two channels, a crossfader and a cue button. Its phono stage lifts the needle’s tiny signal to line level." },
      { label: "Tonearms", description: "The cartridge and needle ride the groove. Drop it on the wrong spot and the whole floor hears it." },
      { label: "Records", description: "The music is the groove. A crate weighs what it looks like it weighs." },
    ],
    screen: {
      title: "pencil on the sleeve",
      lines: [
        "B2 · 121 BPM · warm, rolling",
        "now playing: A1 · 124 BPM",
        "cue: first kick after the break",
        "pitch B +2.5   (121 → 124)",
        "drop on the 1 · swap the bass",
      ],
      status: "by ear · one headphone cup on",
    },
  },
  {
    id: "timecode",
    label: "Timecode vinyl",
    years: "2000s",
    tagline: "The record plays a tone. The laptop plays the music.",
    story: "Final Scratch, built by N2IT and sold by Stanton from 2001, pressed a control tone onto vinyl. A laptop reads the tone’s speed and direction and plays a digital file to match, so a scratch still feels like a scratch. Serato’s Scratch Live, with a Rane interface in 2004, made it the standard in booths.",
    layers: [
      { label: "Turntables", description: "The same decks, now playing a remote control." },
      { label: "Control vinyl", description: "No music on it: a steady tone that tells the laptop how fast, which way, and where the needle is." },
      { label: "Interface", description: "A small box turns the tone into numbers and sends the laptop’s audio back to the mixer." },
      { label: "Laptop", description: "The whole crate on a hard drive. Ten thousand records weigh nothing." },
      { label: "Waveforms", description: "Two scrolling pictures of the music. For the first time you can see the kicks line up." },
    ],
    screen: {
      title: "deck view",
      lines: [
        "A  TRACK A       124.0 BPM   ABS",
        "   ▮▯▯▯▮▯▯▯▮▯▯▯▮▯▯▯▮▯▯▯▮▯▯▯",
        "B  TRACK B  121.0 → 124.0   REL",
        "   ▮▯▯▯▮▯▯▯▮▯▯▯▮▯▯▯▮▯▯▯▮▯▯▯",
        "pitch B +2.5 · cut it like vinyl",
      ],
      status: "control tone locked · 33⅓",
    },
  },
  {
    id: "cdj",
    label: "CDJs",
    years: "2000s–10s",
    tagline: "A CD player that thinks it’s a turntable.",
    story: "Pioneer’s CDJ-1000, in 2001, put a big jog wheel on a CD player that behaves like vinyl: press the top and the track stops under your hand. Then USB sticks replaced CDs. You set beat grids and cue points at home, and the players share them over a network cable. Players either side of a four-channel mixer became the booth standard.",
    layers: [
      { label: "Booth", description: "The club’s counter: players either side, mixer in the middle, the same layout in every city." },
      { label: "Mixer", description: "Four channels, three-band EQs, effects, and the network hub that links the players." },
      { label: "Players", description: "A CD slot, then a USB port. The night fits on a stick." },
      { label: "Jog wheels", description: "Touch the top and it holds the track like a hand on a record." },
      { label: "Screens", description: "Waveforms, BPM, and the cue points you set at home." },
    ],
    screen: {
      title: "player display",
      lines: [
        "USB1 › PLAYLISTS › SATURDAY",
        "TRACK B             121.00 BPM",
        "TEMPO +2.5%          ▶ 124.0",
        "HOT CUE  A ●  B ●  C ○",
        "BEAT ▮▮▮▯   LINK: MASTER = A",
      ],
      status: "4 players linked · quantize on",
    },
  },
  {
    id: "standalone",
    label: "All-in-one",
    years: "2010s–20s",
    tagline: "The booth in one box.",
    story: "Two to four decks and a mixer in one case, with its own computer and a touchscreen. No laptop: plug in a stick, or stream. A sync button lines the beats up, and stems pull the vocal out of a track live. The craft moves from keeping time to choosing what plays next.",
    layers: [
      { label: "Chassis", description: "One case, one power cable, one bag." },
      { label: "Computer", description: "A small built-in computer, often running Linux, does what the laptop did." },
      { label: "Mixer section", description: "The mixer in the middle, effects built in." },
      { label: "Decks", description: "Jog wheels, pads and long pitch faders for each deck." },
      { label: "Touchscreen", description: "Search, waveforms and streaming. The crate is a search box." },
    ],
    screen: {
      title: "touchscreen",
      lines: [
        "search: track b",
        "A  124.0  ███████▌░░  -01:42",
        "B  121.0 → 124.0   SYNC ●",
        "stems: vocal ○  drums ●  bass ●",
        "next up: 3 picks from your history",
      ],
      status: "streaming · 2 GB cached offline",
    },
  },
  {
    id: "open",
    label: "Open decks",
    years: "Today",
    tagline: "Your deck. Your code.",
    story: "The open-source Mixxx runs on laptops and on boards as small as a Raspberry Pi. In October 2026 a home-built deck, TriMixxx, ran a Mixxx fork with a salvaged CDJ jog wheel through a nine-hour club night beside the club’s own players, talking their closed network protocol, which its builder learned by watching two CDJs talk. The same month Behringer teased ANIMA, a four-channel standalone around $300–400, pitched as open hardware you can write your own software for. It is still a prototype.",
    layers: [
      { label: "Circuit boards", description: "Boards anyone can make: the design files are published." },
      { label: "Raspberry Pi", description: "A credit-card computer does the work of the laptop, and of the box." },
      { label: "Controller chip", description: "A small chip reads every knob, fader and the jog wheel, and speaks MIDI." },
      { label: "Mixxx", description: "Free software anyone can read, change and share." },
      { label: "The link", description: "It joins the club’s players on their own network, as one of them." },
    ],
    screen: {
      title: "deck shell",
      lines: [
        "$ git clone mixxx && make deck",
        "jog: CDJ wheel · controller: MIDI",
        "link: 2 players found · joined as 3",
        "B  121.0 → 124.0  +2.48%  synced",
        "$ git commit -m \"my own loop roll\"",
      ],
      status: "open source · your deck, your code",
    },
    sources: [
      { label: "TriMixxx source · GitHub", url: "https://github.com/usr-ein/TriMixxx" },
      { label: "Mixxx", url: "https://mixxx.org/" },
      { label: "Behringer’s ANIMA prototype · Digital DJ Tips", url: "https://www.digitaldjtips.com/klark-teknik-anima/" },
    ],
  },
]

export function getMixEra(id: string): MixEra {
  return MIX_ERAS.find((era) => era.id === id) ?? MIX_ERAS[0]
}

export type MixTone = "text" | "dim" | "accent"

/** Each era's screen: its paper or glass, its ink, and its type. */
export const MIX_LOOKS: Record<MixEraId, { background: string; font: string; tones: Record<MixTone, string> }> = {
  // A record sleeve, written on in pencil.
  vinyl: { background: "#efe6d2", font: '"Segoe Print", "Bradley Hand", "Comic Neue", "Chalkboard SE", cursive', tones: { text: "#3a3a3d", dim: "#7b6f58", accent: "#a8322b" } },
  timecode: { background: "#121417", font: "mono", tones: { text: "#dfe3e8", dim: "#7f8892", accent: "#ff8a3d" } },
  cdj: { background: "#050a12", font: "mono", tones: { text: "#e9f1ff", dim: "#6f8ab2", accent: "#ff4c4c" } },
  standalone: { background: "#0f1115", font: "mono", tones: { text: "#f1f3f6", dim: "#8a93a1", accent: "#3fd2ff" } },
  open: { background: "#0b1410", font: "mono", tones: { text: "#cfe9d8", dim: "#6c8f7a", accent: "#7cf29c" } },
}

/** The words in a screen line that the era's display would light up: tempos, the sync, the prompt. */
export function mixTokens(line: string): Array<{ text: string; tone: MixTone }> {
  const out: Array<{ text: string; tone: MixTone }> = []
  const pattern = /(\+\d+(?:\.\d+)?%?|→ ?\d+(?:\.\d+)?|▶ ?\d+(?:\.\d+)?|SYNC ●|synced|^\$)/g
  let last = 0
  for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
    const at = match.index
    if (at > last) out.push({ text: line.slice(last, at), tone: "text" })
    out.push({ text: match[0], tone: "accent" })
    last = at + match[0].length
  }
  if (last < line.length) out.push({ text: line.slice(last), tone: "text" })
  return out
}
