const tapeShelf = {
  slug: "tape-shelf",
  title: "Tape Shelf",
  date: "2026-10-30",
  caption: "BADCO mixes, filed under play.",
  description: "Pull a tape from the rack. The mixes are from BADCO parties and gigs around New York; the labels are new.",
  medium: "Music",
  notes: [
    "Start with the existing BADCO archive, keeping every original title and artist.",
    "Give each mix a repeatable paper label, a color family, and a place on the shelf.",
    "Use the desktop’s shared player so a mix keeps going after the window closes.",
  ],
  references: [
    { label: "BADCO · notgoodcompany.com", url: "https://www.notgoodcompany.com/" },
    { label: "Cassette label study · DEAD SYNTAX", url: "https://x.com/deadsyntax777/status/2114492347996103060" },
  ],
} as const

export default tapeShelf
