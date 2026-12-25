import * as THREE from "three"
import { STOOP_MOVES, moveReach, windup, type StoopAttack, type StoopFighter } from "./stoop-fighter-engine"
import { FOOT, clamp, lerp, quat, smoothstep, vec, type StoopPose, type StoopSkeleton } from "./stoop-rig"

export const UNITS = 75
type Triple = [number, number, number]

/** How somebody carries themselves. Hands are measured from their own
 * shoulder in arm lengths: forward, up, and out from the chest. The lead
 * hand and foot are the ones nearer the opponent. */
export interface Carriage {
  /** Leg extension: 1 is locked straight. */
  knees: number
  /** Lead foot forward, rear foot back, and how wide each stands. */
  feet: [number, number, number, number]
  heel: number
  /** Turn of the chest towards the camera, tip towards the opponent, and tilt. */
  yaw: number
  lean: number
  tilt: number
  lead: Triple
  rear: Triple
  /** How far the elbows wing out. */
  wing: [number, number]
  twist: [number, number]
  bend: [number, number]
  head: Triple
  /** Weight shifting up and down, side to side, and how quickly. */
  bounce: number
  sway: number
  pulse: number
}

const boxer: Carriage = {
  knees: .945, feet: [.33, -.32, .12, .15], heel: .3, yaw: -.52, lean: -.13, tilt: 0,
  lead: [.64, .05, -.12], rear: [.4, .08, -.1], wing: [.35, .75], twist: [.35, .2], bend: [0, 0],
  head: [-.02, -.18, 0], bounce: .013, sway: .012, pulse: .125,
}

type Loose = Partial<Carriage>
interface Character {
  fight: Loose
  /** Held on the selection screen, in the introduction and after a win. */
  show: Loose
  /** How far a load on the back props somebody up when they land on it. */
  pack?: number
}

