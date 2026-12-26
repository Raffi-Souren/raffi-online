import * as THREE from "three"
import type { StoopChain, StoopHeader } from "./stoop-fighter-file"

/** The arcade skeleton. Every bone is placed on its own in the fighter's
 * space, so a pose is a list of targets rather than a stack of rotations.
 *
 * Targets are written for a fighter facing right, chest to the camera: the
 * lead limbs are the ones on the far side (-Z), the rear limbs are on the
 * camera's side (+Z). Facing left mirrors all of it, so both fighters show
 * their fronts. */
type V = THREE.Vector3
type Q = THREE.Quaternion

const { clamp, lerp, smoothstep } = THREE.MathUtils
export const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const quat = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "YZX"))
const STILL = new THREE.Quaternion()
export const FOOT = .085

export interface Limb {
  /** Wrist or ball of the foot, in the fighter's space. */
  at: V
  /** Where the elbow or knee points. */
  pole: V
}
export interface Hand extends Limb {
  /** Turn of the fist about the forearm, and bend at the wrist. */
  twist: number
  bend: number
}
export interface Foot extends Limb {
  turn: Q
  /** Toes stay flat while the heel comes up. */
  toe: number
}
export interface StoopPose {
  hip: V
  pelvis: Q
  chest: Q
  head: Q
  /** Lead (far side) first, then rear (camera side). */
  hands: [Hand, Hand]
  feet: [Foot, Foot]
}

interface Spot { at: V; turn: Q; stretch: number }
const spot = (): Spot => ({ at: vec(), turn: new THREE.Quaternion(), stretch: 1 })

/** Y runs back up the limb and X towards the bend. */
function frame(direction: V, pole: V, out: Q) {
  const y = direction.clone().negate().normalize()
  const x = pole.clone().addScaledVector(y, -pole.dot(y))
  if (x.lengthSq() < 1e-8) x.set(y.y, -y.x, 0)
  x.normalize()
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
}

function bend(a: V, end: V, pole: V, upper: number, lower: number) {
  const axis = end.clone().sub(a)
  const reach = upper + lower
  const d = Math.max(axis.length(), .02)
  axis.divideScalar(d)
  // A little give keeps a planted foot planted, but a limb never turns to rubber.
  const stretch = clamp(d / (reach * .997), 1, 1.09)
  const u = upper * stretch, l = lower * stretch
  const span = Math.min(d, (u + l) * .9985)
  const along = clamp((u * u - l * l + span * span) / (2 * span), -u, u)
  const side = pole.clone().addScaledVector(axis, -pole.dot(axis))
  if (side.lengthSq() < 1e-8) side.set(axis.y, -axis.x, 0)
  side.normalize()
  return {
    stretch,
    side,
    joint: a.clone().addScaledVector(axis, along).addScaledVector(side, Math.sqrt(Math.max(0, u * u - along * along))),
    end: a.clone().addScaledVector(axis, span),
  }
}

const mirrorVector = (v: V, flip: boolean) => flip ? vec(v.x, v.y, -v.z) : v.clone()
const mirrorTurn = (q: Q, flip: boolean) => flip ? new THREE.Quaternion(-q.x, -q.y, q.z, q.w) : q.clone()

export interface StoopSkeleton {
  root: THREE.Group
  /** Holds the mesh and the bones that are not fists, feet, arms or legs. */
  loose: THREE.Group
  bones: THREE.Bone[]
  inverses: THREE.Matrix4[]
  arm: number
  leg: number
  /** Height of the hip joints above the ball of a planted foot, legs straight. */
  stand: number
  shoulder: number
  place(pose: StoopPose, mirrored: boolean): void
  /** Hair, tails and cloth. steps is how many 60ths of a second went by; 0
   * starts them hanging. thrust, 0 to 1, opens up a jetpack. */
  swing(steps: number, time: number, thrust?: number): void
  joint(name: string): V
}

