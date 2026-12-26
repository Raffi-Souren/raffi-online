"""6 Roar, the Mane Event: a champion lion in locs, ermine and a crown that sits crooked."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from beast import *; import atlas, face

f = Fighter(6, "Roar", dict(gender=1, muscle=1., weight=.62, height=.86, ideal=.8, race=(.7, .2, .1)), {
    "arms/*-upperarm-shoulder-muscle-incr": 1., "arms/*-upperarm-muscle-incr": .9, "arms/*-lowerarm-muscle-incr": .8, "legs/*-upperleg-muscle-incr": .8, "legs/*-lowerleg-muscle-incr": .8, "torso/torso-vshape-incr": .8, "torso/torso-muscle-pectoral-incr": .8, "torso/torso-muscle-dorsi-incr": .8, "stomach/stomach-tone-incr": 1., "hands/*-hand-scale-incr": 1., "neck/neck-scale-horiz-incr": 1., "torso/torso-scale-horiz-incr": .55, "torso/torso-scale-depth-incr": .35, "arms/measure-upperarm-circ-incr": .5, "legs/measure-thigh-circ-incr": .4})
J = f.joint; gold, tan, dark, pale, purple, deep, red = 0xe8a92e, 0xc98a3c, 0x7c4c1e, 0xf0d6a2, 0x4a1a86, 0x260c4a, 0xa81a2c; neck = J["neck"][2]; pel = J["pelvis"][2]; knee = J["knee.L"][2]; GOLD = ("gold", .05, .05); print("height", f.h.height)

def hide(t):
    p = t.p; fur(t, tan, dark, k=160); front = ss(-t.n[:, 1], .2, .7) * (np.abs(p[:, 0]) < .20) * (p[:, 2] < neck); t.fill(pale, where=.28 * front * ss(p[:, 2], pel, pel + .2)); t.shade(.80 + .34 * fbm(p, 12, 3)); wraps(t, f, 0xf1eee6, 0xd9d3c6, 3, up=.10, near=.13); m = t.p[:, 1] < J["neck"][1]
    scar = np.exp(-(((p[:, 0] - .07) * .8 + (p[:, 2] - neck + .20) * .6) / .0032) ** 2) * m * (np.abs((p[:, 0] - .07) * .6 - (p[:, 2] - neck + .20) * .8) < .060); t.fill(0xf0c8a4, .5, where=scar); t.h -= .001 * scar
bare(f, "body", lambda c, s: (s("head") < .5) & (s(*both_sides("foot", "toe")) < .5) & (c[:, 2] < neck + .06), hide, 1.2, 6000, kind=(0, 1, 0, 0))
paws(f, lambda t: fur(t, tan, dark, (0, -1, -.3)), nails=gold, gold_=True); claws(f, gold, .036, .0075, share=GOLD, gold_=True)
def face_(t, x, y, z, on):
    fur(t, 0xd39545, 0x8a5522, around=((0, -.150 * h_s + cy, -.03 * h_s + cz), .12), k=150); muzz = ss(-y, .085, .115) * ss(-z, -.002, .020) * (np.abs(x) < .055); t.fill(pale, where=.9 * np.clip(muzz, 0, 1)); t.fill(pale, where=.9 * on("chin")); t.fill(pale, where=.75 * np.exp(-((np.abs(x) - .034) / .016) ** 2 - ((z - .036) / .009) ** 2) * (y < -.05)); t.fill(dark, where=.6 * np.exp(-(x / .010) ** 2) * (z > .03) * (y < .0)); t.fill(dark, where=.45 * ss(np.abs(np.abs(x) - .052), .012, .0) * (z < -.0) * (z > -.05) * (y < -.05)); t.fill(0x2a1512, .28, where=on("nose")); t.h.__iadd__(.0005 * on("nose") * cells(t.p, 500)[0]); t.fill(0x4a2a16, where=.7 * on("inner"))
    s_ = np.exp(-((x + .044 - .25 * (z - .01)) / .0026) ** 2) * (z > -.050) * (z < .062) * (y < -.03); t.fill(0xf2c3a2, .5, where=s_); t.h -= .0012 * s_
_H = face.Head(f); h_s = 1.18; cy, cz = _H.mid[1] - .004, _H.eye[2]; h = cat(f, face_, h_s, 0xffa81e, ear=.98, neck=.098); put = h["put"]; c = h["c"]; whiskers(f, h)
f.add("teeth", f.hold(join(*h["teeth"][:1], *h["teeth"][1:]), "head"), plain(0xf6efdc, .2), share=("cream", .03, .03)); f.add("goldfang", f.hold(tube(curve([put((-.0190, -.1645, -.054)), put((-.0200, -.1695, -.071)), put((-.0185, -.1645, -.0910))], 6), .0070 * h_s * np.array([1, .98, .85, .62, .36, .06]), 6), "head"), metal(gold, .12), share=GOLD)

# The mane: thick locs, dark at the root and burnt gold at the ends, cuffed in gold.
rng = np.random.default_rng(12); L, cuffs, ends = [], [], []
for ring, (n, r0, back, long_) in enumerate(((22, .100, -.056, .22), (24, .110, .015, .28), (22, .105, .065, .34), (14, .070, .100, .40))):
    for i in range(n):
        a = (i + .5 * (ring % 2) + .25 * rng.random()) / n * 2 * np.pi - np.pi; low = max(0., -np.cos(a)); out = np.array([np.sin(a), .10 + .16 * ring, np.cos(a) * .85]); root = put((np.sin(a) * r0 * .92, back + .012 * low, .012 + np.cos(a) * r0 * (1.02 if np.cos(a) > 0 else 1.16))); l = long_ * (.80 + .35 * rng.random()) * (1 - .32 * low); lift = .062 + .02 * rng.random(); wig = .016 * rng.normal(size=3); side = np.sign(np.sin(a)) or 1
        P = [root, root + out * lift, root + out * lift * 1.55 + (0, .02, -.035 * (1 - low)), root + out * lift * 1.8 + (0, .03 + .02 * ring, -.045 - l * .45) + wig, root + out * lift * 1.65 + (side * .012, .035 + .03 * ring, -.06 - l) + wig * 1.6]; r = .0150 + .0035 * rng.random(); g = loc(P, r, 9, 6, .30, i + ring * 40); L.append(g)
        if rng.random() < .26: q = curve(P, 24); k = 11 + int(9 * rng.random()); d = unit(q[k + 1] - q[k - 1]); cuffs.append(lathe([(r * .9, -.011), (r * 1.14, -.012), (r * 1.18, 0), (r * 1.14, .012), (r * .9, .011)], 9, q[k], d))
for i in range(13):
    a = np.radians(-78 + 156 * i / 12 + rng.normal() * 3); root = put((np.sin(a) * .060, -.050 - .062 * np.cos(a), -.100 + .012 * abs(np.sin(a)))); l = .115 + .075 * np.cos(a) + .02 * rng.random(); L.append(loc([root, root + (np.sin(a) * .022, -.026 * np.cos(a), -.020), root + (np.sin(a) * .030, -.030 * np.cos(a), -.03 - l * .5), root + (np.sin(a) * .018, -.016 * np.cos(a), -.03 - l)], .0145, 8, 6, .30, 200 + i))
beard_ = sum(len(g.v) for g in L[-13:])
mg = join(*L); f.hold(mg, "head"); cg = join(*cuffs); f.hold(cg, "head")
both = join(mg, cg); f.hold(both, "head"); swing(f, "mane", both, c[2] + .02, c[2] - .30, [45, 95, 135, 180, -135, -95, -45], 2, "head", stiff=.16, drag=.05, radius=.045, center=(0, c[1], 0), blend=.6); mg.w = both.w[:len(mg.v)]; mg.w[-beard_:] = 0; mg.w[-beard_:, f.at('head')] = 1; cg.w = both.w[len(mg.v):]
f.add("mane", mg, painter(0x2a1208, 0x8a4a18, tip=0xe09a34, tips=(.62, 1.), shine=.5, relief=.002), share=("mane", .3, .5), kind=(0, 0, 1, 0)); f.add("cuffs", cg, metal(gold, .16), share=GOLD, sharp=35)
# Crown, sitting crooked.
tilt = euler(x=-10, y=-15); base = put((-.012, .004, .112)); n = 20; a = np.linspace(0, 2 * np.pi, n * 2 + 1)[:-1]; pk = np.where(np.arange(n * 2) % 5 == 0, 1., 0.); up = .044 + .046 * np.where(np.arange(40) % 8 == 0, 1., np.where(np.arange(40) % 8 == 4, .55, 0.)) + .010 * np.cos(np.arange(40) * np.pi / 4); R0 = .078
v0 = np.stack([np.sin(a) * R0, np.cos(a) * R0, 0 * a], 1); v1 = np.stack([np.sin(a) * R0 * 1.08, np.cos(a) * R0 * 1.08, 0 * a + .030], 1); v2 = np.stack([np.sin(a) * R0 * 1.24, np.cos(a) * R0 * 1.24, up], 1); m_ = 40; cf = [(k * m_ + i, k * m_ + (i + 1) % m_, (k + 1) * m_ + (i + 1) % m_, (k + 1) * m_ + i) for k in range(2) for i in range(m_)]; crown = Geo(np.concatenate([v0, v1, v2]), cf); crown.flip() if (crown.normals() * crown.v * (1, 1, 0)).sum(1).mean() < 0 else None; crown = shell(crown, .006); crown.a = {}; balls = [lathe([(np.sin(q) * .0105, -np.cos(q) * .0105) for q in np.linspace(.01, np.pi - .01, 6)], 8, v2[i] + (0, 0, .006)) for i in range(0, 40, 8)]; rim_ = [tube(np.stack([np.sin(a) * R0 * k, np.cos(a) * R0 * k, 0 * a + z], 1), .0052, 6, closed=True) for k, z in ((1.02, .002), (1.09, .030))]
cr = join(crown, *balls, *rim_).turn(tilt).shift(*base); f.add("crown", f.hold(cr, "head"), metal(gold, .14), share=GOLD, sharp=35, tris=1300); jew = [lathe([(0, .008), (.008, .005), (.011, 0), (.009, -.003)], 8, np.array([np.sin(b) * R0 * 1.08, np.cos(b) * R0 * 1.08, .016]), (np.sin(b), np.cos(b), .15)) for b in np.linspace(0, 2 * np.pi, 9)[:-1]]; f.add("jewels", f.hold(join(*jew).turn(tilt).shift(*base), "head"), lambda t: (t.fill(0xd4143a, .08), t.light(0xff1f4a, .35, 1.)), share=("jewel", .03, .03)); capg = lathe([(R0 * .99, .012), (R0 * 1.0, .040), (R0 * .72, .060), (0, .066)], 20, (0, 0, 0)); capg.turn(tilt).shift(*base); f.add("velvet", f.hold(capg, "head"), plain(purple, .7), share=("velvet", .04, .04), kind=(0, 1, 0, 0))

# Satin trunks and the belt.
tr = trousers(f, pel + .115, knee + .02, lambda d: .010 + .052 * ss(d, .05, 1.), extra=1.05, frames=34, bend=.6); f.layer(tr)
def satin(t):
    p = t.p; t.fill(purple, .28); t.shade(.70 + .55 * fbm(p, 7, 3)); weave(t, .0014, .00003); creases(t, .0026, 8, (1, 1, .5), 3)
    for X, s in (("L", 1), ("R", -1)): x, y = limb_xy(f, f"thigh.{X}", p); on = p[:, 0] * s > 0; m = on * (np.abs(x - .135) < .030) * (p[:, 2] < pel + .03); t.fill(gold, .3, .7, where=m); t.fill(deep, .3, where=on * (np.abs(np.abs(x - .135) - .036) < .004))
    hem_ = p[:, 2] < knee + .062; t.fill(gold, .3, .7, where=hem_ * (p[:, 2] > knee + .046)); 
f.add("trunks", tr, satin, high=tr.subdivide(), tris=2300, kind=(0, .7, 0, 0), density=.85, uv="limbs", double=True); f.lining = [0x170730, 0]
W = pel + .085; g = f.band("torso", (W - .048 - pel) / (neck - pel), (W + .052 - pel) / (neck - pel), np.array([.012, .015, .016, .014]), 3, 44, soft=5); f.wear(g); f.layer(g); f.add("belt", shell(g, .008), lambda t: (t.fill(0x1a0d12, .45), t.shade(.8 + .3 * fbm(t.p, 40, 3)), t.fill(gold, .2, 1, where=np.abs(np.abs(t.a["pv"] - .5) - .44) < .03), t.h.__iadd__(.001 * cells(t.p, 180)[0])), density=.9)
tb = (W - pel) / (neck - pel)
for i, (tu, R) in enumerate(((0, .078), (.105, .046), (-.105, .046), (.195, .040), (-.195, .040))):
    q = f.spot("torso", np.array([tb]), tu, .013)[0]; n_ = unit(q - (f.limb("torso")[0] + (f.limb("torso")[1] - f.limb("torso")[0]) * tb)); d = lathe([(0, .012), (R * .55, .012), (R * .60, .016), (R * .70, .016), (R * .74, .010), (R * .94, .009), (R, .004), (R, -.008)], 30, q, n_)
    def plate(t, q=q, n_=n_, R=R, i=i):
        Fm = np.cross((0, 0, 1), n_); Fm = unit(Fm); d = t.p - q; x, z = d @ Fm / R, d[:, 2] / R; r = np.hypot(x, z); a = np.arctan2(z, x); t.fill(gold, .18, 1); ray = (r > .76) * (r < .92) * (np.abs(((a * (14 if i else 24) / (2 * np.pi)) % 1) - .5) < .30); t.h += .0018 * ray; t.shade(1 - .3 * (r > .76) * (r < .92) * (1 - ray)); t.fill(purple if i == 0 else red, .2, 0, where=(r < .55)); t.shade(.85 + .2 * fbm(t.p, 60, 3))
        if i == 0: m = np.hypot(x, (z + .13) * 1.15) < .21; 
        else: m = np.hypot(x, z) < .0
        if i == 0:
            for k in (-1.5, -.5, .5, 1.5): m = m | (np.hypot((x - k * .165) * 1.25, (z - .17 + .045 * (abs(k) - .5) * 1.6)) < .098)
        else: m = (np.abs(x) + np.abs(z) < .34)
        t.fill(gold, .16, 1, where=m); t.h += .0025 * m
    f.add(f"plate{i}", f.hold(d, "pelvis", .8), plate, density=1.5 if i == 0 else 1.1, sharp=40)

# Royal cape: velvet out, gold in, ermine at the neck and hem.
cn = np.array([0, J["neck"][1] + .012, 0]); top = neck - .012
def lay(u, v): th = np.radians(74 + 212 * u); s, k = np.sin(th), np.cos(th); wide = 1 + .42 * v ** .8; rx = .205 * wide + .026 * np.sin(u * 2 * np.pi * 6.5) * ss(v, .1, .8); ry = (.120 + .22 * v ** .9) + .026 * np.sin(u * 2 * np.pi * 6.5) * ss(v, .1, .8); z = top - .070 * np.abs(s) ** 2.5 - (top - .070 - .20) * v * (1 + .0 * s); return np.stack([rx * s, cn[1] - ry * k, z], 1)
cape = patch(lay, 46, 16); cape.flip() if (cape.normals() * (cape.v - (0, cn[1], 0)) * (1, 1, 0)).sum(1).mean() < 0 else None; f.hold(cape, "chest"); swing(f, "cape", cape, top - .10, .22, [88, 118, 150, 180, -150, -118, -88], 4, "chest", stiff=.07, drag=.04, radius=.03, center=(0, cn[1], 0), blend=.6)
def royal(t): u, v = t.a["pu"], t.a["pv"]; t.fill(purple, .75); t.shade(.55 + .55 * (.5 + .5 * np.sin(u * 2 * np.pi * 6.5)) + .15 * fbm(t.p, 8, 3)); q = np.stack([u * 9, v * 9], 1); k = q - np.floor(q) - .5; dia = np.abs(k[:, 0]) + np.abs(k[:, 1]) * .8 < .15; t.fill(gold, .3, .8, where=dia * (v < .86)); e = v > .885; t.fill(0xf4efe2, .9, where=e); t.h += .003 * e * fbm(t.p, 60, 3); s_ = np.stack([u * 22 + .5 * (np.floor((v - .885) * 26) % 2), (v - .885) * 26], 1); j = s_ - np.floor(s_) - .5; t.fill(0x120d10, .9, where=e * (np.hypot(j[:, 0] * 2.2, j[:, 1]) < .30)); t.fill(gold, .3, .8, where=np.abs(v - .880) < .007)
f.add("cape", cape, royal, high=cape.subdivide(), kind=(0, 1, 0, 0), density=.85, uv="own", double=True, tris=1500)
th = np.radians(np.linspace(38, 322, 40)); col = np.stack([.190 * np.sin(th) * (1 - .12 * np.cos(th)), cn[1] - .112 * np.cos(th) + .004, top + .012 - .050 * np.abs(np.sin(th)) ** 2 - .065 * ss(np.cos(th), .3, .8)], 1); eg = tube(col, .040 * (.55 + .45 * ss(np.minimum(np.arange(40), 39 - np.arange(40)), 0, 5)), 11, up=np.tile((0, 0, 1.), (40, 1))); eg.v += eg.normals() * (.012 * (fbm(eg.v, 40, 2, 5) - .5))[:, None]; f.hold(eg, "chest", .75)
def ermine(t): fur(t, 0xfbf7ee, 0xd8cfc0, k=130, depth=.002); s_ = np.stack([t.a["t"] * 24 + .5 * (np.floor(t.a["around"] * 5) % 2), t.a["around"] * 5], 1); j = s_ - np.floor(s_) - .5; t.fill(0x120d10, .9, where=(np.hypot(j[:, 0] * 2.0, j[:, 1]) < .24))
f.add("ermine", eg, ermine, kind=(0, 1, 0, 0), density=.9, uv="own")
# Cuban link and a paw medallion.
pts = [(-.150, -.02, neck - .045), (-.115, -.12, neck - .115), (-.055, -.16, neck - .215), (0, -.17, neck - .250), (.055, -.16, neck - .215), (.115, -.12, neck - .115), (.150, -.02, neck - .045)]; f.add("cuban", f.wear(chain_on(f, pts, (.0235, .0170), .0046, 44, .009, 5, 8)), metal(gold, .15), share=GOLD, tris=2400, sharp=30); q, n_, _ = f.nearest(np.array([0, -.5, neck - .300])); med = lathe([(0, .010), (.034, .010), (.037, .014), (.044, .014), (.047, .008), (.047, 0)], 26, q + n_ * .006, n_)
def paw(t): d = t.p - q; x, z = d[:, 0] / .034, d[:, 2] / .034; m = np.hypot(x, (z + .28) * 1.15) < .42; [m.__ior__(np.hypot((x - k * .34) * 1.2, z - .38 + .10 * (abs(k) - .5) * 1.6) < .21) for k in (-1.5, -.5, .5, 1.5)]; t.fill(gold, .16, 1); t.fill(purple, .2, 0, where=(np.hypot(x, z) < .98)); t.fill(gold, .14, 1, where=m); t.h += .003 * m
f.add("medal", f.wear(med), paw, density=1.6, sharp=40)
for X in "LR": g = f.band(f"shin.{X}", .80, .93, .010, 2, 20, soft=2); f.wear(g); f.add(f"anklet.{X}", shell(g, .005), metal(gold, .18), share=GOLD); g = f.band(f"arm.{X}", .44, .56, .007, 2, 22, soft=2); f.wear(g); f.add(f"armlet.{X}", shell(g, .005), metal(gold, .18), share=GOLD)
tail(f, lambda t: fur(t, tan, dark, k=120), .021, tuft=(0x2a1208, 0x8a4a18))
f.pose = dict(thigh=.125, shin=.085); f.tall = 2.04
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