export const STOOP_CARRIAGE: Character[] = [
  // Sonny: loose shoulders on the beat; one hand on the headphones to show off.
  { fight: { bounce: .02, sway: .02, lead: [.62, .02, -.06], rear: [.4, .06, -.06] },
    show: { knees: .985, feet: [.2, -.2, .12, .15], heel: 0, lean: .03, tilt: .05, lead: [.34, -.52, .3], rear: [.2, .02, -.12], wing: [.9, 1.2], twist: [.2, -.4], head: [.08, -.1, .1] } },
  // Tempo Lin: tight high guard on a fast count.
  { fight: { knees: .95, bounce: .011, pulse: .2, lead: [.7, .1, -.12], rear: [.42, .12, -.32], yaw: -.62, twist: [.9, .3], head: [-.04, -.14, 0] },
    show: { knees: .985, feet: [.22, -.2, .1, .14], heel: 0, lean: .02, lead: [.5, -.08, -.38], rear: [.32, .2, .35], wing: [.3, .9], twist: [1.1, .2], head: [.02, -.05, -.08] } },
  // Nico: tall and swaying, lead hand low.
  { fight: { knees: .96, feet: [.4, -.34, .12, .2], sway: .04, pulse: .085, yaw: -.6, lead: [.6, -.3, .05], rear: [.42, .06, -.2], wing: [.5, .7], lean: -.05 },
    show: { knees: .99, feet: [.24, -.2, .12, .16], heel: 0, lean: .05, tilt: -.06, lead: [.28, -.62, .42], rear: [.34, .28, .24], wing: [.8, 1], head: [.1, -.12, -.12] } },
  // Pia: up on her toes, arms carried like a dancer's.
  { fight: { knees: .975, feet: [.3, -.3, .07, .1], heel: .55, bounce: .01, sway: .018, yaw: -.55, lean: -.03, lead: [.74, .12, .12], rear: [.44, .3, .02], wing: [.6, .8], twist: [-.4, -.4], bend: [.25, .25], head: [.05, -.1, 0] },
    show: { knees: .998, feet: [.16, -.16, .04, .06], heel: .4, lean: .04, lead: [.3, -.45, .5], rear: [.16, .48, .1], wing: [1, 1.1], twist: [-.5, -.6], bend: [.35, .4], head: [.1, -.1, .1] } },
  // Dez: hands low, inviting the mistake.
  { fight: { knees: .965, feet: [.3, -.3, .12, .16], heel: .12, bounce: .006, pulse: .07, yaw: -.46, lean: .02, lead: [.62, -.2, .02], rear: [.3, -.42, -.1], wing: [.35, .8], twist: [-.9, .3], head: [.05, -.2, 0] },
    show: { knees: .995, feet: [.18, -.18, .12, .14], heel: 0, lean: .06, lead: [.36, -.36, -.42], rear: [.34, -.18, -.36], wing: [.7, .8], twist: [.2, .2], head: [.1, -.1, 0] } },
  // Kit: low swordless kamae, chain arm across the body.
  { fight: { knees: .9, feet: [.46, -.38, .14, .18], heel: .1, bounce: .005, pulse: .09, yaw: -.64, lean: -.1, lead: [.6, -.12, -.3], rear: [.3, -.3, .12], wing: [.9, .8], twist: [.5, .2] },
    show: { knees: .985, feet: [.24, -.22, .14, .16], heel: 0, lean: 0, lead: [.42, -.22, -.52], rear: [.24, -.62, .3], wing: [1, .8], head: [-.04, -.08, 0] }, pack: .27 },
  // Roar: wide, claws low, ready to pounce.
  { fight: { knees: .92, feet: [.38, -.4, .18, .22], heel: .2, bounce: .012, pulse: .08, yaw: -.4, lean: -.2, lead: [.66, -.1, .16], rear: [.5, -.16, .22], wing: [.9, 1], twist: [.8, .8], bend: [.2, .2], head: [.1, -.14, 0] },
    show: { knees: .985, feet: [.22, -.22, .17, .2], heel: 0, lean: .04, lead: [.36, -.42, .36], rear: [.4, -.3, .2], wing: [1, 1], twist: [.3, .5], head: [.12, -.06, 0] } },
  // Stripes: Muay Thai rhythm, long lead hand feeling for range.
  { fight: { knees: .93, feet: [.34, -.36, .12, .17], heel: .42, bounce: .02, pulse: .16, yaw: -.46, lean: -.12, lead: [.72, .14, -.02], rear: [.42, .16, -.18], wing: [.6, .8], twist: [.7, .4], bend: [.2, .1], head: [-.02, -.16, 0] },
    show: { knees: .98, feet: [.24, -.2, .12, .16], heel: 0, lean: 0, lead: [.5, -.2, .1], rear: [.34, -.04, -.3], wing: [.8, .8], twist: [.4, .3], head: [.04, -.1, .06] } },
  // Jet: arms swept back like wings.
  { fight: { knees: .915, feet: [.36, -.38, .12, .17], heel: .35, bounce: .012, pulse: .1, yaw: -.36, lean: -.3, lead: [.5, -.2, .34], rear: [-.1, -.3, .72], wing: [.8, .5], twist: [.2, .2], head: [.24, -.14, 0] },
    show: { knees: .985, feet: [.2, -.22, .14, .17], heel: 0, lean: .03, lead: [.12, -.66, .5], rear: [.12, -.64, .5], wing: [.8, .8], head: [.1, -.1, 0] } },
  // Knox: planted, fists like doors.
  { fight: { knees: .94, feet: [.38, -.36, .2, .24], heel: 0, bounce: .009, pulse: .06, yaw: -.36, lean: -.16, lead: [.6, -.16, .02], rear: [.46, -.12, -.04], wing: [.9, .9], twist: [.6, .6], head: [.12, -.12, 0] },
    show: { knees: .99, feet: [.22, -.22, .2, .22], heel: 0, lean: .04, lead: [.44, -.24, -.3], rear: [.46, -.2, -.22], wing: [1, 1], twist: [.7, .7], head: [.1, -.06, 0] } },
  // Vega: long low line, rear hand high.
  { fight: { knees: .885, feet: [.5, -.36, .1, .2], heel: .3, bounce: .008, sway: .02, pulse: .09, yaw: -.66, lean: -.04, lead: [.68, -.28, .12], rear: [.12, .5, .22], wing: [.5, .8], twist: [-.4, -.5], bend: [.3, .3], head: [.02, -.16, 0] },
    show: { knees: .992, feet: [.2, -.16, .08, .1], heel: 0, lean: .04, tilt: .05, lead: [.2, -.6, .36], rear: [.3, -.34, .5], wing: [.9, 1.2], twist: [-.3, -.3], head: [.06, -.1, .08] } },
  // Circuit: a rider's tuck, movements that stop dead.
  { fight: { knees: .925, feet: [.4, -.38, .12, .17], heel: .2, bounce: .007, pulse: .15, yaw: -.56, lean: -.26, lead: [.68, -.02, -.04], rear: [.36, -.1, .06], wing: [.8, .9], twist: [.9, .5], head: [.2, -.16, 0] },
    show: { knees: .99, feet: [.2, -.2, .12, .15], heel: 0, lean: .02, lead: [.3, -.56, .3], rear: [.42, .02, -.26], wing: [.8, .9], twist: [.2, .8], head: [.02, -.12, .12] } },
]

