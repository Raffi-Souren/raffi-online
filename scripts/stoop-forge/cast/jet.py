"""8 Jet, Afterburner: a peregrine test pilot in shearling, with a jetpack and chrome talons."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from beast import *; import atlas, face

f = Fighter(8, "Jet", dict(gender=1, muscle=.92, weight=.38, height=.62, ideal=.95, race=(.4, .3, .3)), {
    "arms/*-upperarm-shoulder-muscle-incr": .6, "arms/*-lowerarm-muscle-incr": .5, "legs/*-upperleg-muscle-incr": .5, "legs/measure-lowerleg-height-incr": .4, "legs/measure-upperleg-height-incr": .2, "torso/torso-vshape-incr": 1., "hands/*-hand-scale-incr": .8})
J = f.joint; slate, dusk, cream, orange, leather, wool, chrome, navy, yolk = 0x54677f, 0x222c3b, 0xf3ead6, 0xff7a1a, 0x7a3a18, 0xf5ead2, 0xd3dae3, 0x1b2740, 0xffc21c; H = face.Head(f); neck = J["neck"][2]; pel = J["pelvis"][2]; knee = J["knee.L"][2]; CHROME = ("chrome", .05, .05); BLACK = ("black", .05, .05); GOLD = ("gold", .05, .05); print("height", f.h.height); rng = np.random.default_rng(8)

def feather(root, d, up, L, w, bend=.0, n=7):
    """One vane: a quill line and two sides, cut to a rounded tip."""
    d, up = unit(d), unit(up); side = unit(np.cross(d, up)); s = np.linspace(0, 1, n); mid = root + d * (s * L)[:, None] + up * (bend * L * np.sin(s * np.pi * .5) ** 2)[:, None]; W = w * np.array([np.interp(x, [0, .12, .5, .82, .94, 1.], [.30, .75, 1., .86, .55, .10]) for x in s]); return np.stack([mid - side * W[:, None], mid + up * (w * .20), mid + side * W[:, None]], 1)
def plume(list_, name, paint, hold, share=None, tris=None, **k):
    V, F_, UV, T, A, I_ = [], [], [], [], [], []; b = 0
    for i, q in enumerate(list_):
        n = len(q); V.append(q.reshape(-1, 3)); s = np.linspace(0, 1, n)
        for a in range(n - 1):
            for c in range(2): F_.append((b + a * 3 + c, b + (a + 1) * 3 + c, b + (a + 1) * 3 + c + 1, b + a * 3 + c + 1)); UV.append([(c * .5, s[a]), (c * .5, s[a + 1]), (c * .5 + .5, s[a + 1]), (c * .5 + .5, s[a])])
        T.append(np.repeat(s, 3)); A.append(np.tile([-1., 0, 1.], n)); I_.append(np.full(n * 3, (i * .618) % 1)); b += n * 3
    g = Geo(np.concatenate(V), F_, dict(t=np.concatenate(T), across=np.concatenate(A), id=np.concatenate(I_)), None, UV); hold(g); f.add(name, g, paint, share=share, tris=tris, double="both", kind=(0, 0, .35, 0), sharp=75, **k); return g
def vane(base, tip, bar=None, bars=5):
    def paint(t):
        s, a = t.a["t"], t.a["around"] * 2 - 1; barb = value(np.stack([(s * 1. - np.abs(a) * .35) * 60, a * 3, s * 0], 1), 1, 3); t.fill(base, .6); t.fill(tip, .6, where=ss(s, .62, .80)); t.shade(.70 + .45 * barb); t.h += .0008 * barb
        if bar is not None: t.fill(bar, .6, where=.85 * (np.abs((s * bars) % 1 - .5) < .20) * (np.abs(a) > .10) * (s < .8))
        q = np.exp(-(a / .06) ** 2); t.fill(cream, .5, where=.7 * q * (s < .9)); t.h += .0008 * q; t.shade(.55 + .45 * ss(s, 0, .3))
    return paint
def quills(t, base, dark, size=.020, flow=None):
    """Painted body feathers: overlapping scallops."""
    p = t.p; a = np.arctan2(p[:, 0], -(p[:, 1] - .02)) * .11; z = p[:, 2] / size; row = np.floor(z); u = a / size + .5 * (row % 2); fu = (u - np.floor(u) - .5) * 2; fz = z - row; edge = fz - .55 * fu ** 2 * 1.; lo = np.where(edge < 0, 1., 0.); k = np.where(edge < 0, edge + 1, edge); t.fill(base, .7); t.shade(.66 + .46 * k); t.fill(dark, .7, where=.55 * (np.abs(k - .10) < .10)); t.h += .0012 * (1 - k); t.shade(.88 + .24 * fbm(p, 22, 3)); return k

# Body: feathers painted on, chest barred.
def plumage(t):
    p = t.p; quills(t, slate, dusk); wraps(t, f, 0x20242c, 0x3a404c, 3, up=.075, near=.13); fr = (p[:, 1] < J["neck"][1]) * (np.abs(p[:, 0]) < .16) * (p[:, 2] > pel) * (p[:, 2] < neck + .05); t.fill(cream, where=.95 * fr); t.shade(1 - .10 * fr * fbm(p, 60, 2)); u, k = bands(p[:, 2] + .010 * np.cos(p[:, 0] * 90), .012 * (fbm(p, 14, 2) - .5), .026, .15); t.fill(dusk, .7, where=.9 * fr * ss(u, 0, .03) * (p[:, 2] < neck - .10))
bare(f, "body", lambda c, s: (s("head") < .5) & (s(*both_sides("foot", "toe")) < .5) & (c[:, 2] < neck + .06), plumage, 1.1, 4600, kind=(0, .7, 0, 0))

# Head: helmet of slate, cream cheek, hooked beak.
sc = 1.20; c = np.array([0, H.mid[1] - .002, H.eye[2] + .004]); m = Clay(); two = m.twin; m.ball((0, .014, .020), (.080, .102, .086), .02).ball((0, -.048, .012), (.058, .050, .046), .03).stick((0, .020, -.020), (0, .040, -.20), .066, .086, .05)
two(lambda s: (m.stick((s * .018, -.092, .026), (s * .066, -.040, .046), .0100, .0125, .012, tag="brow"), m.ball((s * .048, -.030, -.030), (.030, .044, .034), .03), m.ball((s * .0480, -.070, .012), (.0180, .0215, .0190), .005, euler(z=-s * 34), op=CUT, tag="socket")))
m.path([(0, -.080, .010), (0, -.112, .012), (0, -.140, -.002), (0, -.156, -.026), (0, -.158, -.052)], [.031, .0265, .0205, .0130, .0035], .008, tag="beak"); m.path([(0, -.078, -.022), (0, -.112, -.026), (0, -.134, -.034)], [.022, .0165, .006], .005, tag="jaw"); m.stick((0, -.150, -.0225), (0, -.085, -.0125), .0028, .0028, .003, op=CUT, tag="gape"); two(lambda s: (m.stick((s * .012, -.132, -.0225), (s * .036, -.078, -.0125), .0030, .0024, .003, op=CUT, tag="gape"), m.ball((s * .0205, -.107, .019), (.0045, .0062, .0042), .002, op=CUT, tag="nare")))
g = m.mesh((-.13, -.19, -.24), (.13, .15, .15), .0040); lp = g.v.copy(); g.tag(lx=lp[:, 0], ly=lp[:, 1], lz=lp[:, 2]); g.scale(sc).shift(*c); f.hold(g, "head", ss(lp[:, 2], -.19, -.10)); nm = {n: i for i, n in enumerate(m.names)}; put = lambda q: np.asarray(q, float) * sc + c
def falcon(t):
    x, y, z = t.a["lx"], t.a["ly"], t.a["lz"]; on = lambda n: np.abs(t.a["clay"] - nm[n]) < .5; ax = np.abs(x); quills(t, 0x2f3d52, 0x141a24, .015); lo = z < -.006 - .30 * np.maximum(y, 0) * -1 - .10 * np.maximum(y, 0); ch = (z < .000 + .05 * (y > 0)) * (y < .085); t.fill(cream, where=.96 * ch); malar = (np.abs(y + .044 - .30 * (z + .02)) < .0165 * ss(-z, -.01, .02) * ss(z, -.094, -.060)) * (ax > .02); t.fill(0x141a24, where=malar); t.shade(.86 + .22 * fbm(t.p, 60, 3)); u, k = bands(z, 0., .020, .16); t.fill(dusk, .7, where=.8 * ss(u, 0, .03) * (z < -.10) * (y < .06))
    bk = on("beak") | on("jaw") | on("gape") | on("nare"); t.rgb[bk] = mix(hexed(0xffc021), hexed(0x20262f), ss(-y[bk], .106, .128)[:, None]); t.rough[bk] = .22; t.h[bk] = 0; t.shade(.9 + .2 * fbm(t.p, 40, 3), where=bk); t.fill(0x3a0b10, .4, where=on("gape")); t.fill(0x120b08, .5, where=on("nare")); q = np.hypot((y + .070) / .026, (z - .012) / .023); ring = (q < 1.18) * (ax > .030) * (1 - bk); t.fill(yolk, .4, where=ring); t.fill(0x0a0807, .4, where=on("socket") | (ring * (q < .98)))
f.add("head", g, falcon, high=g, tris=3400, density=1.5, kind=(0, .7, 0, 0)); keep = {X: J[f"eye.{X}"].copy() for X in "LR"}
for X, s in (("L", 1), ("R", -1)): J[f"eye.{X}"] = put((s * .0420, -.0595, .0120)); face.eyeball(f, X, 0xff8a10, ring=0x1a0a02, r=.0205 * sc, white=0x241206, size=1.55, look=(s * 48, 0))
J.update({f"eye.{X}": v for X, v in keep.items()})
crest = []
for i in range(34): a = np.radians(rng.uniform(-70, 70)); h_ = rng.random(); r0 = put((np.sin(a) * .060, .030 + .060 * np.cos(a) * (.4 + .6 * h_), .076 - .050 * h_ - .02 * abs(np.sin(a)))); d = np.array([np.sin(a) * .55, 1., .20 - .75 * h_]); crest.append(feather(r0 - unit(d) * .012, d, np.cross(np.cross(d, (0, .2, 1)), d), .075 + .050 * (1 - h_) * np.cos(a), .0125, .10, 6))
plume(crest, "crest", vane(0x2f3d52, 0x141a24), lambda g: f.hold(g, "head"), share=("vane", .22, .34))
# Goggles pushed up on the brow.
gc = put((0, -.052, .070)); strap_ = []; from mathutils.bvhtree import BVHTree; from mathutils import Vector; tree = BVHTree.FromPolygons([tuple(q) for q in g.v], [tuple(q) for q in g.triangles()])
for a in np.linspace(0, 2 * np.pi, 41)[:-1]: d = Vector((np.sin(a), -np.cos(a), 0)); z0 = gc[2] - .034 * (1 - np.cos(a)); hit = tree.ray_cast(Vector((d.x * .4, c[1] + d.y * .4, z0)), -d); strap_.append(np.array(hit[0]) if hit[0] else np.array([d.x * .1, c[1] + d.y * .1, z0]))
strap_ = np.array(strap_)
for _ in range(2): strap_ = (np.roll(strap_, 1, 0) + strap_ * 2 + np.roll(strap_, -1, 0)) / 4
sn = unit((strap_ - (0, c[1], gc[2])) * (1, 1, 0)); f.add("strap", f.hold(tube(strap_ + sn * .003, .014, 8, .30, closed=True, up=sn), "head"), lambda t: (t.fill(leather, .5), t.shade(.75 + .4 * fbm(t.p, 40, 3)), t.fill(cream, .6, where=np.abs(np.abs((t.a["around"] * 2) % 1 - .5) - .34) < .03)), density=.8, uv="own")
for s in (1, -1):
    q0 = put((s * .0365, -.078, .062)); hit = tree.find_nearest(Vector(q0)); q0 = np.array(hit[0]); n_ = unit(np.array([s * .42, -.80, .55])); f.add(f"cup{s}", f.hold(lathe([(.032, -.018), (.035, .004), (.0345, .016), (.030, .020), (.0275, .016)], 20, q0 + n_ * .004, n_), "head"), metal(0xc98a3c, .2), share=GOLD, sharp=35)
    def lens(t, q0=q0, n_=n_): d = unit(t.p - q0 - n_ * .0); t.fill(0x140a04, .03); u = (t.p - q0) @ unit(np.array([.4, .1, 1.])); t.fill(0xff7a10, .03, where=.75 * ss(u, -.02, .022)); t.light(0xff6a0a, .30, ss(u, -.01, .024))
    f.add(f"lens{s}", f.hold(lathe([(.029, .012), (.022, .021), (.012, .026), (0, .0275)], 20, q0 + n_ * .004, n_), "head"), lens, kind=(0, 0, 0, 1), density=1., uv="own", tris=90)

# Shearling bomber.
hem = pel + .075
def open_(p, s_): r_ = np.maximum(reach(f, "fore.L", p) * (p[:, 0] > 0), reach(f, "fore.R", p) * (p[:, 0] < 0)); fr = p[:, 1] < J["neck"][1] + .01; return np.minimum(np.minimum(np.minimum(neck - .006 - p[:, 2] + .06 * (np.abs(p[:, 0]) > .10), p[:, 2] - hem), .28 * (.95 - np.maximum(reach(f, "arm.L", p) * (p[:, 0] > 0), reach(f, "arm.R", p) * (p[:, 0] < 0)))), np.where(fr * (np.abs(p[:, 0]) < .15), np.abs(p[:, 0]) - .040 - .050 * ss(p[:, 2], hem + .08, neck - .04), 1.))
jk = fit(f, open_, .026, 8, 1, flat=4); f.layer(jk)
def bomber(t):
    p = t.p; bk = t.n[:, 1] > .05; al = reach(f, "arm.L", p) * (p[:, 0] > 0); ar = reach(f, "arm.R", p) * (p[:, 0] < 0); arm = np.maximum(al, ar) * (np.abs(p[:, 0]) > abs(J["shoulder.L"][0]) - .02); fur_ = fbm(p, 70, 3); t.fill(leather, .36); t.shade(.62 + .62 * fbm(p, 9, 4)); t.fill(0xb0672c, .5, where=.45 * ss(fbm(p, 34, 3, 9), .60, .74)); t.h += .0003 * cells(p, 260)[0]; creases(t, .0034, 9, (1, 1, .55), 6); fr = p[:, 1] < J["neck"][1]; e = np.abs(p[:, 0]) - .040 - .050 * ss(p[:, 2], hem + .08, neck - .04)
    w = np.clip((e < .024) * fr * (arm < .1) + (p[:, 2] < hem + .034) * (arm < .3) + (arm > .90), 0, 1); t.fill(wool, .95, where=w); t.h += .0040 * w * fur_; t.shade(1 - .35 * w * (1 - fur_)); seam_ = np.exp(-((arm - .06) / .012) ** 2); t.h -= .001 * seam_; t.shade(1 - .4 * seam_); st = (np.abs(arm - .55) < .10); t.fill(orange, .4, where=st); t.fill(cream, .4, where=np.abs(np.abs(arm - .55) - .115) < .014)
    hz = fr * (np.abs(np.abs(p[:, 0]) - .125 + .10 * (p[:, 2] - neck + .10)) < .013) * (arm < .12) * (p[:, 2] < neck - .02) * (p[:, 2] > hem + .04); t.fill(0x20140d, .5, where=hz); t.h += .002 * hz; t.fill(chrome, .2, 1, where=hz * (np.abs(((p[:, 2] - hem) / .085) % 1 - .5) < .09))
    print_on(t, art("jet-patch.png"), (p[:, 0] - .150) / .062, (neck - .150 - p[:, 2]) / .062, fr * (arm < .1), .6, 0, .0010); print_on(t, art("jet-name.png"), .5 - p[:, 0] / .30, (pel + .200 - p[:, 2]) / .094, bk * (arm < .1), .5, 0, .0005)
f.add("jacket", jk, bomber, high=jk, tris=2500, kind=(0, .6, 0, 0), density=1.05, uv="limbs", double=True); f.lining = [wool, 0]
th = np.radians(np.linspace(34, 326, 40)); col = np.stack([.128 * np.sin(th) * (1 - .10 * np.cos(th)), J["neck"][1] + .014 - .100 * np.cos(th), neck + .010 + .024 * ss(-np.cos(th), -.2, .8) - .030 * np.abs(np.sin(th)) ** 2 - .075 * ss(np.cos(th), .35, .85)], 1); eg = tube(col, .036 * (.6 + .4 * ss(np.minimum(np.arange(40), 39 - np.arange(40)), 0, 5)), 11, up=np.tile((0, 0, 1.), (40, 1))); eg.v += eg.normals() * (.014 * (fbm(eg.v, 48, 2, 5) - .5))[:, None]; f.hold(eg, "chest", .7); f.add("shearling", eg, lambda t: (fur(t, wool, 0xc9b48c, k=110, depth=.003, long=2), None), kind=(0, 1, 0, 0), density=.9, uv="own")

# Flight feathers down the forearms, more off the backs of the calves.
wing = {"L": [], "R": []}; cover = {"L": [], "R": []}
for X, s in (("L", 1), ("R", -1)):
    a, b, _ = f.limb(f"fore.{X}"); d = unit(b - a)
    for i in range(10): u = -.10 + .98 * i / 9; r0 = a + (b - a) * u; o = f.spot(f"fore.{X}", np.array([np.clip(u, .02, .95)]), -.42, -.004)[0]; ax = unit(o - (a + d * ((o - a) @ d))); L = .135 + .115 * np.sin(np.pi * (.25 + .6 * i / 9)); wing[X].append(feather(o, ax * .80 - d * (.95 - .055 * i) + (0, 0, .05), np.cross(ax, d) * s, L, .0215, .10, 7))
    for i in range(14): u = .02 + .88 * (i % 7) / 6; o = f.spot(f"fore.{X}", np.array([u]), -.42 + (.09 if i < 7 else -.09), -.002)[0]; ax = unit(o - (a + d * ((o - a) @ d))); cover[X].append(feather(o, ax * .5 - d * .9, ax, .085, .0165, .04, 6))
    plume(wing[X], f"wing.{X}", vane(slate, dusk, dusk, 6), lambda g: f.hold(g, f"fore.{X}"), share=("primary", .24, .42)); plume(cover[X], f"cover.{X}", vane(0x7488a0, cream), lambda g: f.hold(g, f"fore.{X}"), share=("vane2", .20, .28))
fan = [feather(np.array([sx * .018, J["pelvis"][1] + .105, pel + .060]), (sx * .34, .62, -.90), (0, .8, .55), .30 - .02 * abs(sx) * 2, .030, .06, 8) for sx in (-2.5, -1.5, -.5, .5, 1.5, 2.5)]; f.chain("fan", [np.array([0, J["pelvis"][1] + .10, pel + .06]), np.array([0, J["pelvis"][1] + .20, pel - .08]), np.array([0, J["pelvis"][1] + .30, pel - .22])], "pelvis", .22, .06, .03, .4); plume(fan, "fan", vane(slate, cream, dusk, 6), lambda g: f.hang(g, "fan", g.a["t"]), share=("primary", .24, .42))

# Flight trousers with straps, chrome talon boots.
tr = trousers(f, pel + .100, J["ankle.L"][2] + .150, lambda d: .012 + .034 * ss(d, .02, .5) * (1 - .7 * ss(d, .84, 1.)), extra=1.08, frames=34, bend=.6); f.layer(tr)
def slacks(t):
    p = t.p; t.fill(navy, .7); t.shade(.72 + .5 * fbm(p, 8, 3)); weave(t, .002, .00008); creases(t, .0022, 8, (1, 1, .6), 7)
    for X, s in (("L", 1), ("R", -1)):
        on = p[:, 0] * s > 0; x, y = limb_xy(f, f"thigh.{X}", p); pk = on * (np.abs(x - .02) < .048) * (np.abs(y - .23) < .065); t.fill(0x263557, .7, where=pk); t.h += .0018 * pk; t.fill(orange, .4, where=on * (np.abs(x - .125) < .010) * (p[:, 2] < pel)); t.fill(cream, .5, where=on * (np.abs(np.abs(x - .125) - .016) < .003) * (p[:, 2] < pel)); kn_ = on * (np.abs(p[:, 2] - knee) < .075) * (np.abs(x) < .07) * (t.n[:, 1] < .2); t.fill(0x141b2c, .5, where=kn_); t.h += .0022 * kn_ * (np.abs((p[:, 2] / .018) % 1 - .5) * 2)
f.add("trousers", tr, slacks, high=tr.subdivide(), tris=2300, kind=(0, .6, 0, 0), density=.85, uv="limbs"); tal = []
for X in "LR":
    up, sole = shoe(f, X, height=.17, bulk=1.06, sole=.026, wedge=.012); f.layer(up); A, T = J[f"ankle.{X}"], J[f"tip.{X}"]; fw = unit((T - A) * (1, 1, 0)); sd = np.cross((0, 0, 1), fw)
    f.add(f"boot.{X}", up, lambda t: (t.fill(leather, .32), t.shade(.68 + .5 * fbm(t.p, 14, 3)), t.fill(chrome, .18, 1, where=ss(t.a["l"], .60, .62)), t.h.__iadd__(.0022 * (t.a["l"] > .62) * (np.abs((t.a["l"] * 16) % 1 - .5) * 2)), t.fill(0x2a1408, .5, where=(np.abs(t.a["h"] - .125) < .010) + (np.abs(t.a["h"] - .085) < .010)), t.fill(chrome, .2, 1, where=((np.abs(t.a["h"] - .125) < .007) + (np.abs(t.a["h"] - .085) < .007)) * (np.abs(t.a["s"]) < .012))), high=up, tris=820, uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"sole.{X}", sole, lambda t: (t.fill(0x14151a, .6), t.fill(orange, .4, where=np.abs(t.a["h"] + .008) < .0035)), high=sole, tris=300, density=.7)
    for k, x in enumerate((-.030, 0, .030)): i = np.argmax((up.v - A) @ fw - 5 * np.abs((up.v - A) @ sd - x)); s0 = up.v[i] + (0, 0, .012) - fw * .020; tal.append(f.hold(tube(curve([s0, s0 + fw * .030 + sd * x * .15 + (0, 0, .014), s0 + fw * .066 + sd * x * .35 + (0, 0, -.002), s0 + fw * .078 + sd * x * .4 + (0, 0, -.034)], 8), .0145 * np.array([1.1, 1.05, .98, .88, .72, .52, .30, .05]), 8), f"toe.{X}"))
    s0 = A - fw * .055 + (0, 0, -.030); tal.append(f.hold(tube(curve([s0, s0 - fw * .030 + (0, 0, .008), s0 - fw * .050 + (0, 0, -.022)], 6), .0095 * np.array([1.1, 1, .85, .6, .3, .05]), 7), f"foot.{X}"))
f.add("talons", join(*tal), metal(chrome, .12), share=CHROME, sharp=40)

# Jetpack: two burners and a tank.
bk = np.array([0, J["neck"][1] + .155, neck - .215]); cans, noz, fl = [], [], []
for s in (1, -1):
    q = bk + (s * .080, .0, 0); ax = unit(np.array([s * .10, .16, 1.])); cans.append(lathe([(0, .178), (.026, .172), (.046, .148), (.056, .110), (.058, -.060), (.050, -.085), (.036, -.100)], 18, q, ax)); noz.append(lathe([(.030, -.092), (.034, -.105), (.050, -.150), (.054, -.158), (.050, -.158), (.030, -.110), (0, -.106)], 18, q, ax)); fl.append((q, ax))
tank = lathe([(0, .125), (.028, .120), (.040, .100), (.042, -.070), (.030, -.090), (0, -.094)], 14, bk + (0, .020, .0), (0, .16, 1.))
def can(t): d = t.p - bk; z = d[:, 2]; t.fill(chrome, .2, 1); t.shade(.75 + .35 * fbm(t.p, 26, 3)); t.fill(orange, .3, 0, where=(z > .055)); t.fill(cream, .3, 0, where=np.abs(z - .045) < .010); t.fill(0x1a1d24, .4, 0, where=np.abs(z + .030) < .014); riv = (np.abs(z + .058) < .006) * (np.abs((np.arctan2(d[:, 1], np.abs(d[:, 0]) - .08) * 4) % 1 - .5) < .25); t.h += .002 * riv
for i, q in enumerate(cans): f.add(f"can{i}", f.hold(q, "chest"), can, density=.95, tris=420, sharp=40, uv="own")
f.add("tank", f.hold(tank, "chest"), plain(0x8b1f18, .25, .3), share=("tankred", .06, .06)); f.add("nozzles", f.hold(join(*noz), "chest"), metal(0x6d6f78, .3), share=("iron", .05, .05), sharp=35); f.layer(join(*cans))
def fire(t): s = t.a["t"]; t.fill(0xfff0c0, .5); t.fill(0xff7a1a, .5, where=ss(s, .2, .6)); t.light(0xffd27a, 2.2, 1 - ss(s, 0, .5)); t.light(0xff6a12, 1.8, ss(s, .15, .4) * (1 - .6 * ss(s, .7, 1.)))
for i, (q, ax) in enumerate(fl): p0 = q - ax * .120; pts = np.stack([p0 - ax * k for k in (0, .05, .11, .18)]); f.chain(f"flame{i}", pts, "chest", .02, .02, .001, .3); g = tube(curve(pts, 9), .036 * np.array([.85, 1., 1.02, .92, .76, .58, .40, .22, .04]), 9); f.hang(g, f"flame{i}", g.a["t"]); f.add(f"flame{i}", g, fire, density=.6, uv="own")
for s in (): P = [(s * .075, .10, neck - .02), (s * .082, -.02, neck + .008), (s * .100, -.12, neck - .090), (s * .115, -.13, neck - .22), (s * .150, -.03, neck - .33), (s * .125, .10, neck - .34)]; g = f.strap(P, .030, .005, .006, smooth=5); f.add(f"harness{s}", f.wear(g), lambda t: (t.fill(0x2a1b12, .5), t.shade(.8 + .3 * fbm(t.p, 40, 3)), t.fill(chrome, .2, 1, where=(np.abs((t.a["along"] / .055) % 1 - .5) < .06))), density=.75)
# Scarf in the slipstream.
kn_ = np.array([.045, J["neck"][1] - .062, neck - .030]); th = np.linspace(0, 2 * np.pi, 33)[:-1]; loop = np.stack([.078 * np.sin(th), J["neck"][1] + .004 - .070 * np.cos(th), neck + .022 - .024 * np.cos(th)], 1); g = tube(loop, .029, 9, .8, closed=True); f.hold(g, "neck", .55); silk = lambda t: (t.fill(orange, .4), t.shade(.72 + .45 * fbm(t.p, 14, 3)), creases(t, .0016, 26, (1, 1, 1), 3)); f.add("scarf", g, silk, kind=(0, .9, 0, 0), density=.7, uv="own")
for i, (L, z) in enumerate(((.60, .40), (.46, .10))): g = tails(f, f"scarf{i}", np.array([.050 - .1 * i * 0, J["neck"][1] + .080, neck + .062]), (.3, .2, 1.), .078, L, "neck", spread=.10 - .16 * i, n=12, sides=2, stiff=.16, drag=.05, fall=(.25 - .4 * i, 1., .12 - z * .9), curl=.07, segments=5, radius=.03); f.add(f"scarf{i}", g, lambda t: (silk(t), t.fill(cream, .5, where=(np.abs((t.a["pu"] * 5) % 1 - .5) < .12)), t.fill(dusk, .5, where=t.a["pu"] > .96)), high=g.subdivide(), kind=(0, .9, 0, 0), density=.75, double="both", uv="own")
f.pose = dict(thigh=.095, shin=.075); f.tall = 1.98
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
