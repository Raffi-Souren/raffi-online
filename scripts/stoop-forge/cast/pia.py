"""3 Pia West, Pointe: a street ballerina in a shredded tutu, ribbons to the knee, spikes on her wrists."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from kit import *; from tailor import *; from hair import *; from noise import *; from wardrobe import *
import atlas, face

f = Fighter(3, "Pia", dict(gender=0, muscle=.92, weight=.36, height=.6, ideal=1., race=(.9, 0, .1)), {
    "head/head-oval": .5, "chin/chin-triangle": .3, "cheek/*-cheek-bones-incr": .7, "eyes/*-eye-scale-incr": .6, "eyes/*-eye-corner2-up": .5, "nose/nose-width2-decr": .25, "mouth/mouth-lowerlip-volume-incr": .5, "mouth/mouth-upperlip-volume-incr": .5, "torso/measure-bust-circ-decr": .5,
    "legs/*-upperleg-muscle-incr": .55, "legs/*-lowerleg-muscle-incr": .5, "legs/measure-upperleg-height-incr": .45, "legs/measure-lowerleg-height-incr": .45, "arms/*-upperarm-shoulder-muscle-incr": .35, "hands/*-hand-scale-incr": .45, "neck/neck-scale-vert-incr": .4,
    "expression/units/caucasian/eyebrows-right-extern-up": .6, "expression/units/caucasian/mouth-corner-puller": .25})
J = f.joint; ink, violet, magenta, gold, cyan, lilac = 0x0d0b14, 0x5a22d6, 0xe3188c, 0xe0a63c, 0x3fd2f2, 0xc6a3ff
H = face.Head(f); E = H.eye; neck = J["neck"][2]; pel = J["pelvis"][2]; knee = J["knee.L"][2]; GOLD = ("gold", .05, .05); print("height", f.h.height)
W = pel + .075

for X in "LR":
    up, sole = shoe(f, X, height=.125, bulk=.98, sole=.03, pointed=.6); f.layer(up)
    def satin(t): l, h, s = t.a["l"], t.a["h"], t.a["s"]; t.fill(magenta, .3); t.shade(.75 + .5 * fbm(t.p, 16, 3)); box_ = ss(l, .80, .83); t.fill(ink, .35, where=box_); t.h += .001 * box_; t.fill(violet, .3, where=(np.abs(((l - .2) * 1.2 + h * 5) % .3 - .12) < .035) * (l > .2) * (l < .62) * (h < .075) * (np.abs(s) > .35)); t.fill(ink, .5, where=(np.abs(s) < .3) * (l > .3) * (l < .62) * (h > .03)); t.fill(gold, .25, .9, where=ss(h, .072, .075)); t.fill(lilac, .3, where=(np.abs(h - .008) < .003))
    f.add(f"shoe.{X}", up, satin, high=up, tris=800, uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"sole.{X}", sole, lambda t: (t.fill(0xf4efff, .4), t.fill(violet, .3, where=t.a["h"] < -.02), t.light(0x7a3cff, .8, (np.abs(t.a["h"] + .010) < .0045) * 1.), t.fill(lilac, .3, where=np.abs(t.a["h"] + .010) < .0045)), high=sole, tris=320, density=.75)
    a, b, _ = f.limb(f"shin.{X}"); bands = []
    for s in (1, -1):
        t = np.linspace(0, 1, 46); turn_ = s * (.0 + 1.5 * t); P = f.spot(f"shin.{X}", .93 - .86 * t, turn_, .0035); bands.append(f.strap(P, .017, .0028, .0035 + (.0022 if s > 0 else 0), step=.018, smooth=1))
    f.add(f"ribbon.{X}", f.wear(join(*bands)), plain(magenta, .32, .3), share=("ribbon", .06, .06), kind=(0, .7, 0, 0)); top = f.spot(f"shin.{X}", np.array([.07]), 0., .008)[0]; out = unit(top - (a + (b - a) * .07))
    bow = [tube(curve([top + out * .004, top + out * .012 + (s * .026, 0, .020), top + out * .014 + (s * .046, 0, .006), top + out * .010 + (s * .024, 0, -.006), top + out * .004], 9, closed=False), .0075, 6, .32) for s in (1, -1)] + [f.strap([top + out * .008, top + out * .012 + (s * .018, 0, -.035), top + out * .010 + (s * .030, 0, -.085)], .014, .0028, project=False, normals=out) for s in (1, -1)]
    for g in bow: g.a = {}; g.uv = None
    f.add(f"bow.{X}", f.hold(join(*bow), f"shin.{X}"), plain(magenta, .32, .3), share=("ribbon", .06, .06), kind=(0, .7, 0, 0))

# Cropped iridescent jacket, sleeveless, with a tall split collar.
hem = pel + .245
vest_in = lambda p, s: np.minimum(np.minimum(armhole(f, p, .012, 1.0), np.where(p[:, 1] < J["neck"][1], np.interp(np.abs(p[:, 0]), [0, .02, .06, .1], [neck - .13, neck - .10, neck + .0, neck + .06]), neck + .02) - p[:, 2]), p[:, 2] - hem - .035 * ss(np.abs(p[:, 0]), .10, .0) * (p[:, 1] < 0))
vest = fit(f, vest_in, .009, 7, 1, flat=4); f.layer(vest)
def holo(t):
    p = t.p; k = .5 + .5 * np.sin(p[:, 2] * 26 + 5 * t.n[:, 0] + 3 * t.n[:, 1] + 4 * fbm(p, 5, 3)); k2 = .5 + .5 * np.sin(p[:, 0] * 22 + 6 * t.n[:, 2] + 5 * fbm(p, 6, 3, 8)); a, b, c = (atlas.hexed(x) for x in (0x5b2be0, 0xe32fae, 0x36c8ee)); t.rgb[:] = mix(mix(a, b, k), c, .75 * ss(k2, .45, 1)); t.rough[:] = .2; t.metal[:] = .55; creases(t, .0022, 9, (1, 1, .5), 5); fr = p[:, 1] < J["neck"][1]; z = np.abs(p[:, 0]) < .0045; t.fill(gold, .25, 1, where=z * fr); t.h += .0014 * (z * fr) * ((p[:, 2] / .006) % 1 > .5)
    seam_ = np.abs(np.abs(p[:, 0]) - .062 - .10 * (neck - .12 - p[:, 2]) ** 2 * 4); t.h -= .0012 * np.exp(-(seam_ / .0018) ** 2); t.shade(1 - .4 * np.exp(-(seam_ / .0022) ** 2)); b_ = ~fr; u, v = p[:, 0] / .10, (p[:, 2] - neck + .15) / .10; star = np.abs(np.arctan2(u, v)); r = np.hypot(u, v); five = np.cos(np.arccos(np.clip(np.sin(5 * np.arctan2(u, v) + np.pi / 2), -1, 1)) / 5 * 1.0) ; m = b_ * (r * np.cos(((np.arctan2(u, v) / (2 * np.pi) * 5 + .5) % 1 - .5) * 2 * np.pi / 5 * 2.0) < .42) * (r < .95); t.fill(ink, .3, 0, where=m); t.h += .0007 * m
f.add("vest", vest, holo, high=vest, tris=2200, kind=(0, .4, 0, 0), density=1.15, double=True); f.lining = [0x1a1030, 0]; f.add("zip", trim(f, vest, .0036), metal(gold), share=GOLD)
def collar(u, v): th = (.075 + .85 * u) * 2 * np.pi; r = .062 + .016 * v; return np.stack([r * np.sin(th) * 1.05, J["neck"][1] + .004 - r * np.cos(th) * 1.08, neck - .018 + .052 * v * (1 - .1 * np.cos(th)) - .014 * np.cos(th) - .010 * np.abs(np.sin(th))], 1)
cg = patch(collar, 26, 4); cg.flip() if (cg.normals() * unit(cg.v - (0, J["neck"][1], neck))).sum(1).mean() < 0 else None; f.wear(cg); f.add("collar", shell(cg, .004), lambda t: (t.fill(ink, .4), t.fill(gold, .25, 1, where=t.a["pv"] > .86), t.fill(violet, .3, where=np.abs(t.a["pv"] - .45) < .1)), kind=(0, .4, 0, 0), density=.8)

# Tutu: five stiff, torn layers that legs can push out of the way.
rng = np.random.default_rng(3); c0 = np.array([0, J["pelvis"][1], pel + .035]); hips = f.band("torso", (pel + .035 - pel) / (neck - pel), (pel + .036 - pel) / (neck - pel), .004, 1, 60, soft=6).v[:60] - c0; ang = np.arctan2(hips[:, 0], -hips[:, 1]); o = np.argsort(ang); rad = lambda th: np.interp((th + np.pi) % (2 * np.pi) - np.pi, ang[o], np.linalg.norm(hips[o][:, :2], axis=1), period=2 * np.pi); layers = []
for k, (R, col, tip, lift) in enumerate(((.385, ink, violet, -.030), (.375, violet, magenta, -.008), (.345, magenta, lilac, .014), (.30, violet, cyan, .032), (.24, ink, magenta, .046))):
    n = 84; jag = rng.normal(0, .020, n); jag = .6 * jag + .4 * np.roll(jag, 1); short = .10 * ss(np.cos(np.arange(n) / n * 2 * np.pi - .5), .3, 1)
    def lay(u, v, k=k, R=R, lift=lift, jag=jag, short=short): th = u * 2 * np.pi; i = (u * n).astype(int) % n; r = rad(th) + (R + jag[i] - short[i] - rad(th)) * v; w = np.sin(th * (15 + k) + k * 1.3) * .020 * v + np.sin(th * 5 + k) * .012 * v; return c0 + np.stack([r * np.sin(th), -r * np.cos(th), lift * v + .018 * np.sin(np.pi * v * .8) + w - .03 * v ** 2], 1)
    g = patch(lay, n, 3, wrap_u=True); g.flip() if g.normals()[:, 2].mean() < 0 else None; layers.append((k, g, col, tip))
whole = spokes(f, "tutu", join(*[g for _, g, _, _ in layers]), c0, .15, .36, 8, stiff=.3, drag=.14); at = 0
for k, g, col, tip in layers:
    g.w = whole.w[at:at + len(g.v)]; at += len(g.v)
    def net(t, col=col, tip=tip): v = t.a["pv"]; t.rgb[:] = mix(atlas.hexed(col), atlas.hexed(tip), ss(v + .25 * (fbm(t.p, 40, 2) - .5), .3, 1)); q = t.p / .0052; hole = np.hypot(q[:, 0] % 1 - .5, q[:, 1] % 1 - .5) < .3; t.shade(1 - .3 * hole); t.h -= .0004 * hole; t.rough[:] = .55; t.shade(.55 + .45 * ss(v, 0, .5))
    f.add(f"tulle{k}", g, net, kind=(0, .9, 0, 0), density=.62, double="both", ao=False)
belt = f.band("torso", (W - .055 - pel) / (neck - pel), (W + .012 - pel) / (neck - pel), .006, 3, 40, soft=5); f.wear(belt); f.layer(belt); f.add("belt", shell(belt, .005), lambda t: (t.fill(ink, .3), t.fill(gold, .25, 1, where=(np.abs(t.a["pv"] - .5) > .40) | (np.hypot((t.a["pu"] * 34) % 1 - .5, (t.a["pv"] - .5) * 2.4) < .24))), density=.8)
back = f.nearest(np.array([0, .3, W - .02]))[0]; bow = [tube(curve([back, back + (s * .05, .035, .035), back + (s * .13, .030, .040), back + (s * .14, .022, -.012), back + (s * .06, .030, -.018), back], 12), .020, 7, .30) for s in (1, -1)] + [lathe([(0, .02), (.018, .014), (.022, 0), (.018, -.014), (0, -.02)], 10, back + (0, .03, 0))]
f.add("bow", f.hold(join(*bow), "pelvis"), plain(magenta, .32, .3), share=("ribbon", .06, .06), kind=(0, .7, 0, 0))
for s in (1, -1): g = tails(f, f"tail{s}", back + (s * .02, .035, -.01), (0, 1, .05), .058, .62, spread=s * .07, stiff=.06, drag=.03, taper=-.3, segments=4, n=10); f.add(f"tail{s}", g, lambda t: (t.fill(magenta, .32), t.fill(gold, .3, .8, where=(t.a["pu"] > .93) * (t.a["pu"] < .96)), t.shade(.7 + .4 * ridge(t.a["pv"] * 2))), kind=(0, .7, 0, 0), double="both")

# One painted body: skin, black legs with lit seams, lace gloves.
tone = 0x7d4a2c; knots = np.array([[s * .072, H.mid[1] + .030, E[2] + .100] for s in (1, -1)])
def body(t, *_):
    p = t.p; low = p[:, 2] < W + .0; t.fill(ink, .42, where=low); d = np.abs(np.abs(p[:, 0]) - .095); g1 = np.abs((p[:, 0] * 90 + p[:, 2] * 90) % 1 - .5) < .1; g2 = np.abs((p[:, 0] * 90 - p[:, 2] * 90) % 1 - .5) < .1; net = low * (np.abs((p[:, 2] - knee - .20) / .12) < 1) * (t.n[:, 1] < .3); t.fill(tone, .5, where=net * ~(g1 | g2) * .55); t.h += .0005 * net * (g1 | g2)
    for X, s in (("L", 1), ("R", -1)):
        a, b = J[f"hip.{X}"], J[f"ankle.{X}"]; q = p - a; ax = unit(b - a); r = q - ax * (q @ ax)[:, None]; side = (p[:, 0] * s > 0) * (r[:, 0] * s > 0) * low; w = np.abs(r[:, 1] + .006); t.fill(violet, .3, where=side * (w < .015)); t.light(0x7a3cff, .9, side * (np.abs(w - .015) < .0028)); t.fill(lilac, .3, where=side * (np.abs(w - .015) < .0028))
        u = reach(f, f"fore.{X}", p); on = (p[:, 0] * s > 0) * ss(u, .12, .125) * (1 - ss(reach(f, f"hand.{X}", p), .95, .97)); c, e, _ = cells(np.stack([p[:, 0], p[:, 1], p[:, 2]], 1), 115, 3); t.fill(ink, .55, where=on * np.clip(1 - .75 * (c < .30), 0, 1)); t.h += .0006 * on * (c > .3); t.fill(gold, .3, .8, where=(p[:, 0] * s > 0) * (np.abs(u - .125) < .008))
line = ([0, 25, 45, 60, 72, 82, 95, 125, 180], [.054, .053, .046, .034, .014, .0, .012, -.045, -.055])
sk = face.skin(f, tone, 0x40210f, lips=(0x8f1f52, .22, .9), brow=dict(color=0x0b0706, thick=.0052, arch=.0095, low=.0185, angry=.002, strength=1.), liner=(0x07050a, .0026, True), shadow=(0x7a2be8, .95), scalp=dict(color=0x0b0806, front=.052, temple=.042, back=-.05), extra=body)
skin_left(f, "skin", [vest_in], sk, 1.35, 6400)
for X in "LR": face.eyeball(f, X, 0x3a1d0c)
gems = []
for s in (1, -1):
    for dx, dz, r in ((.0, -.0175, .0026), (.009, -.0165, .0021), (.0165, -.0125, .0017), (-.008, -.0165, .0018)): q, n, _ = f.nearest(np.array([s * (E[0] + dx), E[1] - .03, E[2] + dz])); gems.append(lathe([(0, r * .8), (r * .7, r * .55), (r, 0)], 6, q, n))
    ear = f.nearest(np.array([s * .1, H.mid[1] + .004, E[2] - .036]))[0]; gems.append(tube([ear + (s * .006, 0, -.034) + .033 * np.array([0, np.cos(a), np.sin(a)]) for a in np.linspace(0, 6.283, 19)[:-1]], .0034, 6, closed=True))
for g in gems: g.a = {}; g.uv = None
f.add("gems", f.hold(join(*gems), "head"), metal(gold, .16), share=GOLD); spikes = []
for X in "LR":
    c = f.band(f"fore.{X}", .72, .92, .006, 3, 20, soft=3); f.wear(c); f.add(f"cuff.{X}", shell(c, .005), lambda t: (t.fill(ink, .32), t.h.__iadd__(.0003 * cells(t.p, 300)[0]), t.fill(gold, .25, 1, where=np.abs(t.a["pv"] - .5) > .42)), density=.8)
    for a in (.765, .875):
        for k in range(8): q = f.spot(f"fore.{X}", np.array([a]), (k + (a > .8) * .5) / 8, .009)[0]; i, j, _ = f.limb(f"fore.{X}"); n = unit(q - (i + (j - i) * a)); spikes.append(f.hold(lathe([(.0075, -.004), (.0068, .002), (.0005, .024)], 6, q, n), f"fore.{X}"))
for g in spikes: g.a = {}; g.uv = None
f.add("spikes", join(*spikes), metal(gold, .18), share=GOLD)

# Two puffs, a clean part, gold at the roots.
f.add("pulled", f.hold(pulled(f, line, knots, 150, .0082, .0035, wave=.004), "head"), painter(0x070404, 0x2e1c14, shine=.42), share=("hair", .3, .36), kind=(0, 0, 1, 0), sharp=70, double=True); curls = painter(0x080504, 0x3a2417, shine=.55)
for s, k in zip((1, -1), knots):
    d = unit(np.array([s * .72, .22, .66])); at = k + d * .078; g = puff(f, at, .083, 78, 3 + s); f.add(f"puff{s}", f.hold(g, "head"), curls, share=("hair", .3, .36), kind=(0, 0, 1, 0)); f.add(f"ring{s}", f.hold(lathe([(.034, -.010), (.040, -.010), (.043, 0), (.040, .010), (.034, .010)], 18, k + d * .010, d), "head"), metal(gold, .18), share=GOLD)
f.pose = dict(thigh=.075, shin=.05); f.tall = 2.0
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
