"use client"

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import {
  Album, ArrowRight, BookOpen, Building2, Check, ChevronDown, ChevronUp, Clock3, Compass,
  Computer, Disc3, DoorOpen, Flame, GalleryVerticalEnd, Grid2x2, Headphones, Image as Picture,
  Cat, Images, KeyRound, LampDesk, Monitor, Moon, Music4, Radio, ReceiptText, Shirt, Sofa, Speaker,
  Sun, Sunset, Ticket, Trophy, Tv, X, type LucideIcon,
} from "lucide-react"
import { places as labels, wrap, type Lighting, type Place } from "@/lib/room-engine"
import styles from "./explore.module.css"

type Mode = Lighting | "auto"

interface Choice<T> {
  value: T
  label: string
  icon: LucideIcon
  color?: string
}

const icons: Partial<Record<Place, LucideIcon>> = {
  overview: Compass, window: Building2, computer: Monitor, bench: LampDesk, mini: Computer,
  decks: Headphones, speakers: Speaker, crate: Disc3, ipod: Music4, radio: Radio, tv: Tv,
  posters: Images, badco: GalleryVerticalEnd, tickets: Ticket, books: BookOpen, college: Shirt,
  door: DoorOpen, keys: KeyRound, parking: ReceiptText, fireplace: Flame, couch: Sofa, hoops: Trophy,
  marni: Cat, rug: Grid2x2, cap: Shirt, mainstage: Album, spw: Ticket,
}

const lighting: Choice<Mode>[] = [
  { value: "auto", icon: Clock3, label: "New York time", color: "#fff0ce" },
  { value: "golden", icon: Sun, label: "Golden afternoon", color: "#ffbf58" },
  { value: "blue", icon: Sunset, label: "Blue hour", color: "#95cfff" },
  { value: "midnight", icon: Moon, label: "Midnight", color: "#c3b4ff" },
]

interface PickerProps<T> {
  name: "Explore" | "Lighting"
  selected: T
  choices: Choice<T>[]
  triggerIcon: LucideIcon
  triggerLabel: string
  onSelect: (value: T) => void
  reducedMotion: boolean
}

