"""0 Sonny Wax, the Selector: a DJ's boxing robe, a gold-record title belt that spins."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from kit import *; from tailor import *; from hair import *; from noise import *; from wardrobe import *
import atlas, face

f = Fighter(0, "Sonny", dict(gender=1, muscle=1., weight=.52, height=.56, ideal=1., race=(.3, .2, .5)), {
    "torso/torso-vshape-incr": .85, "arms/*-upperarm-shoulder-muscle-incr": .8, "arms/*-upperarm-muscle-incr": .3, "arms/*-lowerarm-muscle-incr": .7, "hands/*-hand-scale-incr": .8, "torso/torso-muscle-pectoral-incr": .5,
    "head/head-rectangular": .55, "chin/chin-jaw-drop-incr": .3, "chin/chin-width-incr": .5, "chin/chin-cleft-incr": .7, "chin/chin-prominent-incr": .45, "cheek/*-cheek-bones-incr": .8, "cheek/*-cheek-inner-decr": .4, "nose/nose-hump-incr": .55, "nose/nose-scale-depth-incr": .35, "nose/nose-scale-vert-incr": .25,
    "eyebrows/eyebrows-trans-down": .3, "eyebrows/eyebrows-angle-up": .35, "mouth/mouth-lowerlip-volume-incr": .3, "neck/neck-scale-horiz-incr": .7, "neck/neck-scale-depth-incr": .5,
    "expression/units/caucasian/mouth-corner-puller": .45, "expression/units/caucasian/eyebrows-left-extern-up": .6})
J = f.joint; crimson, wine, gold, ink, cream = 0x9c1226, 0x3a0510, 0xd99a34, 0x121017, 0xeee2c8
print("height", f.h.height); GOLD = ("gold", .05, .05)

# Black satin trousers with a gold side stripe, bloused into the boots.
legs = trousers(f, 1.07, .265, lambda d: .008 + .046 * ss(d, .12, .62) * (1 if d < .93 else .45), extra=1.1, cuff=.05, frames=36); f.layer(legs)
def satin(t):
    p = t.p; t.fill(ink, .5); t.rough += .12 * (fbm(p, 40, 3) - .5); t.shade(.8 + .5 * fbm(p, 9, 3)); weave(t, .0022, .00005); creases(t, .0012, 11, (1, 1, .3), 8)
    for X, s in (("L", 1), ("R", -1)):
        z = p[:, 2:3]; h, k, a = J[f"hip.{X}"], J[f"knee.{X}"], J[f"ankle.{X}"]; c = h + (k - h) * np.clip((h[2] - z) / (h[2] - k[2]), 0, 1) + (a - k) * np.clip((k[2] - z) / (k[2] - a[2]), 0, 1); d = p - c; band = (p[:, 0] * s > 0) * (d[:, 0] * s > 0); off = np.abs(np.arctan2(d[:, 1], d[:, 0] * s) * np.hypot(d[:, 0], d[:, 1])); t.fill(gold, .34, where=band * (1 - ss(off, .013, .015))); t.fill(crimson, .4, where=band * (1 - ss(off, .004, .0055))); t.h += .0006 * band * (1 - ss(off, .013, .016))
f.add("trousers", legs, satin, high=legs.subdivide(), tris=3000, kind=(0, .6, 0, 0), density=.8, uv="limbs")

for sgn, X in ((1, "L"), (-1, "R")):
    up, sole = shoe(f, X, height=.29, bulk=1.1, sole=.03, shaft=.004); fr = up.frame
    def leather(t):
        l, h = t.a["l"], t.a["h"]; t.fill(crimson, .38); t.rough += .14 * (fbm(t.p, 70, 3) - .5); t.h += .0002 * cells(t.p, 420)[0]; t.shade(.75 + .5 * fbm(t.p, 14, 3)); fox = np.clip(ss(h, .02, .016) + ss(l, .82, .86) * ss(h, .05, .045) + ss(l, .16, .13) * ss(h, .1, .095), 0, 1); t.fill(ink, .42, where=fox); t.h += .0011 * fox
        th = (np.abs(t.a["s"]) < .42) * ss(l, .2, .22) * (1 - ss(l, .6, .62)) * (h > .035); t.fill(ink, .55, where=th); t.h -= .001 * th; stripe = ss(h, .1, .104) * (1 - ss(h, .245, .25)) * (np.abs(((h - .1) + (l - .2) * .35) % .03 - .015) < .0045) * (np.abs(t.p[:, 0]) > np.abs(J["ankle.L"][0])); t.fill(gold, .28, .85, where=stripe); t.h += .0007 * stripe; top = ss(h, .243, .246); t.fill(cream, .7, where=top); t.fill(crimson, .7, where=top * (np.abs(h - .255) < .0035))
    def rubber(t): t.fill(cream, .6); t.fill(ink, .6, where=t.a["h"] < -.014); t.fill(gold, .45, where=np.abs(t.a["h"] + .005) < .0022); t.shade(.8 + .3 * fbm(t.p, 60, 3))
    f.add(f"boot.{X}", up, leather, high=up, tris=1000, uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"sole.{X}", sole, rubber, high=sole, tris=380, density=.8); f.layer(up)
    ties = laces(fr, 6, .02, .0026, .55, .24, probe=f.layers[-1])
    if ties: f.add(f"laces.{X}", f.hold(ties, f"foot.{X}"), plain(cream, .7), share=("lace", .02, .02))

# The robe: long, heavy satin with a gold lining.
waist, hem, neck = 1.065, .40, J["neck"][2]
gap = lambda z: np.interp(z, [1.0, 1.10, 1.30, 1.47, 1.52, 1.6], [.024, .034, .092, .112, .088, .062])
robe = coat(f, waist, hem, sleeve=1.12, gap=gap, flare=1.5, ease=lambda v: .014 + .02 * ss(v[:, 2], 1.15, 1.4), solids=[legs], shrink=-.07, frames=40, rings=8); f.layer(robe)
back, ax0, ax1 = art("sonny-back.png"), np.array([0, .01, waist]), np.array([0, .01, 1.5])
def robe_paint(t):
    p = t.p; arm = t.a["arm"]; t.fill(crimson, .5); t.fill(wine, where=.62 * ss(fbm(p, 6, 3), .35, .7)); weave(t, .002, .00004); t.rough += .16 * (fbm(p, 33, 3) - .5); folds(t, ax0, ax1, 0., .12, 17, .0028, 3, where=(arm < .5) * 1.); creases(t, .0022, 7, (1, 1, .3), 5)
    for X in "LR": folds(t, J[f"shoulder.{X}"], J[f"elbow.{X}"], np.linalg.norm(J[f"elbow.{X}"] - J[f"shoulder.{X}"]) * .96, .06, 7, .0028, 9, where=(arm > .4) * 1.)
    low = ss(p[:, 2], hem + .085, hem + .078) * (p[:, 2] < waist - .1); t.fill(ink, .36, where=low); q = np.abs(((np.arctan2(p[:, 0], -p[:, 1]) * .24) * 22) % 1 - .5) + np.abs((p[:, 2] * 22) % 1 - .5); t.h += .0016 * low * ss(np.abs(q - .5), .0, .25); t.fill(gold, .28, .8, where=(np.abs(p[:, 2] - hem - .083) < .0045) * (p[:, 2] < waist - .1))
    print_on(t, back, .5 - p[:, 0] / .36, (1.485 - p[:, 2]) / .36, (t.n[:, 1] > .1) * (arm < .5), .34, .35, .0007)
f.add("robe", robe, robe_paint, high=robe.subdivide(), kind=(0, .8, 0, 0), density=1., uv="limbs", tris=4200, double=True); f.lining = [0x9a6a1c, 0]
line, N, inward = opening(robe, hem); width = np.interp(line[:, 2], [hem, waist, waist + .06, 1.36, 1.47, 1.53], [.03, .032, .036, .058, .06, .05]); lap, lay = facing(line, N, inward, width); f.wear(lap, source=robe); f.layer(lap)
def quilt(t): t.fill(ink, .36); x, y = t.a["along"] / .02, t.a["pv"] * 3; d = np.minimum(np.abs((x + y) % 1 - .5), np.abs((x - y) % 1 - .5)); t.h += .0016 * ss(d, 0, .22); t.rough += .1 * (fbm(t.p, 50) - .5)
f.add("lapel", lap, quilt, high=lap.subdivide(), uv="own", kind=(0, .6, 0, 0)); trim = tube(np.array([lay(np.array([u]), np.array([1.]))[0] for u in np.linspace(0, 1, len(line))]), .004, 5); f.add("piping", f.wear(trim, source=robe), metal(gold), share=GOLD)
def cuff_paint(t): t.fill(ink, .36); t.fill(gold, .28, .85, where=(t.a["pv"] < .09) | (t.a["pv"] > .91)); t.fill(0x050406, where=t.a["inner"])
for X, c in cuffs(f, robe, .066).items(): f.add(f"cuff.{X}", shell(c, .004), cuff_paint, kind=(0, .6, 0, 0), density=.8); f.layer(c)

# Under it: skin with a ribbed vest, wrapped hands.
tone, deep = 0xa3683f, 0x5f3119
def vest(t):
    p = t.p; low = np.interp(np.abs(p[:, 0]), [0, .03, .07, .12], [1.335, 1.345, 1.40, 1.50]); on = ss(low - p[:, 2], -.0006, .0006) * (p[:, 1] < .02); edge = on * ss(low - p[:, 2], .011, .010); t.fill(0x17151d, .82, 0, where=on); t.h += on * (.0012 + .0005 * np.sin(p[:, 0] * 2 * np.pi / .0042)) + .0008 * edge; t.fill(crimson, .7, 0, where=edge * .9); t.shade(.8 + .4 * fbm(p, 30, 3), where=on)
skin = face.skin(f, tone, deep, brow=dict(color=0x0d0907, low=.0205, thick=.0088, angry=.003, arch=.0105, strength=1.), scalp=dict(color=0x0b0806, front=.062, temple=.05), lips=(0x8a4637, .42, .75), extra=lambda t, *_: vest(t))
bare(f, "skin", lambda c, s: (s("head", "neck") > .5) | ((c[:, 2] > 1.12) & (c[:, 1] < .0) & (np.abs(c[:, 0]) < np.interp(c[:, 2], [1.1, 1.3, 1.47, 1.52, 1.6], [.075, .12, .135, .12, .09])) & (s("chest", "waist", "shoulder.L", "shoulder.R", "neck") > .5)), skin, 1.6, 4200)
def wrapped(t): face.skin(f, tone, deep)(t); wraps(t, f, cream, crimson, 4)
bare(f, "hands", lambda c, s: (s(*both_sides("fore", "hand")) > .45) & (s(*both_sides("arm")) < .2), wrapped, 1.1, 2200, uv="smart", kind=(.6, .3, 0, 0))
for X in "LR": face.eyeball(f, X, 0x4a2c16)

# Title belt: a black strap and a gold record that turns on its spindle.
strap = f.band("torso", .062, .165, .014, 3, 44, soft=6); f.wear(strap); f.hold(strap, "pelvis", .6)
def belt(t): t.fill(0x121016, .4); t.h += .0004 * cells(t.p, 260)[0]; t.fill(gold, .26, 1, where=(np.abs(t.a["pv"] - .5) > .43)); t.fill(gold, .26, 1, where=np.hypot((t.a["pu"] * 40) % 1 - .5, (t.a["pv"] - .5) * 3.2) < .17)
f.add("belt", shell(strap, .006), belt, high=shell(strap.subdivide(), .006), tris=600); f.layer(strap)
a, b, _ = f.limb("torso"); hit = f.spot("torso", np.array([.113]), 0., .008)[0]; out = unit(np.array([0, -1, .10])); plate = hit + out * .008; R = .096
disc = lathe([(.0, .006), (.006, .0062), (.0065, .0145), (.011, .0145), (.012, .008), (.034, .008), (.0345, .0068), (R - .008, .0062), (R - .006, .0085), (R, .0085), (R + .002, .004), (R, -.006)], 40, plate, out); f.chain("spin", [plate, plate + out * .02], "pelvis"); f.bones[-1]["spin"] = 1.6
def record(t):
    d = t.p - plate; h = d @ out; q = d - out * h[:, None]; r = np.linalg.norm(q, axis=1); ang = np.arctan2(q[:, 0], q[:, 2]); t.fill(gold, .2, 1); ring = (r > .036) & (r < R - .008); t.h += ring * .0004 * np.sin(r * 2 * np.pi / .0024); t.shade(1 - .4 * ring * (np.abs(np.sin(ang + .6)) < .25)); t.shade(1 - .3 * ((np.abs(r - .05) < .0009) | (np.abs(r - .07) < .0009))); lab = (r < .034) & (r > .012); t.fill(crimson, .4, 0, where=lab); t.fill(cream, .4, 0, where=lab * (np.abs(r - .031) < .0009)); t.fill(cream, .4, 0, where=lab * (np.abs(r - .0225) < .0034) * (np.abs((ang / (2 * np.pi) * 12) % 1 - .5) < .27) * (np.abs(ang) < 2.2))
f.add("record", f.hold(disc, "spin.0"), record, density=1.5, sharp=30)
rays = join(*[box((.015, .014, .036 + .014 * (k % 2)), .3).turn(frame_to(np.cos(q) * np.array([0, 0, 1.]) + np.sin(q) * np.array([1., 0, 0]), out)).shift(*(plate + (R + .014) * (np.cos(q) * unit(np.array([0, .1, 1])) + np.sin(q) * np.array([1., 0, 0])) - out * .004)) for k, q in enumerate(np.linspace(0, 2 * np.pi, 20, endpoint=False))]); f.add("rays", f.hold(rays, "pelvis"), metal(gold), share=GOLD, tris=760)
for s in (1, -1):
    for k, tt in enumerate((.13, .205)):
        p0 = f.spot("torso", np.array([.113]), s * tt, .006)[0]; n0 = unit(p0 - (a + (b - a) * .113)); stud = lathe([(0, .007), (.006, .007), (.0065, .004), (.024 - .003 * k, .004), (.026 - .003 * k, .008), (.035 - .003 * k, .008), (.036 - .003 * k, 0)], 18, p0, n0)
        def studs(t, p0=p0, n0=n0): t.fill(gold, .24, 1); r = np.linalg.norm(t.p - p0 - n0 * ((t.p - p0) @ n0)[:, None], axis=1); t.fill(crimson, .35, 0, where=(r > .0068) * (r < .0235))
        f.add(f"stud{s}{k}", f.hold(stud, "pelvis"), studs, density=.9)

# Headphones round the neck, round glasses, a chain.
for s, X in ((1, "L"), (-1, "R")):
    c = f.nearest(np.array([s * .088, -.12, neck - .058]))[0] + np.array([s * .004, -.03, .014]); ax = unit(np.array([-s * .62, -.62, -.30])); can = lathe([(0, .0), (.018, .0), (.019, .003), (.032, .003), (.035, -.001), (.043, -.006), (.044, -.016), (.039, -.019), (.046, -.021), (.047, -.036), (.038, -.043), (.02, -.043)], 24, c, ax)
    if (can.normals() * unit(can.v - c - ax * -.02)).sum(1).mean() < 0: can.flip()
    def phones(t, c=c, ax=ax): d = t.p - c; h = d @ ax; r = np.linalg.norm(d - ax * h[:, None], axis=1); t.fill(0x1d1a22, .34, .2); t.fill(gold, .22, 1, where=(h > -.018) * (r > .017)); t.fill(crimson, .3, 0, where=(h > -.004) * (r < .0305)); t.fill(gold, .2, 1, where=(h > -.002) * (r < .012)); t.fill(0x0d0b10, .7, 0, where=h < -.0195); t.h += .0006 * (h < -.0195) * np.sin(np.arctan2(d[:, 0], d[:, 2]) * 40)
    f.add(f"can.{X}", f.hold(can, "chest"), phones, density=1.0)
side = [np.array([.1, -.098, neck - .03]), np.array([.124, -.03, neck - .012]), np.array([.11, .06, neck + .014]), np.array([.052, .108, neck + .026])]; arc = curve(side + [np.array([0, .12, neck + .028])] + [p * (-1, 1, 1) for p in side[::-1]], 24); hb = tube(arc, .0135, 8, .45, up=np.tile(unit((0, .2, 1)), (24, 1)))
def hoop(t): t.fill(0x17141b, .45); t.fill(gold, .25, 1, where=(t.a["t"] < .09) | (t.a["t"] > .91)); t.fill(crimson, .4, where=np.abs(t.a["t"] - .5) < .16)
f.add("headband", f.hold(hb, "chest"), hoop, uv="own"); E = J["eye.L"]; H = face.Head(f)
for s, X in ((1, "L"), (-1, "R")):
    c = np.array([s * (E[0] + .0035), E[1] - .0335, E[2] - .005]); n = unit(np.array([s * .16, -1, -.05])); Fm = frame_to(n, (0, 0, 1)); right = Fm[:, 1] * np.sign(Fm[0, 1]) * s; upw = Fm[:, 0]; th = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    # teardrops: straight along the brow, dropping towards the cheek
    ex = np.sign(np.cos(th)) * np.abs(np.cos(th)) ** .82 * (.0275 + .001 * np.sin(th)); ey = np.where(np.sin(th) > 0, .0165 * np.sin(th) ** .75 if False else .0165 * np.abs(np.sin(th)) ** .7, -.0245 * np.abs(np.sin(th)) ** .95); ex = ex + np.where(np.sin(th) < 0, .0045 * np.abs(np.sin(th)), 0)
    ring = c + right * ex[:, None] + upw * ey[:, None]; f.add(f"rim.{X}", f.hold(tube(ring, .0021, 6, closed=True, up=np.tile(n, (28, 1))), "head"), metal(gold), share=GOLD)
    ear = np.array([s * E[0] * 2.5, E[1] + .098, E[2] - .004]); arm_ = tube(curve([c + right * .0275 + upw * .010, c + right * .038 + np.array([0, .014, .008]), ear + (0, -.02, .008), ear + (s * -.002, .012, -.018)], 9), .0018, 5); f.add(f"temple.{X}", f.hold(arm_, "head"), metal(gold), share=GOLD)
    m = len(ring); lensg = Geo(np.concatenate([ring, c + (ring - c) * .55 + n * .003, (c + n * .004)[None]]), [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)] + [(m + i, m + (i + 1) % m, 2 * m) for i in range(m)]); lensg.flip() if (lensg.normals() @ n).mean() < 0 else None
    def lens(t): z = ss(t.p[:, 2], E[2] + .010, E[2] - .026); t.fill(0x1b0710, .05); t.fill(0xd8452a, .05, where=z * .8); t.fill(0xf0a030, .05, where=ss(t.p[:, 2], E[2] - .010, E[2] - .032) * .8)
    f.add(f"lens.{X}", f.hold(lensg, "head"), lens, density=.6, kind=(0, 0, 0, 1))
f.add("bridge", f.hold(join(*[tube(curve([(-.0115, E[1] - .0335, E[2] + z), (0, E[1] - .038, E[2] + z + .003), (.0115, E[1] - .0335, E[2] + z)], 7), .0019, 6) for z in (.0095, .001)]), "head"), metal(gold), share=GOLD)
f.add("chain", f.wear(chain_on(f, [(-.075, -.07, 1.52), (-.07, -.13, 1.46), (-.035, -.16, 1.385), (0, -.17, 1.355), (.035, -.16, 1.385), (.07, -.13, 1.46), (.075, -.07, 1.52)], (.015, .0115), .0024, 20)), metal(gold), share=GOLD, tris=1000)

# Hair: a pompadour that climbs and rolls back, one silver streak through it.
c0 = H.mid + (0, .012, .0)
line = lambda a: np.interp(a, [0, 25, 45, 60, 80, 110, 180], [.057, .056, .049, .044, .046, .036, .015])
region = lambda q: (lambda c: share(f.flesh, "head")[list(q)].mean() > .9 and H.high(c[None])[0] > line(H.turn(c[None])[0]))(f.flesh.v[list(q)].mean(0))
P, Nn = scatter(f, region, 176, 4); rng = np.random.default_rng(2); k = len(P); fr = np.clip(-(P[:, 1] - H.mid[1]) / .09, -1, 1); top = ss(H.high(P), .05, .1); r = rng.random(k)
def toward(q, s): sx = q[0] - H.mid[0]; h = ss(q[2] - H.eye[2], .045, .1); return np.array([2.0 * sx * (1 - h) - 2.2 * sx * h * s, 1., .25 * (1 - s) * h - .25 * (1 - h)])
length = .06 + .07 * top * np.clip(fr + .35, 0, 1) + .025 * r; height = .008 + top * (.020 + .066 * np.clip(fr + .1, 0, 1) ** 1.2) + .008 * r * top
paths = comb(f, P, Nn, toward, length, height, rise=.34, wave=.004, seed=5, n=8); wide = .0088 + .0045 * r + .0035 * top; silver = (np.abs(P[:, 0] - .030) < .0125) & (fr > -.55)
for nm, m, paint in (("hair", ~silver, painter(0x060404, 0x2b1d17, shine=.34)), ("streak", silver, painter(0x8d9099, 0xf2f3f6, shine=.3))): f.add(nm, f.hold(strands([p for p, z in zip(paths, m) if z], wide[m], .5, seed=3, center=c0, start=.45), "head"), paint, share=(nm, .3, .36) if nm == "hair" else (nm, .12, .2), kind=(0, 0, 1, 0), sharp=70, double=True)
# A waxed moustache, curled at the tips.
lip = f.nearest(np.array([0, H.nose[1] - .02, H.nose[2] - .0135]), [0])[0]; whisk = []
for s in (1, -1):
    for i in range(7): z = (i - 3) * .0016; whisk.append(curve([lip + (s * .001, -.002, .002 + z * .6), lip + (s * .014, -.0045, .0005 + z), lip + (s * .030, .0015, -.0085 + z * .8), lip + (s * .044, .010, -.0075 + z * .4), lip + (s * .052, .0135, .004 + z * .15), lip + (s * .0485, .012, .0125), lip + (s * .043, .009, .0105)], 12))
f.add("moustache", f.hold(strands(whisk, [.0036, .0044, .005, .0054, .005, .0044, .0036] * 2, .8, 4, .8, 1.2, .5, ups=[np.array([0, -1., .1])] * 14, lean=.2), "head"), painter(0x060404, 0x2b1d17, shine=.3), share=("hair", .3, .36), kind=(0, 0, 1, 0), sharp=70, double=True)

f.pose = dict(thigh=.125, shin=.10)
part = next(p for p in f.parts if p.name == "robe"); swing(f, "robe", part.geo, waist - .03, hem, [24, 62, 100, 138, 180, -138, -100, -62, -24], 3, stiff=.14, drag=.05)
for n in ("lapel", "piping"): f.wear(next(p for p in f.parts if p.name == n).geo, k=4, source=part.geo)
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