const mixTriple = (a: Triple, b: Triple, t: number): Triple => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
function carriage(id: number, show: number): Carriage {
  const c = STOOP_CARRIAGE[id] ?? STOOP_CARRIAGE[0]
  const a = { ...boxer, ...c.fight }
  if (!show) return a
  const b = { ...a, ...c.show }
  const pair = (x: [number, number], y: [number, number]): [number, number] => [lerp(x[0], y[0], show), lerp(x[1], y[1], show)]
  return {
    knees: lerp(a.knees, b.knees, show), heel: lerp(a.heel, b.heel, show), yaw: lerp(a.yaw, b.yaw, show),
    lean: lerp(a.lean, b.lean, show), tilt: lerp(a.tilt, b.tilt, show), bounce: lerp(a.bounce, b.bounce * .4, show),
    sway: lerp(a.sway, b.sway * .5, show), pulse: a.pulse,
    feet: a.feet.map((x, i) => lerp(x, b.feet[i], show)) as Carriage["feet"],
    lead: mixTriple(a.lead, b.lead, show), rear: mixTriple(a.rear, b.rear, show), head: mixTriple(a.head, b.head, show),
    wing: pair(a.wing, b.wing), twist: pair(a.twist, b.twist), bend: pair(a.bend, b.bend),
  }
}

const turn = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "ZYX"))

