"""9 Knox, the Vault: a rhino with a bank door for a chest and gold mending every crack."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from beast import *; import atlas, face

f = Fighter(9, "Knox", dict(gender=1, muscle=1., weight=.86, height=.80, ideal=.45, race=(.6, .2, .2)), {
    "arms/*-upperarm-shoulder-muscle-incr": 1., "arms/*-upperarm-muscle-incr": 1., "arms/*-lowerarm-muscle-incr": 1., "legs/*-upperleg-muscle-incr": 1., "legs/*-lowerleg-muscle-incr": 1., "torso/torso-scale-horiz-incr": 1., "torso/torso-scale-depth-incr": .6, "torso/torso-muscle-pectoral-incr": .8, "torso/torso-muscle-dorsi-incr": 1., "hands/*-hand-scale-incr": 1., "neck/neck-scale-horiz-incr": 1., "arms/measure-upperarm-circ-incr": .9, "legs/measure-thigh-circ-incr": .8, "legs/measure-calf-circ-incr": .6})
J = f.joint; stone, deep, belly, gold, steel, gun, ox, char = 0x7f8187, 0x3a3b42, 0xa4a09b, 0xf0b132, 0xb4bcc8, 0x2b3038, 0x6a1420, 0x15161b; H = face.Head(f); neck = J["neck"][2]; pel = J["pelvis"][2]; knee = J["knee.L"][2]; GOLD = ("gold", .05, .05); STEEL = ("steel", .05, .05); GUN = ("gun", .05, .05); print("height", f.h.height)

def cracks(t, p, k=7., width=.030, amount=1.):
    """Kintsugi: mended cracks that hold a little light."""
    q = p + .035 * np.stack([fbm(p, 9, 3, 1) - .5, fbm(p, 9, 3, 2) - .5, fbm(p, 9, 3, 3) - .5], 1); c = cells(q, k); e = c[1] - c[0]; m = ss(width - e, 0, width * .5) * ss(fbm(p, 4, 2, 8), .40, .52) * amount; t.fill(gold, .22, 1, where=m); t.light(0xffa21a, .55, m); t.h += .0006 * m; g = ss(width * 1.8 - e, 0, width) * (1 - m) * amount * ss(fbm(p, 4, 2, 8), .40, .52); t.shade(1 - .45 * g); return m
def stony(t, p=None, low=None):
    p = t.p if p is None else p; n = fbm(p, 24, 4, 4); t.rgb[:] = mix(hexed(deep), hexed(stone), ss(n * .6 + fbm(p, 6, 3) * .4, .22, .66)[:, None]); t.rough[:] = .74; c = cells(p * (1, 1, 1.6), 55); e = c[1] - c[0]; t.h -= .0011 * ss(.14 - e, 0, .12); t.shade(.70 + .30 * ss(e, 0, .16)); t.shade(.85 + .3 * n)
def skin_(t): p = t.p; stony(t); m = (p[:, 1] < J["neck"][1]) * (np.abs(p[:, 0]) < .20) * (p[:, 2] < neck); t.fill(belly, where=.35 * m); cracks(t, p)
bare(f, "body", lambda c, s: (s("head") < .5) & (s(*both_sides("foot", "toe")) < .5) & (c[:, 2] < neck + .06) & (c[:, 2] > pel - .12), skin_, 1.2, 4600, kind=(.25, 0, 0, 0))

# The head: a battering ram with a gold horn.
sc = 1.06; c = np.array([0, H.mid[1] - .006, H.eye[2] + .012]); m = Clay(); two = m.twin
m.ball((0, .030, .020), (.100, .110, .096), .02).stick((0, -.030, -.012), (0, -.170, -.062), .084, .062, .03).ball((0, -.200, -.072), (.066, .052, .056), .025, tag="snout").ball((0, -.232, -.092), (.040, .026, .030), .02, tag="snout"); m.stick((0, -.040, -.092), (0, -.185, -.118), .056, .036, .02, tag="jaw"); m.stick((0, .045, -.030), (0, .062, -.21), .118, .142, .05)
two(lambda s: (m.ball((s * .066, -.020, -.055), (.046, .062, .060), .03), m.stick((s * .040, -.110, .018), (s * .090, -.050, .031), .018, .017, .014, tag="brow"), m.ball((s * .078, -.078, .000), (.017, .0185, .0125), .006, euler(z=-s * 30), op=CUT, tag="socket"), m.stick((s * .066, -.100, -.020), (s * .092, -.056, -.022), .0095, .0090, .008, tag="brow"), m.ball((s * .040, -.226, -.062), (.013, .015, .009), .005, euler(y=s * 24, z=s * 20), op=CUT, tag="nare")))
two(lambda s: (m.ball((s * .074, .062, .128), (.032, .016, .050), .014, euler(y=s * 22, z=-s * 20), tag="ear"), m.ball((s * .078, .044, .136), (.021, .017, .040), .006, euler(y=s * 22, z=-s * 20), op=CUT, tag="inner"))); m.path([(-.060, -.120, -.098), (-.050, -.190, -.100), (0, -.232, -.108), (.050, -.190, -.100), (.060, -.120, -.098)], .0042, .004, op=CUT, tag="gape")
for k in range(4): two(lambda s, k=k: m.stick((0, .010 + .034 * k, -.118 - .010 * k), (s * .100, .040 + .020 * k, -.100 - .012 * k), .0045, .0035, .008, op=CUT, tag="fold"))
m.ball((0, -.205, -.022), (.044, .044, .016), .016, tag="base"); m.ball((0, -.118, .034), (.030, .030, .014), .014, tag="base"); hg = m.mesh((-.17, -.28, -.24), (.17, .21, .20), .0048); lp = hg.v.copy(); hg.tag(lx=lp[:, 0], ly=lp[:, 1], lz=lp[:, 2]); hg.scale(sc).shift(*c); f.hold(hg, "head", ss(lp[:, 2], -.19, -.10)); nm = {n: i for i, n in enumerate(m.names)}; put = lambda q: np.asarray(q, float) * sc + c
def rhino(t):
    x, y, z = t.a["lx"], t.a["ly"], t.a["lz"]; on = lambda n: np.abs(t.a["clay"] - nm[n]) < .5; stony(t); wr = np.abs(((y * 26 + 3 * fbm(t.p, 14, 2)) % 1) - .5); f_ = ss(-y, .09, .13) * (z > -.085); t.h -= .0016 * f_ * ss(.12 - wr, 0, .1); t.shade(1 - .38 * f_ * ss(.12 - wr, 0, .1)); t.fill(belly, where=.4 * on("jaw")); t.fill(0x120d0c, .3, where=on("socket")); t.fill(0x120d0c, .5, where=np.maximum(on("nare"), on("gape")) * .9); t.fill(0x4b3a3c, .7, where=on("inner") * .9); t.shade(1 - .4 * on("fold")); cracks(t, t.p, 9., .034, 1. * (1 - on("socket")) * (1 - on("nare")))
f.add("head", hg, rhino, high=hg, tris=4000, density=1.45, kind=(.25, 0, 0, 0)); keep = {X: J[f"eye.{X}"].copy() for X in "LR"}
for X, s in (("L", 1), ("R", -1)): J[f"eye.{X}"] = put((s * .0735, -.0725, .0005)); face.eyeball(f, X, 0xff9a14, r=.0185 * sc, white=0x24160c, size=1.45, look=(s * 34, 0))
J.update({f"eye.{X}": v for X, v in keep.items()})
def horn(t): s = t.a["t"]; t.fill(gold, .16, 1); r = np.abs((s * 17 + .5 * np.sin(t.a["around"] * 2 * np.pi)) % 1 - .5); t.h += .0016 * (r < .2) * (1 - ss(s, .55, .8)); t.shade(.72 + .30 * ss(r, .05, .3)); t.shade(.85 + .25 * fbm(t.p, 40, 3)); t.fill(0xfff0c0, .10, 1, where=.6 * ss(s, .7, 1.))
h1 = curve([put((0, -.198, -.040)), put((0, -.232, .040)), put((0, -.262, .120)), put((0, -.262, .205)), put((0, -.238, .270))], 16); f.add("horn", f.hold(tube(h1, .046 * (1 - np.linspace(0, 1, 16) ** 1.15 * .97), 12), "head"), horn, density=1.1, uv="own"); h2 = curve([put((0, -.112, .026)), put((0, -.124, .080)), put((0, -.118, .128))], 9); f.add("horn2", f.hold(tube(h2, .027 * (1 - np.linspace(0, 1, 9) ** 1.1 * .95), 9), "head"), horn, density=.9, uv="own")
for i, u in enumerate((.10, .20)): k = int(u * 15); f.add(f"hornring{i}", f.hold(lathe([(.046 - .10 * u * .4, -.007), (.051 - .10 * u * .4, -.005), (.051 - .10 * u * .4, .005), (.046 - .10 * u * .4, .007)], 18, h1[k + 1], unit(h1[k + 2] - h1[k])), "head"), metal(steel, .2), share=STEEL, sharp=35)
er = put((-.100, .046, .108)); f.add("earring", f.hold(tube(np.stack([er[0] + 0 * (a := np.linspace(0, 2 * np.pi, 17)[:-1]), er[1] + .017 * np.sin(a), er[2] - .015 + .017 * np.cos(a)], 1), .0036, 6, closed=True), "head"), metal(gold, .12), share=GOLD)

# The vault door.
def shield(p, s_): r_ = np.minimum(off_arm(f, "L", p), off_arm(f, "R", p)); return np.minimum(np.minimum(neck - .010 - p[:, 2], p[:, 2] - pel - .135), .5 * (r_ - .105) + .0)
vest = fit(f, shield, .020, 10, 1, flat=6); f.layer(vest)
def armour(t):
    p = t.p; t.fill(gun, .36, .85); t.shade(.72 + .45 * fbm(p, 12, 4)); t.fill(steel, .3, 1, where=.16 * ss(fbm(p, 46, 3, 3), .62, .72)); z = (p[:, 2] - pel) / .085; ln = np.abs(z % 1 - .5) > .465; t.h -= .0016 * ln; t.shade(1 - .5 * ln); a = np.arctan2(p[:, 0], -p[:, 1]) * 16 / (2 * np.pi); riv = np.hypot((a % 1 - .5) * .05, (z % 1 - .12) * .085) < .0062; t.h += .0024 * riv; t.fill(gold, .2, 1, where=riv); c_ = np.abs(p[:, 0]) - .5 * 0; e = (p[:, 2] < pel + .155); t.fill(gold, .22, 1, where=e)
f.add("vest", vest, armour, high=vest, tris=1900, density=.95, uv="smart", double=True); f.lining = [0x15161b, 0]
q, n_, _ = f.nearest(np.array([0, -.8, neck - .205])); n_ = unit(np.array([0, -1., .10])); hub = q + n_ * .004; R = .168; e1 = np.array([1., 0, 0]); e2 = unit(np.cross(n_, e1)); e2 = e2 if e2[2] > 0 else -e2
door = lathe([(0, .030), (.098, .030), (.102, .036), (.116, .036), (.121, .030), (.140, .028), (.146, .036), (.164, .034), (R, .026), (R + .002, .002), (R - .010, -.050)], 48, hub, n_)
def vault(t):
    d = t.p - hub; x, z = d @ e1, d @ e2; r = np.hypot(x, z); a = np.arctan2(z, x); t.fill(steel, .24, 1); t.shade(.72 + .32 * value(np.stack([r * 700, r * 0, r * 0], 1), 1, 2)); t.shade(.88 + .24 * fbm(t.p, 30, 3)); tr_ = (r > .121) * (r < .143); t.fill(char, .5, .2, where=tr_); tick = tr_ * (np.abs((a * 60 / (2 * np.pi)) % 1 - .5) < .14) * ((r > .130) + ((np.floor(a * 60 / (2 * np.pi)) % 5) == 0) > 0); t.fill(0xfff2cc, .3, 0, where=tick); t.light(0xffc04a, .35, tick * 1.); t.fill(gold, .18, 1, where=(r > .099) * (r < .119) + (r > .146) * (r < .167)); b = np.hypot(((a * 12 / (2 * np.pi)) % 1 - .5) * r * 2 * np.pi / 12, r - .156) < .0062; t.h += .0026 * b; t.fill(steel, .2, 1, where=b); inner = r < .097; k = np.abs(((a * 8 / (2 * np.pi)) % 1) - .5) < .035; t.h -= .002 * inner * k * (r > .05); t.shade(1 - .5 * inner * k * (r > .05)); t.fill(ox, .3, .3, where=(r < .052))
f.add("door", f.hold(door, "chest", .85), vault, density=1.35, sharp=40, tris=700)
f.chain("wheel", [hub + n_ * .05, hub + n_ * .07], "chest"); f.bones[-1]["spin"] = -.9; at = hub + n_ * .070; a = np.linspace(0, 2 * np.pi, 41)[:-1]; rim = at + .076 * (np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2); spk = [tube(np.array([at - n_ * .006, at + .100 * (np.cos(b) * e1 + np.sin(b) * e2)]), .0072, 7) for b in np.linspace(0, 2 * np.pi, 6)[:-1]]; knb = [lathe([(np.sin(w) * .0135, -np.cos(w) * .0135) for w in np.linspace(.01, np.pi - .01, 7)], 9, at + .104 * (np.cos(b) * e1 + np.sin(b) * e2), n_) for b in np.linspace(0, 2 * np.pi, 6)[:-1]]
f.add("wheel", f.hold(join(tube(rim, .0085, 8, closed=True), *spk, *knb, lathe([(0, .018), (.014, .016), (.024, .006), (.024, -.050)], 16, at, n_)), "wheel.0"), metal(gold, .14), share=GOLD, sharp=40, tris=1700)
# Shoulders: safe corners. Gauntlets: gold bars strapped on.
for X, s in (("L", 1), ("R", -1)):
    for k in range(3): g = f.band(f"arm.{X}", -.16 + .19 * k, .08 + .19 * k, np.array([.020, .032, .036, .026]) + .004 * (2 - k), 3, 18, turns=(-.36, .16), soft=5); f.hold(g, f"arm.{X}", .92); f.add(f"pauldron.{X}{k}", shell(g, .012), lambda t: (t.fill(gun, .32, .9), t.shade(.72 + .45 * fbm(t.p, 16, 4)), t.fill(gold, .2, 1, where=(np.abs(t.a["pv"] - .5) > .40) + (np.abs(t.a["pu"] - .5) > .455)), t.h.__iadd__(.0026 * (np.hypot((t.a["pu"] * 5) % 1 - .5, (t.a["pv"] - .5) * .55) < .11)), t.fill(steel, .2, 1, where=np.hypot((t.a["pu"] * 5) % 1 - .5, (t.a["pv"] - .5) * .55) < .11)), density=.95, tris=300)
    a_, b_, fr = f.limb(f"fore.{X}"); d = unit(b_ - a_); bars = []
    for i in range(7):
        tu = -.42 + .84 * i / 6; L_ = np.linalg.norm(b_ - a_)
        o = f.spot(f"fore.{X}", np.array([.56]), tu, .0)[0]; ax = unit(o - (a_ + d * ((o - a_) @ d))); r0 = max(np.linalg.norm(f.spot(f"fore.{X}", np.array([u]), tu, 0.)[0] - (a_ + d * L_ * u)) for u in (.25, .45, .7, .9)); w = 2 * (r0 + .010) * np.sin(np.pi * .84 / 6 * .92); ctr = a_ + d * L_ * .58 + ax * (r0 + .010); half = L_ * .37; sd = np.cross(d, ax); P = []
        for dz, k in ((-.012, 1.), (.016, .74)):
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)): P.append(ctr + d * half * u * (k * .5 + .5) + sd * w * .5 * v * k + ax * dz)
        bar = Geo(np.array(P), [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]); bar.flip() if (bar.normals() * unit(bar.v - ctr)).sum(1).mean() < 0 else None; bars.append(bar)
    for i, bar in enumerate(bars): bar.a = {}
    g = join(*bars); ctr_ = a_ + d * np.linalg.norm(b_ - a_) * .58
    def ingot(t, a_=a_, d=d): y = (t.p - a_) @ d; t.fill(gold, .16, 1); t.shade(.78 + .35 * fbm(t.p, 50, 3)); m = (np.abs((y / .055) % 1 - .5) < .05); t.h -= .001 * m; t.shade(1 - .3 * m)
    f.add(f"bars.{X}", f.hold(g, f"fore.{X}"), ingot, density=.95, sharp=25, uv="smart")
    for j, u in enumerate((.30, .86)): g = f.band(f"fore.{X}", u - .035, u + .035, .034, 1, 22, soft=3); f.hold(g, f"fore.{X}"); f.add(f"clamp.{X}{j}", shell(g, .006), metal(gun, .3), share=GUN)

# Trousers, shin plates and strongbox boots.
tr = trousers(f, pel + .135, J["ankle.L"][2] + .13, lambda d: .010 + .036 * ss(d, .05, .6) * (1 - .5 * ss(d, .85, 1.)), extra=1.05, frames=32, bend=.6); f.layer(tr)
def pin(t): p = t.p; t.fill(ox, .6); t.shade(.70 + .5 * fbm(p, 8, 3)); a = np.arctan2(p[:, 0] - np.sign(p[:, 0]) * .10, -(p[:, 1] - .01)) * 18 / (2 * np.pi); t.fill(gold, .5, .3, where=.8 * (np.abs(a % 1 - .5) < .045)); weave(t, .002, .00007); creases(t, .0024, 8, (1, 1, .5), 3)
f.add("trousers", tr, pin, high=tr.subdivide(), tris=2000, kind=(0, .7, 0, 0), density=.8, uv="limbs")
for X, s in (("L", 1), ("R", -1)):
    g = f.band(f"shin.{X}", .02, .84, np.array([.020, .016, .012, .012, .012, .016]), 5, 16, turns=(-.27, .27), soft=4); f.wear(g); f.add(f"greave.{X}", shell(g, .011), lambda t: (t.fill(gun, .32, .9), t.shade(.72 + .45 * fbm(t.p, 16, 4)), t.fill(gold, .2, 1, where=(np.abs(t.a["pv"] - .5) > .44) + (np.abs(t.a["pu"] - .5) > .43)), t.h.__iadd__(-.002 * (np.abs(t.a["pu"] - .5) < .012)), t.fill(steel, .2, 1, where=np.hypot((np.abs(t.a["pu"] - .5) - .32) * .16, ((t.a["pv"] * 4) % 1 - .5) * .08) < .006)), density=.95, tris=300)
    up, sole = shoe(f, X, height=.16, bulk=1.24, sole=.044, wedge=0., length=1.02, lugs=True); f.layer(up); f.add(f"boot.{X}", up, lambda t: (t.fill(char, .45), t.shade(.75 + .4 * fbm(t.p, 24, 3)), t.fill(gold, .2, 1, where=ss(t.a["l"], .74, .76)), t.fill(gold, .2, 1, where=np.abs(t.a["h"] - .13) < .008), t.h.__iadd__(.0024 * (np.hypot((t.a["l"] - .86) * .28, np.abs(t.a["s"]) - .022) < .006))), high=up, tris=700, uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"sole.{X}", sole, plain(0x1b1c21, .6), high=sole, tris=320, density=.6)
# Chain belt and padlock.
tb = (pel + .118 - pel) / (neck - pel); u = np.linspace(0, 1, 60)[:-1]; P = f.spot("torso", tb + .012 * np.cos(u * 2 * np.pi) * -1, u, .013); f.add("chainbelt", f.wear(links(np.r_[P, P[:1]], (.040, .027), .0072, 6, 9)), metal(steel, .2), share=STEEL, tris=2200, sharp=30)
q, nn, _ = f.nearest(np.array([0, -.8, pel + .055])); lk = q + nn * .034 + (0, -.004, -.010); body_ = box((.082, .034, .070), .22, lk); sh = tube(curve([lk + (-.026, 0, .030), lk + (-.026, 0, .058), lk + (0, 0, .078), lk + (.026, 0, .058), lk + (.026, 0, .030)], 13), .0082, 8)
def lock_(t): d = t.p - lk; t.fill(gold, .18, 1); t.shade(.8 + .3 * fbm(t.p, 50, 3)); k = (d[:, 1] < -.010) * ((np.hypot(d[:, 0], d[:, 2] - .008) < .0105) + (np.abs(d[:, 0]) < .0045) * (d[:, 2] < .008) * (d[:, 2] > -.020) > 0); t.fill(0x08080a, .5, 0, where=k); e = (np.abs(d[:, 0]) > .034) + (np.abs(d[:, 2]) > .029); t.fill(steel, .2, 1, where=e * (d[:, 1] < -.010))
f.chain("lock", [lk + (0, 0, .070), lk + (0, 0, -.034)], "pelvis", .16, .05, .02); f.add("padlock", f.hang(body_, "lock", 1.) or body_, lock_, density=1.2, sharp=35); f.hang(sh, "lock", 1.); f.add("shackle", sh, metal(steel, .15), share=STEEL)
f.add("tail", f.hold(tube(curve([J["pelvis"] + (0, .16, .06), J["pelvis"] + (0, .235, -.02), J["pelvis"] + (0, .26, -.16)], 9), .016 * np.linspace(1.2, .5, 9), 8), "pelvis"), lambda t: stony(t), density=.6, uv="own")
f.pose = dict(thigh=.165, shin=.115); f.tall = 2.04
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