export function createStoopSkeleton(header: StoopHeader): StoopSkeleton {
  const j = Object.fromEntries(Object.entries(header.joints).map(([k, p]) => [k, vec(...p)])) as Record<string, V>
  const names = [...header.bones, ...header.chains.map(c => c.name)]
  const index = Object.fromEntries(names.map((n, i) => [n, i]))
  const rest = names.map(spot), now = names.map(spot)
  const at = (list: Spot[], n: string) => list[index[n]]

  rest[index.pelvis].at.copy(j.pelvis)
  rest[index.waist].at.copy(j["spine-4"])
  rest[index.chest].at.copy(j["spine-3"])
  rest[index.neck].at.copy(j.neck)
  rest[index.head].at.copy(j.head)
  const size: Record<string, [number, number]> = {}
  for (const X of ["R", "L"]) {
    const [s, e, w] = [j[`shoulder.${X}`], j[`elbow.${X}`], j[`wrist.${X}`]]
    const [h, k, a] = [j[`hip.${X}`], j[`knee.${X}`], j[`ankle.${X}`]]
    size[`arm.${X}`] = [s.distanceTo(e), e.distanceTo(w)]
    size[`leg.${X}`] = [h.distanceTo(k), k.distanceTo(a)]
    const elbow = e.clone().sub(s.clone().lerp(w, .5))
    rest[index[`shoulder.${X}`]].at.copy(j[`clavicle.${X}`])
    limb(rest, X, "arm", s, e, w, elbow, 0, 0)
    limb(rest, X, "leg", h, k, a, vec(1, 0, 0), 0, 0)
    const ball = j[`ball.${X}`], tip = j[`tip.${X}`], line = tip.clone().sub(a).setY(0).normalize()
    const foot = rest[index[`foot.${X}`]], toe = rest[index[`toe.${X}`]]
    foot.at.set(ball.x, FOOT, ball.z)
    foot.turn.setFromUnitVectors(vec(1, 0, 0), line)
    toe.at.copy(ball).setY(Math.min(ball.y, .05))
    toe.turn.copy(foot.turn)
  }

  function limb(list: Spot[], X: string, kind: "arm" | "leg", a: V, b: V, c: V, pole: V, twist: number, wrist: number, stretch = 1) {
    const [n1, n2, n3] = kind === "arm" ? ["arm", "elbow", "fore"] : ["thigh", "knee", "shin"]
    const upper = list[index[`${n1}.${X}`]], hinge = list[index[`${n2}.${X}`]], lower = list[index[`${n3}.${X}`]]
    upper.at.copy(a); hinge.at.copy(b); lower.at.copy(b)
    upper.stretch = lower.stretch = stretch
    frame(b.clone().sub(a), pole, upper.turn)
    frame(c.clone().sub(b), pole, lower.turn)
    hinge.turn.slerpQuaternions(upper.turn, lower.turn, .5)
    if (kind === "leg") return
    const hand = list[index[`hand.${X}`]], sign = X === "R" ? 1 : -1
    hand.at.copy(c)
    hand.turn.copy(lower.turn).multiply(quat(0, twist * sign, 0)).multiply(quat(0, 0, wrist * sign))
    if (twist) lower.turn.multiply(quat(0, twist * sign * .45, 0))
  }

  header.chains.forEach((c, i) => {
    const s = rest[header.bones.length + i]
    s.at.set(...c.a)
    frame(vec(...c.b).sub(s.at), vec(1, .2, .1), s.turn)
  })

  const root = new THREE.Group(), loose = new THREE.Group()
  loose.position.y = 1
  const bones = names.map(name => {
    const b = new THREE.Bone()
    b.name = name
    return b
  })
  // Fists, feet and the four limb segments sit directly under the root, near
  // side first, in the order the arcade tests and the contact shadows read.
  const direct = ["R", "L"].flatMap(X => ["arm", "fore", "hand", "thigh", "shin", "foot"].map(n => `${n}.${X}`)).concat("pelvis", "head")
  const held = new Set(direct)
  for (const n of direct) root.add(bones[index[n]])
  root.add(loose)
  for (const n of names) if (!held.has(n)) loose.add(bones[index[n]])
  const inverses = rest.map(s => new THREE.Matrix4().compose(s.at, s.turn, vec(1, 1, 1)).invert())

  function write() {
    names.forEach((n, i) => {
      const b = bones[i], s = now[i]
      b.position.copy(s.at)
      if (!held.has(n)) b.position.y -= 1
      b.quaternion.copy(s.turn)
      b.scale.set(1, s.stretch, 1)
    })
  }

  const from = (parent: Spot, home: Spot, p: V) => p.clone().sub(home.at).applyQuaternion(home.turn.clone().invert()).applyQuaternion(parent.turn).add(parent.at)

  function place(pose: StoopPose, mirrored: boolean) {
    const P = at(now, "pelvis"), W = at(now, "waist"), C = at(now, "chest"), N = at(now, "neck"), H = at(now, "head")
    P.at.copy(mirrorVector(pose.hip, mirrored))
    P.turn.copy(mirrorTurn(pose.pelvis, mirrored))
    C.turn.copy(mirrorTurn(pose.chest, mirrored))
    H.turn.copy(mirrorTurn(pose.head, mirrored))
    W.turn.slerpQuaternions(P.turn, C.turn, .5)
    N.turn.slerpQuaternions(C.turn, H.turn, .5)
    W.at.copy(from(P, at(rest, "pelvis"), j["spine-4"]))
    C.at.copy(from(W, at(rest, "waist"), j["spine-3"]))
    N.at.copy(from(C, at(rest, "chest"), j.neck))
    H.at.copy(from(N, at(rest, "neck"), j.head))
    for (let i = 0; i < 2; i++) {
      // Lead limbs are the far ones: the left when facing right.
      const X = (i === 0) !== mirrored ? "L" : "R"
      const hand = pose.hands[i], foot = pose.feet[i]
      const goal = mirrorVector(hand.at, mirrored)
      const clavicle = from(C, at(rest, "chest"), j[`clavicle.${X}`])
      const loosely = from(C, at(rest, "chest"), j[`shoulder.${X}`])
      const collar = at(now, `shoulder.${X}`)
      // The collarbone follows a raised or reaching arm part of the way.
      const hang = j[`wrist.${X}`].clone().sub(j[`shoulder.${X}`]).normalize()
      const lift = goal.clone().sub(loosely).applyQuaternion(C.turn.clone().invert()).normalize()
      const give = STILL.clone().slerp(new THREE.Quaternion().setFromUnitVectors(hang, lift), .2)
      collar.at.copy(clavicle)
      collar.turn.copy(C.turn).multiply(give)
      const shoulder = j[`shoulder.${X}`].clone().sub(j[`clavicle.${X}`]).applyQuaternion(collar.turn).add(clavicle)
      const [u, l] = size[`arm.${X}`]
      const arm = bend(shoulder, goal, mirrorVector(hand.pole, mirrored), u, l)
      limb(now, X, "arm", shoulder, arm.joint, arm.end, arm.side, hand.twist, hand.bend, arm.stretch)

      const F = at(now, `foot.${X}`), T = at(now, `toe.${X}`), home = at(rest, `foot.${X}`)
      F.at.copy(mirrorVector(foot.at, mirrored))
      F.turn.copy(mirrorTurn(foot.turn, mirrored))
      const ankle = from(F, home, j[`ankle.${X}`])
      const hip = from(P, at(rest, "pelvis"), j[`hip.${X}`])
      const [t, s] = size[`leg.${X}`]
      const leg = bend(hip, ankle, mirrorVector(foot.pole, mirrored), t, s)
      limb(now, X, "leg", hip, leg.joint, leg.end, leg.side, 0, 0, leg.stretch)
      T.at.copy(from(F, home, at(rest, `toe.${X}`).at))
      T.turn.copy(F.turn).multiply(quat(0, 0, foot.toe))
    }
    write()
  }

  // --- hair, tails, cloth -------------------------------------------------
  interface Link { c: StoopChain; i: number; parent: number; length: number; toward: V; tail: V; old: V }
  const links: Link[] = header.chains.map((c, k) => {
    const i = header.bones.length + k, parent = index[c.parent], a = vec(...c.a), b = vec(...c.b)
    return { c, i, parent, length: a.distanceTo(b), toward: b.clone().sub(a).normalize().applyQuaternion(rest[parent].turn.clone().invert()), tail: b.clone(), old: b.clone() }
  })
  const wide = header.joints["hip.R"][2]
  const solids: [string, string, number][] = [
    ["hip.R", "knee.R", header.pose.thigh ?? .078], ["hip.L", "knee.L", header.pose.thigh ?? .078],
    ["knee.R", "ankle.R", header.pose.shin ?? .055], ["knee.L", "ankle.L", header.pose.shin ?? .055],
  ]
  const world = (n: string): V => {
    const [k, X] = n.split(".")
    if (k === "hip") return from(at(now, "pelvis"), at(rest, "pelvis"), j[n])
    if (k === "knee") return at(now, `knee.${X}`).at
    return from(at(now, `foot.${X}`), at(rest, `foot.${X}`), j[n])
  }

  function swing(steps: number, time: number, thrust = 0) {
    if (!links.length) return
    const settle = steps === 0
    const capsules = solids.map(([a, b, r]) => [world(a), world(b), r] as const)
    const spine = [at(now, "pelvis").at.clone(), at(now, "chest").at.clone()] as const
    const passes = settle ? 14 : Math.min(4, steps)
    for (let pass = 0; pass < passes; pass++) for (const link of links) {
      const { c } = link, s = now[link.i], P = now[link.parent]
      if (c.name.startsWith("flame")) s.stretch = .22 + thrust + .07 * Math.sin(time * 41 + link.i * 2) * (.4 + thrust)
      const head = from(P, rest[link.parent], rest[link.i].at)
      const want = link.toward.clone().applyQuaternion(P.turn)
      if (c.spin) {
        s.at.copy(head)
        s.turn.copy(P.turn).multiply(rest[link.parent].turn.clone().invert())
          .multiply(new THREE.Quaternion().setFromAxisAngle(vec(...c.b).sub(vec(...c.a)).normalize(), time * c.spin)).multiply(rest[link.i].turn)
        continue
      }
      const goal = head.clone().addScaledVector(want, link.length)
      if (settle && !pass) { link.tail.copy(goal); link.old.copy(goal) }
      const speed = link.tail.clone().sub(link.old).multiplyScalar(settle ? .5 : 1 - c.drag)
      link.old.copy(link.tail)
      link.tail.add(speed).add(vec(0, -.0021 * c.heavy, 0)).lerp(goal, c.stiff)
      for (const [a, b, r] of capsules) push(link.tail, a, b, r + c.radius)
      if (c.parent !== "head") push(link.tail, spine[0], spine[1], .1 * wide / .113 + c.radius)
      link.tail.y = Math.max(link.tail.y, c.radius * .6 - root.position.y)
      const line = link.tail.clone().sub(head)
      if (line.lengthSq() < 1e-8) line.copy(want)
      line.normalize()
      link.tail.copy(head).addScaledVector(line, link.length)
      s.at.copy(head)
      s.turn.setFromUnitVectors(want, line).multiply(P.turn).multiply(rest[link.parent].turn.clone().invert()).multiply(rest[link.i].turn)
    }
    write()
  }

  function push(p: V, a: V, b: V, r: number) {
    const ab = b.clone().sub(a), t = clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1)
    const away = p.clone().sub(a).addScaledVector(ab, -t), d = away.length()
    if (d < r && d > 1e-5) p.addScaledVector(away, (r - d) / d)
  }

  const legs = size["leg.R"], hipToPelvis = j.pelvis.y - j["hip.R"].y
  const skeleton: StoopSkeleton = {
    root, loose, bones, inverses, place, swing,
    arm: size["arm.R"][0] + size["arm.R"][1],
    leg: legs[0] + legs[1],
    stand: j["ankle.R"].y + legs[0] + legs[1] + hipToPelvis,
    shoulder: j["shoulder.R"].y - j.pelvis.y,
    joint: n => j[n],
  }
  return skeleton
}

export { clamp, lerp, smoothstep }
