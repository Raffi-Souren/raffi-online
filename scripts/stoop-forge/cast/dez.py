"""4 Dez Cole, Checkmate: silk durag, a floor-length coat lined like a chessboard, a king on a gold rope."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from kit import *; from tailor import *; from hair import *; from noise import *; from wardrobe import *
import atlas, face

f = Fighter(4, "Dez", dict(gender=1, muscle=1., weight=.62, height=.66, ideal=.9, race=(1, 0, 0)), {
    "head/head-square": .3, "chin/chin-bones-incr": .5, "chin/chin-width-incr": .3, "cheek/*-cheek-bones-incr": .5, "nose/nose-width2-incr": .3, "eyebrows/eyebrows-angle-down": .5, "eyebrows/eyebrows-trans-down": .4, "mouth/mouth-lowerlip-volume-incr": .3, "neck/neck-scale-horiz-incr": .8, "neck/neck-scale-depth-incr": .6,
    "torso/torso-vshape-incr": .7, "torso/torso-muscle-pectoral-incr": .7, "arms/*-upperarm-shoulder-muscle-incr": .8, "arms/*-upperarm-muscle-incr": .5, "hands/*-hand-scale-incr": .9, "expression/units/caucasian/eyebrows-left-extern-up": .5, "expression/units/caucasian/mouth-corner-puller": .2})
J = f.joint; ink, emerald, deep, ivory, gold = 0x0c0c10, 0x0b7a4b, 0x04301f, 0xece2cc, 0xe0a63c; H = face.Head(f); E = H.eye; neck = J["neck"][2]; pel = J["pelvis"][2]; GOLD = ("gold", .05, .05); print("height", f.h.height)

legs = trousers(f, pel + .10, .085, lambda d: .010 + .040 * ss(d, .08, .8), extra=1.08, frames=36, bend=.8); f.layer(legs)
def suit(t):
    p = t.p; t.fill(0x15151b, .62); t.shade(.8 + .45 * fbm(p, 8, 3)); weave(t, .0022, .00007); creases(t, .0013, 9, (1, 1, .3), 6)
    for X, s in (("L", 1), ("R", -1)):
        z = p[:, 2:3]; h, k, a = J[f"hip.{X}"], J[f"knee.{X}"], J[f"ankle.{X}"]; c = np.where(z > k[2], h + (k - h) * (h[2] - z) / (h[2] - k[2]), k + (a - k) * (k[2] - z) / (k[2] - a[2])); d = p - c; on = p[:, 0] * s > 0; w = np.arctan2(d[:, 1], d[:, 0] * s) * np.hypot(d[:, 0], d[:, 1]); side = on * (d[:, 0] * s > 0) * (np.abs(w) < .032) * (p[:, 2] < pel); chk = (np.floor(w / .016) + np.floor(p[:, 2] / .016)) % 2; t.fill(ivory, .55, where=side * chk); t.fill(gold, .3, .8, where=on * (d[:, 0] * s > 0) * (np.abs(np.abs(w) - .034) < .002) * (p[:, 2] < pel)); crease_ = np.exp(-(np.arctan2(d[:, 0] * s, -d[:, 1]) * 12) ** 2) * (d[:, 1] < 0); t.h += .0018 * crease_ * on; t.shade(1 + .35 * crease_ * on)
f.add("trousers", legs, suit, high=legs.subdivide(), tris=2600, kind=(0, .6, 0, 0), density=.8, uv="limbs")
for X in "LR":
    up, sole = shoe(f, X, height=.115, bulk=1.12, sole=.026, pointed=.5)
    f.add(f"shoe.{X}", up, lambda t: (t.fill(ink, .16), t.fill(ivory, .2, where=np.clip(ss(t.a["l"], .30, .31) * (1 - ss(t.a["l"], .66, .67)) + 0, 0, 1) * (t.a["h"] > .014)), t.h.__iadd__(-.001 * (np.abs(t.a["l"] - .665) < .006)), t.fill(gold, .2, 1, where=(np.abs(t.a["l"] - .5) < .035) * (np.abs(t.a["s"]) < .34) * (t.a["h"] > .03))), high=up, tris=700, uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"sole.{X}", sole, lambda t: (t.fill(ink, .4), t.fill(gold, .3, .9, where=np.abs(t.a["h"] + .004) < .003)), high=sole, tris=280, density=.7); f.layer(up)

# Emerald waistcoat, cut low; a king on a rope.
low = pel + .055
def waist_in(p, s): deepv = np.where(p[:, 1] < J["neck"][1] - .01, np.interp(np.abs(p[:, 0]), [0, .02, .10, .14], [neck - .30, neck - .27, neck - .04, neck + .05]), neck - .01); return np.minimum(np.minimum(np.minimum(armhole(f, p, -.045, 1.2), (.132 - np.abs(p[:, 0]) + .10 * ss(p[:, 2], neck - .12, neck - .28))), deepv - p[:, 2]), p[:, 2] - low - .05 * np.abs(np.abs(p[:, 0]) - .06) / .06 * (p[:, 1] < 0))
wc = fit(f, waist_in, .011, 9, 1, flat=6); f.layer(wc)
def silk(t):
    p = t.p; t.fill(emerald, .34); t.fill(deep, where=.55 * ss(fbm(p, 7, 3), .4, .75)); u, v = p[:, 0] / .030, p[:, 2] / .030; r = np.hypot(u % 1 - .5, v % 1 - .5); leaf = np.abs(np.sin(4 * np.arctan2(v % 1 - .5, u % 1 - .5))) * .32; m = (r < leaf) + (np.abs(r - .44) < .025); t.fill(0x12a566, .28, .3, where=.7 * m); t.h += .0003 * m; creases(t, .0014, 8, (1, 1, .5), 5); fr = p[:, 1] < J["neck"][1] - .02; t.h += .0014 * ss(p[:, 0], .0, .0015) * fr; t.shade(1 - .5 * np.exp(-(p[:, 0] / .002) ** 2) * fr); wt = fr * (np.abs(p[:, 2] - low - .11 - .2 * np.abs(p[:, 0])) < .006) * (np.abs(np.abs(p[:, 0]) - .085) < .032); t.fill(ink, .3, where=wt); t.h += .0012 * wt; t.fill(ink, .5, where=(~fr) * (p[:, 1] > .0))
f.add("waistcoat", wc, silk, high=wc, tris=1900, kind=(0, .7, 0, 0), density=1.1); f.add("edge", trim(f, wc, .0036), metal(gold), share=GOLD); btn = []
for z in np.linspace(low + .06, neck - .335, 4): q, n, _ = f.nearest(np.array([.014, -.4, z])); btn.append(lathe([(0, .0055), (.004, .005), (.0072, .0042), (.0085, .001), (.0085, -.002)], 10, q, n))
f.add("buttons", f.wear(join(*btn)), metal(gold), share=GOLD)
tone = 0x5f3822
sk = face.skin(f, tone, 0x2a140a, lips=(0x5e2f28, .4, .7), brow=dict(color=0x070404, low=.0195, thick=.0072, arch=.006, angry=.006, strength=1.), beard=dict(color=0x060403, density=1., side=70, cheek=(-.030, -.056), line=.002, fade=.1, neck=-.133), scalp=dict(color=0x060403, front=.05, temple=.04))
def gloved(t, *_): pass
bare(f, "skin", lambda c, s: (s("head", "neck") > .5) | ((c[:, 1] < .03) & (c[:, 2] > neck - .33) & (np.abs(c[:, 0]) < .15) & (s("chest", "waist", "shoulder.L", "shoulder.R", "neck") > .5)), sk, 1.5, 3600)
def leather(t):
    p = t.p; t.fill(ink, .3); t.h += .00025 * cells(p, 330)[0]; t.shade(.8 + .5 * fbm(p, 20, 3))
    for X in "LR": s = reach(f, f"fore.{X}", p); near = (p[:, 0] > 0) == (X == "L"); t.fill(gold, .25, .9, where=near * (np.abs(s - .80) < .012)); t.fill(emerald, .4, where=near * (np.abs(s - .84) < .012))
bare(f, "gloves", lambda c, s: (s(*both_sides("hand")) > .5) | ((s(*both_sides("fore")) > .5) & (np.maximum(reach(f, "fore.L", c) * (c[:, 0] > 0), reach(f, "fore.R", c) * (c[:, 0] < 0)) > .76)), leather, 1., 1900, uv="smart", kind=(0, .2, 0, 0)); rooks = []
for X in "LR":
    h = f.hand[X]
    for k in range(2, 6): j = h["joint"][k][0]; r = 1.15 if k in (3, 4) else 1.; q = j + h["out"] * .0095 - h["palm"] * .0055; n = unit(h["out"] * .8 - h["palm"] * .6); body_ = lathe([(0, -.005), (.0105 * r, -.005), (.0105 * r, 0), (.0068 * r, .004), (.0062 * r, .012), (.0092 * r, .014), (.0092 * r, .0205), (.0062 * r, .0205), (.0062 * r, .017), (0, .017)], 12, q, n); rooks.append(f.hold(body_, f"hand.{X}"))
for g in rooks: g.a = {}; g.uv = None
f.add("rooks", join(*rooks), metal(gold, .18), share=GOLD, sharp=30)
for X in "LR": face.eyeball(f, X, 0x2c160a)

# The coat.
hem = .17; gap = lambda z: np.interp(z, [.1, 1.0, 1.2, neck - .12, neck - .02, neck + .1], [.10, .115, .125, .125, .10, .07])
coat_ = coat(f, 1.10, hem, sleeve=1.80, gap=gap, flare=1.45, ease=lambda v: .018 + .016 * ss(v[:, 2], 1.15, 1.45), solids=[legs, wc], shrink=-.05, frames=40, rings=10, belted=False, bend=1.2, mass=.5); f.layer(coat_); ax0, ax1 = np.array([0, .01, 1.1]), np.array([0, .01, 1.5])
def wool(t):
    p = t.p; arm = t.a["arm"]; t.fill(0x0b0b10, .62); t.shade(.75 + .55 * fbm(p, 6, 3)); weave(t, .0026, .0001, .5); creases(t, .002, 6, (1, 1, .3), 5)
    for X in "LR": folds(t, J[f"shoulder.{X}"], J[f"elbow.{X}"], np.linalg.norm(J[f"elbow.{X}"] - J[f"shoulder.{X}"]), .10, 5, .0032, 9, where=(arm > .4) * 1.)
    lo = p[:, 2] - hem; th = np.arctan2(p[:, 0], -p[:, 1]); b = (lo < .125) * (arm < .3); c = (np.floor(th * .30 / .0415) + np.floor(lo / .0415)) % 2; t.fill(ivory, .55, where=b * c); t.fill(ink, .5, where=b * (1 - c)); t.fill(gold, .28, .9, where=(np.abs(lo - .129) < .0045) * (arm < .3)); bk = (t.n[:, 1] > .1) * (arm < .5); print_on(t, art("dez-back.png"), .5 - p[:, 0] / .30, (neck - .07 - p[:, 2]) / .30, bk, .3, .8, .0009); vent = np.abs(p[:, 0]) < .0022; t.h -= .002 * vent * (p[:, 1] > 0) * (p[:, 2] < 1.); t.shade(1 - .5 * vent * (p[:, 1] > 0) * (p[:, 2] < 1.))
f.add("coat", coat_, wool, high=coat_.subdivide(), kind=(0, .8, 0, 0), density=.95, uv="limbs", tris=4400, double=True); f.lining = [0xe6dbc2, 9]
line, N, inward = opening(coat_, hem); width = np.interp(line[:, 2], [hem, .9, 1.1, 1.25, neck - .10, neck, neck + .04], [.022, .024, .035, .068, .072, .046, .040]); lap, lay = facing(line, N, -inward if False else inward, width, .007, .014); f.wear(lap, source=coat_); f.layer(lap)
f.add("lapel", lap, lambda t: (t.fill(deep, .42), t.fill(emerald, .36, where=.8 * fbm(t.p, 60, 3)), t.h.__iadd__(.0005 * fbm(t.p, 300, 2))), high=lap.subdivide(), uv="own", kind=(0, 1, 0, 0), density=.8); f.add("piping", f.wear(tube(np.array([lay(np.array([u]), np.array([1.]))[0] for u in np.linspace(0, 1, len(line))]), .0042, 5), source=coat_), metal(gold), share=GOLD)
for X, c in cuffs(f, coat_, .085, puff=.008).items(): f.add(f"cuff.{X}", shell(c, .004), lambda t: (t.fill(ink, .5), t.fill(ivory, .5, where=((np.floor(t.a["pu"] * 14) + np.floor(t.a["pv"] * 3)) % 2) * 1.), t.fill(gold, .28, .9, where=(t.a["pv"] < .05) | (t.a["pv"] > .95)), t.fill(0x040405, where=t.a["inner"])), kind=(0, .6, 0, 0), density=.8)

# Rope chain and king.
pts = [(-.085, -.02, neck - .02), (-.085, -.10, neck - .075), (-.055, -.17, neck - .18), (0, -.19, neck - .245), (.055, -.17, neck - .18), (.085, -.10, neck - .075), (.085, -.02, neck - .02)]; q = [f.nearest(p, [0]) for p in curve(pts, 22)]; rp = rope([a + b * .011 for a, b, _ in q], .0082); f.add("rope", f.wear(rp), metal(gold, .18), share=GOLD, tris=2600)
c, n, _ = f.nearest(np.array([0, -.4, neck - .262]), [0]); up_ = unit(np.array([0, 0, 1.]) - n * n[2]); base = c + n * .020 - up_ * .118; king = join(lathe([(0, 0), (.030, 0), (.030, .008), (.024, .013), (.026, .018), (.017, .028), (.0115, .050), (.0105, .070), (.0165, .075), (.0165, .080), (.0125, .083), (.020, .100), (.0165, .106), (0, .110)], 20, base, up_), box((.0075, .006, .026), .2, base + up_ * .119, frame_to(up_)), box((.020, .006, .0075), .2, base + up_ * .122)); f.chain("king", [base + up_ * .14, base + up_ * .01], "chest", .12, .06, .02, 1.4); f.hang(king, "king", 1.); f.add("king", king, metal(gold, .16), share=GOLD, sharp=35)

# Durag: a tight silk cap, a seam, a wrapped band and two long tails.
line_ = ([0, 30, 55, 75, 90, 110, 140, 180], [.043, .042, .038, .026, .020, -.004, -.055, -.075]); cap_in = lambda p, s: np.minimum((H.high(p) - np.interp(H.turn(p), *line_)) * H.unit, (s("head", "neck") - .5) * .05); cap = fit(f, cap_in, .0085, 7, 1, flat=3)
def durag(t): p = t.p; t.fill(0x101016, .26); t.shade(.75 + .7 * fbm(p, 14, 3)); s = np.abs(p[:, 0]); t.h += .0022 * np.exp(-(s / .0022) ** 2) * (H.high(p) > .03); hi = H.high(p) - np.interp(H.turn(p), *line_); b = hi < .024; t.h += .0012 * ridge(hi * 130 + .4 * np.sin(p[:, 0] * 40), 1.) * b; t.fill(emerald, .3, where=np.abs(hi - .0265) < .0022); creases(t, .0014, 26, (1, .5, 1), 5, where=~b * 1.)
f.add("durag", f.hold(cap, "head"), durag, high=cap, tris=1300, kind=(0, .9, 0, 0), density=1.3); k = f.nearest(np.array([0, .3, E[2] - .055]), [0])[0] + (0, .014, 0); f.add("knot", f.hold(lathe([(0, .018), (.014, .013), (.019, 0), (.014, -.013), (0, -.018)], 10, k, (1, .1, 0)), "head"), plain(0x101016, .28, .4), share=("silk", .05, .05), kind=(0, .9, 0, 0))
for s in (1, -1): g = tails(f, f"tail{s}", k + (s * .010, .004, -.006), (s * .15, 1, .12), .062, .60 + .06 * s, "head", spread=s * .055, stiff=.035, drag=.025, curl=.05, segments=5, n=14, radius=.03); f.add(f"tail{s}", g, lambda t: (t.fill(0x101016, .26), t.fill(emerald, .3, where=np.abs(t.a["pu"] - .95) < .014), t.shade(.7 + .6 * ridge(t.a["pv"] * 2.5 + .2))), kind=(0, .9, 0, 0), double="both")
for s, X in ((1, "L"), (-1, "R")):
    c = np.array([s * (E[0] + .002), E[1] - .0345, E[2] - .001]); n = unit(np.array([s * .17, -1, -.04])); Fm = frame_to(n, (0, 0, 1)); right = Fm[:, 1] * np.sign(Fm[0, 1]) * s; up_ = Fm[:, 0]; out_ = [(-.0245, .0085), (.024, .0115), (.0275, .004), (.020, -.0105), (-.018, -.0115), (-.0255, -.001)]; ring = curve([c + right * a + up_ * b for a, b in out_], 26, closed=True); f.add(f"rim.{X}", f.hold(tube(ring, .0024, 6, closed=True, up=np.tile(n, (26, 1))), "head"), metal(gold, .18), share=GOLD)
    m = 26; g = Geo(np.concatenate([ring, (c + n * .002)[None]]), [(i, (i + 1) % m, m) for i in range(m)]); g.flip() if (g.normals() @ n).mean() < 0 else None; f.add(f"lens.{X}", f.hold(g, "head"), lambda t: (t.fill(0x020303, .04), t.fill(0x0a6b45, .04, where=ss(t.p[:, 2], E[2] + .006, E[2] - .012) * .8)), density=.6, kind=(0, 0, 0, 1)); ear = np.array([s * E[0] * 2.5, E[1] + .098, E[2] - .002]); f.add(f"temple.{X}", f.hold(tube(curve([c + right * .026 + up_ * .006, c + right * .036 + (0, .014, .006), ear + (0, -.02, .006), ear + (s * -.002, .012, -.016)], 9), .0022, 5), "head"), metal(gold, .18), share=GOLD)
f.add("bridge", f.hold(tube(curve([(-.022 + E[0] * 0 - .0 , E[1] - .0355, E[2] + .006), (0, E[1] - .040, E[2] + .009), (.022, E[1] - .0355, E[2] + .006)], 7) * np.array([.45, 1, 1]), .0024, 6), "head"), metal(gold, .18), share=GOLD)
f.pose = dict(thigh=.115, shin=.10); f.tall = 1.985
part = next(p for p in f.parts if p.name == "coat"); swing(f, "coat", part.geo, 1.08, hem, [30, 68, 105, 142, 180, -142, -105, -68, -30], 4, stiff=.10, drag=.045)
for n in ("lapel", "piping"): f.wear(next(p for p in f.parts if p.name == n).geo, k=4, source=part.geo)
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
