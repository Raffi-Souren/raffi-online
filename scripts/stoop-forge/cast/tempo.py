"""1 Tempo Lin, Drumline: braids weighted with metronomes, trousers that play a beat."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from kit import *; from tailor import *; from hair import *; from noise import *; from wardrobe import *
import atlas, face

f = Fighter(1, "Tempo", dict(gender=0, muscle=.82, weight=.42, height=.58, ideal=.95, race=(0, 1, 0)), {
    "head/head-oval": .4, "chin/chin-width-decr": .35, "chin/chin-triangle": .3, "cheek/*-cheek-bones-incr": .55, "eyes/*-eye-scale-incr": .55, "eyes/*-eye-corner2-up": .5, "nose/nose-width2-decr": .4, "nose/nose-point-width-decr": .3,
    "mouth/mouth-lowerlip-volume-incr": .4, "mouth/mouth-upperlip-volume-incr": .3, "torso/measure-bust-circ-decr": .35, "arms/*-upperarm-shoulder-muscle-incr": .45, "arms/*-lowerarm-muscle-incr": .3, "hands/*-hand-scale-incr": .55, "legs/measure-upperleg-height-incr": .35, "legs/measure-lowerleg-height-incr": .3,
    "expression/units/caucasian/eyebrows-left-down": .25, "expression/units/caucasian/eyebrows-right-down": .25, "expression/units/caucasian/mouth-corner-puller": .15, "neck/neck-scale-horiz-incr": .2})
J = f.joint; mint, deep, ink, red, chrome, wood = 0x35c99b, 0x0b4a3b, 0x0d0e13, 0xe8371f, 0xcfd8e2, 0xc98f55
H = face.Head(f); E = H.eye; CHROME = ("chrome", .05, .05); print("height", f.h.height); neck = J["neck"][2]; W = 1.03 * J["pelvis"][2] / .96
wa = J["spine-4"][2] + .035

# Wide trousers printed with a step sequencer; the lit pads glow.
legs = trousers(f, wa, .13, lambda d: .014 + .066 * ss(d, .05, 1), extra=1.04, frames=36, bend=.9); f.layer(legs)
def around(p, X):
    h, k, a = J[f"hip.{X}"], J[f"knee.{X}"], J[f"ankle.{X}"]; z = p[:, 2:3]; c = np.where(z > k[2], h + (k - h) * (h[2] - z) / (h[2] - k[2]), k + (a - k) * (k[2] - z) / (k[2] - a[2])); d = p - c; return np.arctan2(d[:, 0] * (1 if X == "L" else -1), -d[:, 1]) / (2 * np.pi)
def beat(t):
    p = t.p; t.fill(ink, .62); t.shade(.8 + .5 * fbm(p, 9, 3)); weave(t, .0022, .00006); creases(t, .0011, 9, (1, 1, .25), 8); side = p[:, 0] > 0
    th = np.where(side, around(p, "L"), around(p, "R")) % 1; col = th * 16; row = (p[:, 2] - .17) / .052; i, j = np.floor(col).astype(int), np.floor(row).astype(int); on = (j >= 0) & (j < 6) & (p[:, 2] < .5); x, y = np.abs(col % 1 - .5), np.abs(row % 1 - .5); pad = (1 - ss(np.maximum(x, y), .30, .34)) * on; rng = np.random.default_rng(4).random((2, 16, 8)); lit = rng[side.astype(int), i % 16, np.clip(j, 0, 7)] < np.where(i % 4 == 0, .72, .2)
    t.fill(0x1d2a2b, .35, 0, where=pad); t.h += .0009 * pad
    for k, (c, g) in enumerate(((mint, 0x35ffc0), (red, 0xff3a1c), (0xf2c53a, 0xffc23a), (mint, 0x35ffc0), (red, 0xff3a1c), (mint, 0x35ffc0))): m = pad * lit * (j == k); t.fill(c, .3, 0, where=m); t.light(g, .85, m)
    hem = ss(.152 - p[:, 2], 0, .002); t.fill(red, .5, where=hem); seam_ = np.exp(-((th - .25) * 60) ** 2) * (p[:, 2] > .5); t.fill(mint, .4, where=ss(seam_, .4, .6))
f.add("trousers", legs, beat, high=legs.subdivide(), tris=3400, kind=(0, .7, 0, 0), density=.95, uv="limbs", double=True); f.lining = [0x08090c, 0]

for X in "LR":
    up, sole = shoe(f, X, height=.2, bulk=1.0, sole=.026, shaft=.0); i = 1 if X == "L" else -1
    def boot(t): l, h, s = t.a["l"], t.a["h"], t.a["s"]; t.fill(ink, .4); t.h += .00025 * cells(t.p, 380)[0]; cut = np.exp(-((s + .33 * i) / .05) ** 2) * ss(l, .70, .76); t.h -= .004 * cut; t.shade(1 - .6 * cut); band = (np.abs(h - .1) < .008) + (np.abs(h - .125) < .003); t.fill(mint, .35, where=band); toe = ss(l, .74, .75) * (1 - cut); t.fill(red, .36, where=toe * ss(.03 - h, 0, .004))
    f.add(f"shoe.{X}", up, boot, high=up, tris=800, uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"sole.{X}", sole, plain(red, .5), high=sole, tris=300, density=.7)

# A cropped jacket with pointed shoulders.
hem = wa + .115; torso = lambda p, s: np.minimum(armhole(f, p, .03), np.minimum(neck + .012 - p[:, 2], .3 - s(*both_sides("fore", "hand"))))
jacket_in = lambda p, s: np.minimum(torso(p, s), p[:, 2] - hem - .03 * np.cos(np.clip(p[:, 0] / .12, -1, 1) * np.pi) * (p[:, 1] < 0))
jacket = fit(f, jacket_in, .011, 8, 1, flat=5); f.layer(jacket)
def closing(p): return p[:, 0] - np.interp(p[:, 2], [hem, 1.3, neck - .04, neck + .03], [-.075, -.075, -.03, .0])
def satin(t):
    p = t.p; t.fill(mint, .3); t.fill(deep, where=.55 * ss(fbm(p, 7, 3), .4, .75)); weave(t, .0018, .00005); t.rough += .12 * (fbm(p, 30, 3) - .5); creases(t, .0018, 9, (1, 1, .5), 5)
    wx, wz = p[:, 0] / .036, p[:, 2] / .018; o = np.floor(wz) % 2 * .5; r = np.hypot((wx + o) % 1 - .5, (wz % 1) * .5); scale_ = np.abs((r * 7) % 1 - .5) < .2; t.fill(deep, .5, where=.5 * scale_ * (r < .5)); t.h += .0003 * scale_ * (r < .5); fr = p[:, 1] < J["neck"][1]; d = closing(p); t.h += .0016 * ss(d, -.001, .001) * fr; t.fill(ink, .4, where=(np.abs(d - .006) < .006) * fr); t.fill(0xf2c53a, .3, .8, where=(np.abs(d - .0145) < .0012) * fr)
    b = ~fr; u, v = p[:, 0] / .13, (p[:, 2] - 1.36) / .13; r, an = np.hypot(u, v), np.arctan2(u, v); m = b * (np.abs(r - .8) < .05); t.fill(ink, .4, where=m); tick = b * (np.abs((an / (2 * np.pi) * 16) % 1 - .5) < .16) * (r > .55) * (r < .72); t.fill(red, .4, where=tick); arm = b * (np.abs(u - v * .45) < .05) * (v > -.5) * (v < .7); t.fill(ink, .4, where=arm); bob = b * (np.hypot(u - .16, v - .36) < .12); t.fill(red, .35, where=bob); t.h += .0008 * (m + tick + arm + bob).clip(0, 1)
f.add("jacket", jacket, satin, high=jacket, tris=2400, kind=(0, .8, 0, 0), density=1.2, double=True); wings = [pagoda(f, jacket, X, .058, .06) for X in "LR"]
for X, g in zip("LR", wings): f.add(f"wing.{X}", shell(g, .004), lambda t: (t.fill(mint, .3), t.fill(ink, .4, where=t.a["pv"] > .74), t.fill(0xf2c53a, .3, .8, where=np.abs(t.a["pv"] - .72) < .03), t.shade(1 - .6 * t.a["inner"])), kind=(0, .8, 0, 0)); f.layer(g)
f.add("piping", join(trim(f, jacket, .0042, pick=lambda c, p: c[2] < hem + .06), *[trim(f, g, .0036) for g in wings]), plain(ink, .35), share=("ink", .03, .03))
collar = f.band("neck", -.10, .42, [.011, .010, .011, .013], 3, 26, soft=3, layers=[0]); f.wear(collar); f.add("collar", shell(collar, .0035), lambda t: (t.fill(mint, .32), t.fill(ink, .4, where=(t.a["pv"] > .8) | (t.a["pv"] < .12)), t.fill(0xf2c53a, .3, .8, where=np.abs(t.a["pv"] - .76) < .035)), kind=(0, .8, 0, 0)); frogs = []
for z in np.linspace(hem + .035, neck - .07, 4):
    x = -np.interp(z, [hem, 1.3, neck - .04], [.075, .075, .03]); q = np.array([x - .03, -.2, z]), np.array([x, -.2, z + .004]), np.array([x + .036, -.2, z])
    for c, s in ((q[0], -1), (q[2], 1)): loop = [c + (s * .012 * np.cos(a) - s * .012, 0, .008 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 9)[:-1]]; frogs.append(tube(curve([f.nearest(p)[0] + f.nearest(p)[1] * .003 for p in loop], 12, closed=True), .0026, 5, closed=True))
    frogs.append(tube(curve([f.nearest(p)[0] + f.nearest(p)[1] * .004 for p in q], 6), .0030, 5)); p, n = f.nearest(q[1])[:2]; frogs.append(lathe([(0, .012), (.006, .010), (.0085, .005), (.006, 0)], 8, p, n))
f.add("frogs", f.wear(join(*frogs), source=jacket), plain(0xf2c53a, .35, .1, .8), share=("frog", .03, .03))

# Sash, knotted at the hip with two tails.
sash = f.band("torso", (wa - .045 - J["pelvis"][2]) / (neck - J["pelvis"][2]), (wa + .05 - J["pelvis"][2]) / (neck - J["pelvis"][2]), .010, 4, 40, soft=5); f.wear(sash); f.layer(sash)
def obi(t): t.fill(red, .5); t.h += .0014 * ridge(t.a["pv"] * 3.5 + .3 * np.sin(t.a["pu"] * 14), 1.2); t.shade(.65 + .5 * ridge(t.a["pv"] * 3.5 + .3 * np.sin(t.a["pu"] * 14), 1.2)); weave(t)
f.add("sash", shell(sash, .005), obi, kind=(0, .7, 0, 0)); k = f.nearest(np.array([-.12, -.2, wa]))[0]; o = unit(k - (0, J["pelvis"][1], wa)); knot = join(*[tube(curve([k + o * .012 + (dx * .03, 0, .03 * s), k + o * .03 + (0, 0, 0), k + o * .012 + (-dx * .03, 0, -.03 * s)], 8), [.012, .016, .019, .02, .02, .019, .016, .012], 7, .7) for dx, s in ((1, 1), (1, -1))]); f.add("knot", f.hold(knot, "pelvis"), plain(red, .5, .5), share=("red", .06, .06), kind=(0, .7, 0, 0))
for i, (dx, L) in enumerate(((-.018, .46), (.02, .36))): g = tails(f, f"sash{i}", k + o * .02 + (dx, 0, -.01), o, .062, L, spread=dx * 2, taper=-.25); f.add(f"tail{i}", g, lambda t: (t.fill(red, .5), t.fill(0xf2c53a, .35, .6, where=(t.a["pu"] > .9) * (t.a["pu"] < .94)), t.shade(.75 + .4 * ridge(t.a["pv"] * 2)), weave(t)), kind=(0, .7, 0, 0), double="both")

# Skin: bare arms and waist, sharp red liner, black fingerless gloves.
tone = 0xe2ad86; line = ([0, 25, 45, 60, 72, 82, 95, 125, 180], [.052, .051, .043, .030, .012, -.002, .012, -.045, -.06])
def glove(t, *_):
    p = t.p
    for X in "LR": s = reach(f, f"fore.{X}", p); near = (p[:, 0] > 0) == (X == "L"); on = near * ss(s, .80, .805) * (1 - ss(reach(f, f"hand.{X}", p), .98, 1.0)); t.fill(ink, .5, where=on); t.h += .0008 * on; e = near * (np.abs(s - .815) < .012); t.fill(mint, .4, where=e)
sk = face.skin(f, tone, 0xa5673f, blush=0xc94f45, lips=(0xb8322a, .3, .85), brow=dict(color=0x0c0a0c, thick=.0056, angry=.006, arch=.0075, low=.0185, strength=1.), liner=(0xc4201a, .0024, True), scalp=dict(color=0x0b090c, front=.05, temple=.038, back=-.055), shadow=(0xb8342a, .55), extra=glove)
skin_left(f, "skin", [jacket_in], sk, 1.5, 5600, keep=lambda p, s: np.maximum(p[:, 2] - wa + .02, s(*both_sides("arm", "elbow", "fore", "hand")) - .5) * 1.)
for X in "LR": face.eyeball(f, X, 0x33190d)
rings = [f.band(f"fore.{X}", a - .012, a + .012, .006, 2, 20, soft=3, flare=lambda v: .004 * np.sin(np.pi * v)) for X in "LR" for a in (.42, .55, .68)]
for X in "LR":
    g = join(*[f.wear(f.band(f"fore.{X}", a - .016, a + .016, .004, 3, 18, soft=3, flare=lambda v: .005 * np.sin(np.pi * v) ** .5)) for a in (.36, .50, .64)]); f.add(f"led.{X}", shell(g, .004), lambda t: (t.fill(0x10181a, .25, .6), t.fill(0x8cffe0, .2, 0, where=np.abs(t.a["pv"] - .5) < .22), t.light(0x35ffc0, 1., np.abs(t.a["pv"] - .5) < .22)), kind=(0, 0, 0, 0), density=.8)

# Hair: pulled into a knot with two drumsticks through it; two braids weighted with metronomes.
knot = np.array([0, H.mid[1] + .062, E[2] + .118]); f.add("pulled", f.hold(pulled(f, line, knot, 150, .0088, .0045), "head"), painter(0x050507, 0x2e2934, shine=.28), share=("hair", .3, .36), kind=(0, 0, 1, 0), sharp=70, double=True); bun = []
fringe = [curve([(lambda q: q + (0, -.002, .004))(f.nearest(np.array([x, -.14, E[2] + .066]), [0])[0]), (lambda q: q + (0, -.010, .002))(f.nearest(np.array([x * 1.02, -.14, E[2] + .050]), [0])[0]), (lambda q: q + (0, -.009, -.001))(f.nearest(np.array([x * 1.03, -.14, E[2] + .036]), [0])[0])], 5) for x in np.linspace(-.046, .046, 17)]
for s in (1, -1):
    for dx, L in ((0, .15), (.007, .11), (-.004, .19)): r0 = f.nearest(np.array([s * (.058 + dx), -.10, E[2] + .045]), [0])[0]; fringe.append(curve([r0, r0 + (s * .010, -.006, -.03), r0 + (s * .012, -.004, -.03 - L * .4), r0 + (s * .004, -.006, -.03 - L * .8), r0 + (s * .0, -.012, -.03 - L)], 9))
fringe = [curve(p, 8) for p in fringe]
f.add("fringe", f.hold(strands(fringe, [.0048] * 17 + [.0052] * 6, .5, 5, .9, 1.0, .75, center=H.mid, lean=.12), "head"), painter(0x050507, 0x2e2934, shine=.28), share=("hair", .3, .36), kind=(0, 0, 1, 0), sharp=70, double=True)
for i in range(16): a = i / 16 * 2 * np.pi; tilt = .55; bun.append(np.array([knot + np.array([np.cos(a + v * 2.6) * .042 * np.sin(np.pi * (.12 + .76 * v)), np.sin(a + v * 2.6) * .042 * np.sin(np.pi * (.12 + .76 * v)), .040 * np.cos(np.pi * (.12 + .76 * v)) + .012]) for v in np.linspace(0, 1, 9)]))
f.add("bun", f.hold(strands(bun, .0125, .5, 2, .8, 1.5, .8, center=knot + (0, 0, .012), lean=.1), "head"), painter(0x050507, 0x2e2934, shine=.3), share=("hair", .3, .36), kind=(0, 0, 1, 0), sharp=70, double=True)
f.add("tie", f.hold(tube([knot + np.array([np.cos(a) * .03, np.sin(a) * .03, -.018]) for a in np.linspace(0, 2 * np.pi, 15)[:-1]], .007, 6, closed=True), "head"), plain(red, .4), share=("red", .06, .06))
for s in (1, -1): p0, p1 = knot + (s * .16, .02, .105), knot + (-s * .15, -.0, -.03); L = np.linspace(0, 1, 9); stick = tube(p0 + (p1 - p0) * L[:, None], [.0045, .0085, .0085, .006, .0078, .0085, .0088, .0088, .0085], 8); f.add(f"stick{s}", f.hold(stick, "head"), lambda t: (t.fill(wood, .42), t.shade(.8 + .35 * fbm(t.p, (40, 40, 240), 3)), t.fill(red, .35, where=(t.a["t"] > .74) * (t.a["t"] < .97)), t.fill(mint, .35, where=(t.a["t"] > .70) * (t.a["t"] < .74))), density=.9)
for s, X in ((1, "L"), (-1, "R")):
    r0 = np.array([s * .052, H.mid[1] + .075, E[2] - .045]); path = curve([r0, r0 + (s * .035, .05, -.05), r0 + (s * .06, .085, -.17), (s * .125, .16, 1.22), (s * .14, .165, .98)], 40); f.chain(f"braid{X}", curve(path, 6), "head", .05, .035, .02, heavy=1.6); g = braid(path, .021, 40, 5, 3, taper=.25); f.hang(g, f"braid{X}", np.linalg.norm(np.diff(np.r_[path[:1], path], axis=0), axis=1).cumsum()[np.clip(cKDTree(path).query(g.v)[1], 0, 39)] / np.linalg.norm(np.diff(path, axis=0), axis=1).sum()); f.add(f"braid.{X}", g, painter(0x050507, 0x322c38, shine=.3, lines=30), share=("hair", .3, .36), kind=(0, 0, 1, 0))
    e, d = path[-1], unit(path[-1] - path[-4]); ref = np.array([1., 0, 0]); w = join(lathe([(0, -.02), (.013, -.018), (.013, .0), (.0165, .003), (.0165, .009), (.012, .012), (.031, .098), (.031, .106), (0, .108)], 4, e, d, ref), lathe([(.0145, -.004), (.018, -.002), (.018, .002), (.0145, .004)], 12, e - d * .03, d)); f.hang(w, f"braid{X}", 1.); f.add(f"weight.{X}", w, metal(chrome, .14, .2), share=CHROME, sharp=30)
    q = e + d * .06; nrm = np.array([0, 1., .12]); f.add(f"arm.{X}", f.hang(join(box((.004, .003, .07), .3, q - nrm * -.026), box((.014, .006, .012), .3, q + nrm * .027 + (0, 0, .012))), f"braid{X}", 1.), plain(red, .35), share=("red", .06, .06))
    ear = f.nearest(np.array([s * .1, H.mid[1] + .004, E[2] - .032]))[0]; f.add(f"ear.{X}", f.hold(join(tube([ear + (s * .004, 0, -.012) + .012 * np.array([0, np.cos(a), np.sin(a)]) for a in np.linspace(0, 6.283, 13)[:-1]], .0022, 5, closed=True), lathe([(0, 0), (.004, 0), (.0075, .03), (0, .031)], 4, ear + (s * .004, 0, -.026), (0, 0, -1))), "head"), metal(chrome, .14, .2), share=CHROME)
f.pose = dict(thigh=.09, shin=.09); f.tall = 2.01
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