function Picker<T>({ name, selected, choices, triggerIcon: Icon, triggerLabel, onSelect, reducedMotion }: PickerProps<T>) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const isLight = name === "Lighting"
  const count = choices.length
  const initial = Math.max(0, choices.findIndex(item => item.value === selected))
  const [row, setRow] = useState(initial + count)
  const focused = choices[wrap(row, count)]
  const drag = useRef<{ pointer: number; start: number; scroll: number }>()
  const dragged = useRef(false)
  const search = useRef({ keys: "", at: 0 })

  // Scroll the middle copy. Adjacent copies let the wheel turn through either
  // end without an empty half, while assistive technology gets one of each item.
  useLayoutEffect(() => {
    if (!open) return
    const panel = dialog.current!, wheel = list.current!, button = trigger.current!
    const placePanel = () => {
      const bounds = button.getBoundingClientRect()
      panel.style.setProperty("--anchor", (isLight ? window.innerWidth - bounds.right : bounds.left) + "px")
      panel.style.setProperty("--below", bounds.bottom + 5 + "px")
    }
    placePanel()
    panel.showModal()
    wheel.scrollTop = (initial + count) * wheel.children[0].clientHeight
    wheel.focus({ preventScroll: true })
    const cancel = (e: Event) => {
      e.preventDefault()
      panel.close()
      setOpen(false)
      button.focus({ preventScroll: true })
    }
    panel.addEventListener("cancel", cancel)
    window.addEventListener("resize", placePanel)
    return () => {
      window.removeEventListener("resize", placePanel)
      panel.removeEventListener("cancel", cancel)
      panel.close()
      drag.current = undefined
    }
  }, [open, count, initial, isLight])

  function show() {
    dragged.current = false
    search.current.keys = ""
    setRow(initial + count)
    setOpen(true)
  }

  function close(next?: Choice<T>) {
    dialog.current?.close()
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
    // A second visit to the current spot can start music or leave the room.
    if (next && next.value !== selected) onSelect(next.value)
  }

  function scroll() {
    const wheel = list.current!
    const step = wheel.children[0].clientHeight
    let center = wheel.scrollTop / step
    if (!drag.current && (center < count / 2 || center > count * 2.5)) {
      center = count + wrap(center, count)
      wheel.scrollTop = center * step
    }
    setRow(Math.round(center))
    if (reducedMotion) return
    for (let i = Math.floor(center) - 4; i <= Math.ceil(center) + 4; i++) {
      const item = wheel.children[i] as HTMLElement | undefined
      if (!item) continue
      const offset = Math.min(3, Math.max(-3, center - i))
      item.style.setProperty("--angle", offset * 16 + "deg")
      item.style.setProperty("--depth", -offset * offset * 13 + "px")
    }
  }

  function jump(to: number) {
    const wheel = list.current!
    const next = to < 0 || to >= 3 * count ? count + wrap(to, count) : to
    // Update the active option synchronously, including rapid key repeats.
    const step = wheel.children[0].clientHeight
    wheel.scrollTop = next * step
    scroll()
    if (!reducedMotion && Math.abs(to - row) === 1 && !dragged.current) {
      const center = Math.round(wheel.scrollTop / step)
      for (let i = center - 3; i <= center + 3; i++) {
        wheel.children[i]?.firstElementChild?.animate(
          [{ translate: `0 ${(to - row) * step * 0.65}px` }, { translate: "0 0" }],
          { duration: 135, easing: "cubic-bezier(.18,.7,.23,1)" },
        )
      }
    }
  }

  function keyDown(event: KeyboardEvent<HTMLDialogElement>) {
    event.stopPropagation()
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const key = event.key
    if (key === "Escape") {
      event.preventDefault()
      close()
      return
    }
    if (key === "Enter" || key === " ") {
      if (event.target === list.current) {
        event.preventDefault()
        close(focused)
      }
      return
    }
    if (key === "Home") jump(count)
    else if (key === "End") jump(count * 2 - 1)
    else if (key === "ArrowUp" || key === "ArrowLeft") jump(row - 1)
    else if (key === "ArrowDown" || key === "ArrowRight") jump(row + 1)
    else if (key === "PageDown" || key === "PageUp") jump(row + (key === "PageUp" ? -1 : 1) * Math.min(5, count - 1))
    else if (key.length === 1) {
      const previous = search.current
      const letters = (event.timeStamp - previous.at < 700 ? previous.keys : "") + key.toLowerCase()
      search.current = { keys: letters, at: event.timeStamp }
      const prefix = /^(.)(?:\1)+$/.test(letters) ? letters[0] : letters
      for (let i = 1; i <= count; i++) {
        if (choices[wrap(row + i, count)].label.toLowerCase().startsWith(prefix)) {
          jump(row + i)
          break
        }
      }
    } else return
    event.preventDefault()
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== event.pointerId) return
    drag.current = undefined
    const wheel = event.currentTarget
    wheel.removeAttribute("data-dragging")
    if (dragged.current) jump(Math.round(wheel.scrollTop / wheel.children[0].clientHeight))
  }

  return (
    <div className={styles.root} data-light={isLight}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={name}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={isLight ? choices[initial].label : triggerLabel}
        onClick={show}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
          e.preventDefault()
          e.stopPropagation()
          show()
        }}
      >
        <Icon size={17} aria-hidden />
        <span>{triggerLabel}</span>
        <ChevronDown size={14} aria-hidden />
      </button>
      {open && (
        <dialog
          ref={dialog}
          className={styles.overlay}
          data-light={isLight}
          data-reduced={reducedMotion}
          aria-label={name}
          onKeyDown={keyDown}
          onKeyUp={(e) => e.stopPropagation()}
          onClick={(e) => { if (e.target === e.currentTarget) close() }}
        >
          <div className={styles.panel}>
            <div className={styles.heading}>
              <strong>{name}</strong>
              <span aria-hidden>{String(wrap(row, count) + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}</span>
              <button type="button" aria-label={`Close ${name}`} onClick={() => close()}><X size={17} /></button>
            </div>
            <div className={styles.well}>
              <div className={styles.band} aria-hidden />
              <div
                id={id}
                ref={list}
                className={styles.wheel}
                tabIndex={0}
                role="listbox"
                aria-label={name}
                aria-activedescendant={id + "-" + row}
                onScroll={scroll}
                onPointerDown={(e) => {
                  dragged.current = false
                  if (e.pointerType === "touch" || e.button !== 0) return
                  drag.current = { pointer: e.pointerId, start: e.clientY, scroll: e.currentTarget.scrollTop }
                }}
                onPointerMove={(e) => {
                  const d = drag.current
                  if (!d || d.pointer !== e.pointerId || !e.buttons) return
                  const delta = d.start - e.clientY
                  if (!dragged.current && Math.abs(delta) < 4) return
                  dragged.current = true
                  e.currentTarget.setPointerCapture(e.pointerId)
                  e.currentTarget.setAttribute("data-dragging", "")
                  e.currentTarget.scrollTop = d.scroll + delta
                }}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
                onLostPointerCapture={finishDrag}
              >
                {Array.from({ length: count * 3 }, (_, slot) => {
                  const index = slot % count
                  const item = choices[index]
                  const Glyph = item.icon
                  const offset = slot - row
                  return (
                    <div
                      id={id + "-" + slot}
                      key={slot}
                      className={styles.option}
                      role="option"
                      aria-hidden={offset < -Math.floor(count / 2) || offset >= Math.ceil(count / 2)}
                      aria-posinset={index + 1}
                      aria-setsize={count}
                      aria-selected={slot === row}
                      aria-current={item.value === selected ? "true" : undefined}
                      onClick={() => { if (!dragged.current) close(item) }}
                    >
                      <span className={styles.face}>
                        <Glyph size={20} strokeWidth={1.8} color={item.color} aria-hidden />
                        <span>{item.label}</span>
                        {item.value === selected && <Check size={16} strokeWidth={2.5} aria-hidden />}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
            <div className={styles.footer}>
              <button type="button" aria-label="Previous option" onClick={() => jump(row - 1)}><ChevronUp size={18} /></button>
              <button type="button" aria-label="Next option" onClick={() => jump(row + 1)}><ChevronDown size={18} /></button>
              <button type="button" className={styles.go} onClick={() => close(focused)}>
                {focused.value === selected ? "Done" : isLight ? "Apply" : "Visit"}
                {focused.value === selected || isLight ? <Check size={16} /> : <ArrowRight size={16} />}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  )
}

export function RoomExplore({ places, place, onSelect, reducedMotion }: {
  places: readonly Place[]
  place: Place
  onSelect: (place: Place) => void
  reducedMotion: boolean
}) {
  const options = places.includes(place) ? places : [...places, place]
  return (
    <Picker
      name="Explore"
      selected={place}
      choices={options.map(value => ({ value, label: labels[value], icon: icons[value] ?? Picture }))}
      triggerIcon={Compass}
      triggerLabel={place === "overview" ? "Explore" : labels[place]}
      onSelect={onSelect}
      reducedMotion={reducedMotion}
    />
  )
}

export function RoomLighting({ value, current, clock, onSelect, reducedMotion }: {
  value: Mode
  current: Lighting
  clock: string
  onSelect: (value: Mode) => void
  reducedMotion: boolean
}) {
  return (
    <Picker
      name="Lighting"
      selected={value}
      choices={lighting}
      triggerIcon={{ golden: Sun, blue: Sunset, midnight: Moon }[current]}
      triggerLabel={value === "auto" ? clock : lighting.find(item => item.value === value)!.label}
      onSelect={onSelect}
      reducedMotion={reducedMotion}
    />
  )
}