/** Read the same frame data as the hit test and work out where everything is. */
export function strike(k: StoopSkeleton, f: StoopFighter, opponent: StoopFighter, frame: number, id: number, perk: number, show: number): StoopPose {
  const { action, actionFrame: t, height, facing } = f
  const attack = STOOP_MOVES[action as StoopAttack]
  const kick = action === "kick" || action === "sweep" || action === "airKick"
  const hook = action === "low" || action === "airPunch"
  const jab = action === "jab"
  const sweep = action === "sweep"
  const guard = action === "guard" || action === "block" ? 1 : 0
  const c = carriage(id, show)
  const hurt = action === "hurt" ? Math.sin(Math.PI * Math.min(.95, (t + 4) / 20)) : 0
  const fall = action === "down" ? smoothstep(t + 1, 0, 11) * (f.hp ? 1 - smoothstep(t, 21, 32) : 1) : 0
  const breath = Math.sin(frame * c.pulse + id * 2)
  const drift = Math.sin(frame * c.pulse * .5 + id)

  // Two equally matched advances, or a corner, leave both shoes set.
  let pace = action === "walk" && f.x > 40 && f.x < 600 ? f.vx : 0
  if (pace && Math.abs(opponent.x - f.x) <= 56 && opponent.height < 84) {
    pace = opponent.x === 40 || opponent.x === 600 ? 0 : (pace + opponent.vx) * .5
  }
  const walking = pace !== 0
  const beat = perk === 5 ? 6 : 7.5
  const phase = (t / beat + .5) % 2
  const step = phase % 1
  const opening = phase < 1 ? 1 : -1
  const travel = Math.sign(pace * facing)
  const swing = travel * opening
  const lift = walking ? Math.sin(Math.PI * step) : 0
  const transfer = walking ? smoothstep(step, 0, 1) : 0
  const slip = f.depth / 48
  const dash = action === "backdash" ? 1 - smoothstep(t, 6, 21) : 0
  const recoil = action === "wall" ? (.5 + .5 * smoothstep(t, 0, 4)) * (1 - smoothstep(t, 4, 14)) : 0
  const slump = action === "wall" ? smoothstep(t, 5, 14) * (1 - smoothstep(t, 15, 31)) : 0
  const air = smoothstep(height, 0, 48)
  const crouch = f.crouching ? 1 : 0

  // Chamber, contact and recovery.
  const start = attack ? windup(perk, action as StoopAttack) : 0
  const out = attack ? smoothstep(t, 0, start) : 0
  const extend = attack ? out * (1 - smoothstep(t, start + attack.active, attack.duration)) : 0
  const chamber = Math.sin(extend * Math.PI)
  const load = attack && t < start ? Math.sin(Math.PI * out) : 0
  const jabbing = jab ? extend : 0, hooking = hook ? extend : 0, kicking = kick ? extend : 0
  const wind = action === "block" ? (1 - t / f.duration) * .065 : 0
  const gap = Math.abs(opponent.x - f.x) / UNITS
  const target = attack ? Math.min(moveReach(perk, action as StoopAttack) / UNITS, gap + (f.contact ? .015 : .14)) : 0
  const track = attack && (sweep || attack.level === "overhead") ? clamp((opponent.depth - f.depth) / UNITS, -.52, .52) : 0

  // --- hips ---
  const [front, back, leadZ, rearZ] = c.feet
  // Somebody who stands narrow opens up to shuffle, so the feet never meet.
  const open = walking ? Math.max(0, .74 - front + back) / 2 : 0
  const leadX = front + open, rearX = back - open
  const stride = (leadX - rearX) / 2
  const reach = k.leg * lerp(c.knees, .985, kicking * (sweep ? 0 : 1))
  let tall = k.stand - k.leg + Math.sqrt(Math.max(.05, reach * reach - stride * stride))
  tall = lerp(tall, k.stand * .56, crouch) + c.bounce * breath - .02 * load
  const middle = (leadX + rearX) / 2
  const hip = vec(middle + .02 * breath * c.sway * 20 + .1 * jabbing + .14 * hooking + .14 * kicking - .05 * load - .16 * fall, tall, .4 * c.sway * drift)
  if (walking) {
    hip.x = middle + .025 * travel * lift
    hip.y -= .012 + .035 * opening * (transfer - .5)
    hip.z += .035 * swing * lift
  }
  // A strike that needs more reach than the limb has takes it from the hips.
  const span = kick ? k.leg * .97 : k.arm * .97 + .2
  const level = sweep ? .1 : action === "airKick" ? .45 : 1.24
  const flat = kick ? Math.sqrt(Math.max(.1, span * span - (level - hip.y) ** 2)) : span
  const drive = attack ? Math.max(0, target - (kick ? .1 : .09) - flat - hip.x) * (kick ? kicking : Math.max(jabbing, hooking)) : 0
  hip.x += drive - .1 * dash - .09 * recoil + .04 * slump
  hip.y -= .09 * slip + .1 * dash + .16 * slump + .03 * hurt
  hip.y = lerp(hip.y, .16 + .02 * (k.stand - .95) + (STOOP_CARRIAGE[id]?.pack ?? 0), fall)

  // --- trunk: the pelvis leads, the chest follows further ---
  const yaw = c.yaw - .34 * jabbing + 1.12 * hooking + (sweep ? 1.35 : 1.2) * kicking - .22 * load - .05 * breath * (1 - show) + .3 * slip
  const lean = c.lean - .1 * jabbing - .24 * hooking + (sweep ? -.34 : .5) * kicking + .42 * hurt + wind + .42 * recoil - .45 * slump - .16 * dash - .1 * slip - .2 * crouch * (1 - kicking) - .1 * air
  const tilt = c.tilt + .05 * drift * c.sway * 20 + .2 * slip + (kick && !sweep ? .3 * kicking : 0)
  const pelvis = turn(tilt * .4, lerp(c.yaw, yaw, .8) * .72, lerp(lean * .35 - .04, 1.5, fall))
  const chest = turn(lerp(tilt, 0, fall), lerp(yaw, -.2, fall), lerp(lean, 1.5, fall))
  const [nod, look, cock] = c.head
  const head = turn(cock + .1 * slip, look + .1 * hooking - .15 * jabbing + .24 * kicking + .3 * slip + .04 * drift, lerp(nod + .55 * hurt + .6 * recoil - .5 * slump - .08 * guard - .04 * breath * show, 1.38, fall))

  // --- hands ---
  const shoulders = [-1, 1].map(side => {
    const s = k.joint("shoulder.R"), p = k.joint("pelvis"), up = k.joint("spine-3")
    const low = up.clone().sub(p).applyQuaternion(pelvis.clone().slerp(chest, .4)).add(hip)
    return vec(s.x - up.x, s.y - up.y, s.z * side).applyQuaternion(chest).add(low)
  })
  const neck = shoulders[0].clone().lerp(shoulders[1], .5)
  const A = k.arm
  const hands = [0, 1].map(i => {
    const side = i ? 1 : -1
    const shoulder = shoulders[i]
    const [x, y, z] = i ? c.rear : c.lead
    const rhythm = Math.sin(frame * c.pulse + id * 2 - .7 - i * .9)
    const at = shoulder.clone().add(vec(x * A, y * A + .012 * rhythm, side * z * A))
    // Wings, claws and wrapped arms hold their place against the chest.
    const block = vec(neck.x + (i ? .2 : .3), neck.y + (i ? .15 : .09) - wind, side * .055)
    at.lerp(block, Math.max(guard, crouch * .55 * (1 - extend)))
    if (walking) at.add(vec(i ? -.02 : .035 * lift, .02 * lift, 0))
    at.add(vec(-.09 * slip - .06 * dash - .16 * recoil, .08 * slip + .05 * dash - hurt * .26 - .3 * recoil - .36 * slump, side * (.18 * recoil + .06 * slump + .1 * hurt)))
    if (air) at.add(vec(-.08 * air * (1 - extend), .06 * air, side * .08 * air))
    let twist = c.twist[i], wrist = c.bend[i]
    const pole = vec(-.35, -1, side * c.wing[i])
    if (jab && !i) {
      at.lerp(vec(Math.max(.43, target - .09), lerp(1.3, 1.42, clamp(k.stand - .9, 0, .4)), track + .02), jabbing)
      twist = lerp(twist, 1.35, jabbing); wrist *= 1 - jabbing
    }
    if (hook && i) {
      const goal = vec(Math.max(.43, target - .09), action === "low" ? .56 : .74, .012 + track)
      at.add(vec(-.2 * load, (action === "airPunch" ? .45 : -.05) * load, .16 * load))
      at.lerp(goal, hooking).add(vec(0, (action === "airPunch" ? .22 : 0) * chamber, .12 * chamber))
      twist = lerp(twist, 1.2, hooking)
      pole.lerp(vec(-.3, .2, 1), hooking * .7)
    }
    if (kick) {
      // Throw the striking side's arm back and keep the other by the chin.
      if (sweep && !i) at.lerp(vec(hip.x - .12, .1, -.42), kicking)
      else at.lerp(i ? shoulder.clone().add(vec(-.42 * A, -.62 * A, .5 * A)) : neck.clone().add(vec(.24, .02, -.02)), kicking)
    }
    // One arm flung past the head, the other out by the hip.
    at.lerp(hip.clone().add(i ? vec(-.1, -.03, side * .43) : vec(-.86, .02, side * .4)).setY(.13), fall)
    pole.lerp(vec(-.2, .5, side), fall)
    return { at, pole, twist, bend: wrist }
  }) as StoopPose["hands"]

  // --- feet ---
  const feet = [0, 1].map(i => {
    const front = i ? -1 : 1, side = -front
    const at = vec(i ? rearX : leadX, FOOT, side * (i ? rearZ : leadZ))
    at.x += .05 * front * crouch + drive * .78 + .055 * front * slump
    at.y += air * (i ? .3 : .2)
    at.x += air * (i ? -.12 : .04)
    let heel = i ? c.heel : 0
    if (walking) {
      // Cancel root motion exactly under the planted shoe. Its partner
      // covers both steps in one low arc, easing to rest at contact.
      const distance = Math.abs(pace) * beat / UNITS
      const offset = front === swing ? 2 * transfer - step : step
      at.x += front * opening * distance * (offset - .5)
      if (front === swing) at.y += .068 * lift
    }
    if (action === "sidestep") {
      // The camera-side foot initiates; its partner catches up.
      const outside = i === 1
      const away = smoothstep(t, outside ? 0 : 2, outside ? 5 : 9)
      const back = smoothstep(t, outside ? 14 : 11, outside ? 21 : 18)
      at.z += ((away - back) * 48 - f.depth) / UNITS
      at.y += .067 * Math.sin(Math.PI * (away - back))
    }
    if (action === "backdash") {
      const shuffle = smoothstep(t, i ? 0 : 3, i ? 8 : 12)
      at.x += dash * (i ? -.15 : .21) * (1 - shuffle)
      at.y += .092 * Math.sin(Math.PI * shuffle)
    }
    const pole = vec(1, .05, side * .3)
    let pitch = -heel, spin = i ? .62 : -.1
    if (i && kick) {
      at.lerp(vec(Math.max(.5, target - .1), level, .02 + track), kicking)
      at.y += chamber * (sweep ? .05 : .36)
      at.x -= chamber * .16
      at.z += chamber * (sweep ? .4 : .22)
      pole.lerp(sweep ? vec(.2, .5, 1) : vec(.35, 1, .5), Math.max(kicking, load))
      pitch = lerp(pitch, sweep ? -.5 : -.75, kicking)
      spin = lerp(spin, sweep ? -.7 : -.3, kicking)
      heel = 0
    }
    if (!i && kick) spin = lerp(spin, -1.2, kicking)
    if (air && !(i && kick)) pitch = lerp(pitch, -.7, air)
    // Onto the back: knees fold as the hips turn over, then the heels come down.
    at.lerp(vec(.5 + .1 * i, FOOT, side * .15), fall)
    const tuck = fall * smoothstep(height, 0, 18)
    at.y += (i ? .46 : .34) * tuck
    at.x -= .14 * tuck
    pole.lerp(vec(.1, 1, side * .3), fall)
    pitch = lerp(pitch, 0, fall)
    return { at, pole, turn: quat(0, lerp(spin, side * -.35, fall), pitch), toe: heel * (1 - air) * (1 - fall) }
  }) as StoopPose["feet"]
  return { hip, pelvis, chest, head, hands, feet }
}
