"""10 Vega, Comet: hair that burns out at the ends, constellations on her skin, an orrery for a shoulder."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from kit import *; from tailor import *; from hair import *; from noise import *; from wardrobe import *
import atlas, face

f = Fighter(10, "Vega", dict(gender=0, muscle=.95, weight=.42, height=.72, ideal=1., race=(.18, .12, .7)), {
    "head/head-oval": .5, "chin/chin-triangle": .35, "chin/chin-prominent-incr": .3, "cheek/*-cheek-bones-incr": .8, "eyes/*-eye-scale-incr": .55, "eyes/*-eye-corner2-up": .7, "nose/nose-hump-incr": .25, "mouth/mouth-lowerlip-volume-incr": .5, "mouth/mouth-upperlip-volume-incr": .35, "torso/measure-bust-circ-decr": .45,
    "legs/*-upperleg-muscle-incr": .75, "legs/*-lowerleg-muscle-incr": .6, "legs/measure-upperleg-height-incr": .5, "legs/measure-lowerleg-height-incr": .5, "arms/*-upperarm-shoulder-muscle-incr": .45, "hands/*-hand-scale-incr": .5, "neck/neck-scale-vert-incr": .3,
    "expression/units/caucasian/eyebrows-left-extern-up": .7, "expression/units/caucasian/eyebrows-right-extern-up": .5, "expression/units/caucasian/mouth-corner-puller": .2})
J = f.joint; night, wine, crimson, ember, sun, gold = 0x150c26, 0x5d0a2c, 0xb8122f, 0xff6a1a, 0xffd35c, 0xe2a53a; H = face.Head(f); E = H.eye; neck = J["neck"][2]; pel = J["pelvis"][2]; knee = J["knee.L"][2]; W = pel + .085; GOLD = ("gold", .05, .05); print("height", f.h.height)

for X in "LR":
    up, sole = shoe(f, X, height=.12, bulk=.96, sole=.03, pointed=.75, wedge=.022); f.layer(up)
    f.add(f"shoe.{X}", up, lambda t: (t.fill(night, .24), t.shade(.75 + .5 * fbm(t.p, 16, 3)), t.fill(gold, .22, 1, where=ss(t.a["l"], .84, .86)), t.fill(gold, .22, 1, where=(np.abs(t.a["h"] - .012) < .003)), t.fill(gold, .22, 1, where=(t.a["l"] < .12) * (t.a["h"] < .05))), high=up, tris=760, uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"sole.{X}", sole, lambda t: (t.fill(wine, .4), t.light(ember, 1.1, (np.abs(t.a["h"] + .012) < .004) * 1.), t.fill(sun, .3, where=np.abs(t.a["h"] + .012) < .004)), high=sole, tris=300, density=.7)
    # Crescent greaves: a moon standing on each shin
    g = f.band(f"shin.{X}", .10, .88, np.array([.012, .010, .008, .007, .007, .009]), 5, 16, turns=(-.27, .27), soft=3); f.wear(g); f.layer(g)
    def greave(t): v, u = t.a["pv"], t.a["pu"]; t.fill(gold, .22, 1); t.shade(.72 + .4 * fbm(t.p, 40, 3)); r = np.abs(np.abs(u - .5) - .36) < .035; t.h += .0011 * r - .0009 * (np.abs(u - .5) < .012); t.fill(wine, .25, 0, where=(np.abs(u - .5) > .41)); t.shade(1 - .4 * (np.abs(np.abs(u - .5) - .32) < .012)); m = (np.hypot((u - .5) * .15, (v - .42) * .30) < .020) & (np.hypot((u - .5) * .15 - .008, (v - .42) * .30 - .004) > .017); t.fill(night, .3, 0, where=m)
    f.add(f"greave.{X}", shell(g, .0055), greave, density=1.05, tris=420); a, b, fr = f.limb(f"shin.{X}"); d = unit(b - a); fr = unit(fr - d * fr.dot(d)); c = f.spot(f"shin.{X}", np.array([.30]), 0., .012)[0]
    th = np.radians(np.linspace(-128, 128, 19)); R = .085; pts = c + fr[None] * (R * .62 - R * np.cos(th))[:, None] * -1 * -1 + d[None] * (R * np.sin(th) * 1.12)[:, None]; pts = c + fr * .004 + fr[None] * ((1 - np.cos(th)) * R * .72)[:, None] - d[None] * (np.sin(th) * R * 1.15)[:, None]
    moon = tube(pts, .0150 * np.maximum(np.cos(th * .70), .02) ** .8 + .0012, 8, .55, up=np.tile(np.cross(d, fr), (19, 1))); f.add(f"moon.{X}", f.hold(moon, f"shin.{X}"), metal(gold, .16), share=GOLD, sharp=35)

# One body: night suit, bare right arm, stars.
tone = 0xbd7f5a
def body(t, *_):
    p = t.p; r = reach(f, "arm.R", p); bare_ = (off_arm(f, "R", p) < .13) * (p[:, 0] < J["shoulder.R"][0] + .02) * (r > -.10); low = p[:, 2] < neck - .02 + .03 * (p[:, 1] > J["neck"][1]); key = 0.; suit_ = low * (1 - bare_) * (1 - key); edge = low * (np.abs(p[:, 2] - neck + .115 - 1.15 * np.abs(p[:, 0])) < .0055) * (p[:, 1] < J["neck"][1]) * (np.abs(p[:, 0]) < .085); vee = (p[:, 2] - neck + .115 > 1.15 * np.abs(p[:, 0])) * (p[:, 1] < J["neck"][1]) * (p[:, 2] < neck - .02) * (np.abs(p[:, 0]) < .085); t.fill(night, .34, where=suit_); t.fill(0x33184f, where=suit_ * .7 * ss(fbm(p, 6, 3), .45, .75)); t.fill(wine, .3, where=vee * suit_); t.fill(gold, .25, .9, where=edge); t.h += .0008 * edge; back = p[:, 1] > J["neck"][1]
    side = suit_ * (np.abs(np.abs(p[:, 0]) - .085 - .12 * np.abs(p[:, 2] - W - .06)) < .0045) * (p[:, 2] > W) * (p[:, 2] < neck - .10); t.fill(crimson, .3, where=side); t.h += .0006 * side
    seam_ = np.exp(-(np.abs(p[:, 0]) / .0012) ** 2) * suit_ * (p[:, 2] > W) * (1 - key); t.h -= .0008 * seam_; t.shade(1 - .3 * seam_); near = lambda X: (p[:, 0] > 0) == (X == "L")
    for X in "LR":
        x, y = limb_xy(f, f"thigh.{X}", p); L = np.linalg.norm(J[f"knee.{X}"] - J[f"hip.{X}"]); on = near(X) * (p[:, 2] < W - .03) * (p[:, 2] > knee - .01); stars(t, x, y, [(.02, .09, 1.5), (.075, .15), (.045, .22, 1.2), (.09, .285, 1.6), (.03, .33), (-.03, .27), (.0, .39, 1.3), (-.055, .16)], [(0, 1), (1, 2), (2, 3), (2, 5), (5, 6), (3, 4), (0, 7)], on)
        ring = near(X) * (np.abs(p[:, 2] - knee - .055 - .10 * p[:, 1] * 0) < .006); t.fill(gold, .24, .9, where=ring)
    u = reach(f, "fore.L", p); t.fill(gold, .24, .9, where=near("L") * (np.abs(u - .30) < .012)); t.fill(gold, .24, .9, where=near("L") * (np.abs(reach(f, "hand.L", p) - .78) < .03)); on = near("R") * bare_
    x, y = limb_xy(f, "arm.R", p); stars(t, x, y, [(.02, .06, 1.4), (.05, .12), (-.01, .17, 1.2), (.035, .235, 1.5)], [(0, 1), (1, 2), (2, 3)], on * (r > .1) * (r < 1)); x, y = limb_xy(f, "fore.R", p); stars(t, x, y, [(.03, .02), (.0, .08, 1.5), (.03, .13), (-.015, .17, 1.3)], [(0, 1), (1, 2), (2, 3)], on * (reach(f, "fore.R", p) > .05)); wraps(t, f, wine, gold, 5, X="R", up=.05)
    fb = suit_ * ~back; stars(t, p[:, 0], p[:, 2] - W, [(-.075, .05, 1.2), (-.035, .10), (.03, .075, 1.6), (.07, .13), (.045, .19, 1.2), (-.06, .17, 1.4)], [(0, 1), (1, 2), (2, 3), (3, 4), (1, 5)], fb * (p[:, 2] > W + .02)); stars(t, p[:, 0], p[:, 2] - W, [(0, .05, 1.4), (.05, .11), (.0, .16, 1.8), (-.06, .13), (.08, .22, 1.3), (-.08, .24, 1.2), (.0, .28, 1.5)], [(0, 1), (1, 2), (2, 3), (2, 4), (2, 5), (4, 6), (5, 6)], suit_ * back * (p[:, 2] > W + .02))
    # star freckles over the nose and cheeks
    fx = [(s * (E[0] + dx), E[2] + dz, k) for s in (1, -1) for dx, dz, k in ((-.004, -.026, 1.), (.010, -.024, 1.3), (.021, -.017, .9), (.004, -.036, .8))]; stars(t, p[:, 0], p[:, 2], fx, [], (p[:, 1] < E[1] + .02) * (t.n[:, 1] < -.1), dot=.0030, power=.9)
line = ([0, 25, 45, 60, 72, 82, 95, 125, 180], [.056, .055, .047, .034, .012, .0, .010, -.045, -.06])
sk = face.skin(f, tone, 0x74402a, lips=(0x7c1030, .2, .9), brow=dict(color=0x4d0d14, thick=.0050, arch=.0105, low=.0185, angry=.003, strength=1.), liner=(0x0a0508, .0030, True), shadow=(0xe0912c, .8), scalp=dict(color=0x4a0a14, front=.054, temple=.042, back=-.06), extra=body)
bare(f, "skin", lambda c, s: s(*both_sides("foot", "toe")) < .6, sk, 1.35, 7600)
for X in "LR": face.eyeball(f, X, 0xc27a1e)

# Moon phases round her waist.
belt = f.band("torso", (W - .035 - pel) / (neck - pel), (W + .018 - pel) / (neck - pel), .006, 2, 40, soft=5); f.wear(belt); f.layer(belt); f.add("belt", shell(belt, .005), lambda t: (t.fill(wine, .35), t.fill(gold, .24, 1, where=np.abs(t.a["pv"] - .5) > .40)), density=.8); tb = (W - .0085 - pel) / (neck - pel)
gorget = f.band("neck", -.02, .36, np.array([.010, .006, .006]), 2, 30, soft=4); f.hold(gorget, "neck", .7); f.add("gorget", shell(gorget, .005), lambda t: (t.fill(gold, .2, 1), t.shade(.75 + .35 * fbm(t.p, 40, 3)), t.fill(night, .3, 0, where=np.abs(t.a["pv"] - .5) < .22), t.light(ember, .9, (np.abs(t.a["pv"] - .5) < .22) * ((np.abs((t.a["pu"] * 16) % 1 - .5) + np.abs(t.a["pv"] - .5) * 2) < .34))), density=1., tris=220)
for i in range(-3, 4):
    q = f.spot("torso", np.array([tb]), i * .088, .010)[0]; a, b, _ = f.limb("torso"); n = unit(q - (a + (b - a) * tb)); r = .030 - .0035 * abs(i); disc = lathe([(0, .006), (r * .8, .0055), (r, .002), (r, -.004)], 18, q, n)
    def phase(t, q=q, n=n, r=r, i=i): Fm = frame_to(n, (0, 0, 1)); d = t.p - q; x, z = d @ (np.cross((0, 0, 1), n) / np.linalg.norm(np.cross((0, 0, 1), n))), d[:, 2]; t.fill(gold, .2, 1); inside = np.hypot(x, z) < r * .82; lit = (i == 0) | (np.hypot(x - np.sign(i) * r * (1.9 - .45 * abs(i)) * .55, z) < r * .80); t.fill(night, .3, 0, where=inside); t.fill(0xfff0c8, .35, 0, where=inside * (lit if i else 1.) * (0. if abs(i) == 3 else 1.)); t.light(0xffc46a, .8, inside * (lit if i else 1.) * (0. if abs(i) == 3 else 1.))
    f.add(f"moon{i}", f.hold(disc, "pelvis"), phase, density=1.3, tris=60)

# The long tail of the coat: one side only.
hips = f.band("torso", (W - pel) / (neck - pel), (W + .001 - pel) / (neck - pel), .013, 1, 60, soft=6).v[:60]; c0 = np.array([0, J["pelvis"][1], W]); d = hips - c0; ang = np.degrees(np.arctan2(d[:, 0], -d[:, 1])); o = np.argsort(ang); rad = lambda th: np.interp((th + 180) % 360 - 180, ang[o], np.linalg.norm(d[o][:, :2], axis=1), period=360)
def lay(u, v): th = 28 + 215 * u; r = rad(th) + (.30 + .035 * np.sin(np.radians(th) * 7) - .06) * v ** .9; hem = .16 + .62 * (1 - ss(u, .0, .42)) ** 1.6 + .30 * ss(u, .72, 1.); z = W - .004 - (W - hem) * v; a = np.radians(th); return np.stack([r * np.sin(a), c0[1] - r * np.cos(a), z], 1)
tail = patch(lay, 54, 16); tail.flip() if (tail.normals() * unit((tail.v - c0) * (1, 1, 0))).sum(1).mean() < 0 else None; f.hold(tail, "pelvis"); low = lambda a: float(lay(np.array([((a % 360) - 28) / 215]), np.array([1.]))[0, 2]); swing(f, "tail", tail, W - .06, low, [45, 80, 115, 150, -175, -140], 4, stiff=.09, drag=.04, blend=.7)
def velvet(t):
    u, v = t.a["pu"], t.a["pv"]; t.fill(wine, .5); t.fill(crimson, where=.8 * ss(fbm(t.p, 5, 3), .4, .7)); t.shade(.65 + .5 * (.5 + .5 * np.sin((28 + 215 * u) * np.pi / 180 * 7 + 1.2)) * ss(v, 0, .4)); e = (v > .945) | (u < .022) | (u > .978); t.fill(gold, .26, .9, where=e); t.h += .0008 * e; i = (np.abs(v - .915) < .006) | (np.abs(u - .04) < .003) | (np.abs(u - .96) < .003); t.fill(sun, .3, where=i); t.light(ember, .7, i * 1.); weave(t, .0022, .00006); stars(t, u * 1.4, v * .9, [(.25, .55, 2.6), (.42, .66, 1.8), (.55, .52, 2.4), (.72, .60, 3.2), (.85, .42, 2.), (1.02, .55, 2.8), (1.15, .38, 2.)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6)], 1., wire=.0022, power=.8)
f.add("tail", tail, velvet, high=tail.subdivide(), kind=(0, 1, 0, 0), density=.9, uv="own", double=True, tris=1500); f.lining = [0xe8922c, 0]

# An orrery on her right shoulder: rings turning round a small sun.
sh = J["shoulder.R"]; pad = f.band("arm.R", -.12, .34, np.array([.010, .013, .013, .011]), 3, 22, soft=4); f.wear(pad); f.layer(pad); f.add("pad", shell(pad, .005), lambda t: (t.fill(wine, .35), t.fill(gold, .22, 1, where=(t.a["pv"] < .12) | (t.a["pv"] > .86)), t.fill(gold, .22, 1, where=(np.abs((t.a["pu"] * 12) % 1 - .5) < .05))), density=.9)
at = f.spot("arm.R", np.array([.10]), -.16, .010)[0]; out = unit(at - (sh + (J["elbow.R"] - sh) * .06)) * .7 + np.array([0, 0, .7]); out = unit(out); hub = at + out * .062
f.add("post", f.hold(join(tube(np.array([at - out * .006, hub - out * .014]), np.array([.012, .006]), 8), lathe([(.030, 0), (.030, .006), (.014, .012), (0, .012)], 16, at - out * .004, out)), "arm.R"), metal(gold, .16), share=GOLD); star = lathe([(np.sin(a) * .0165, -np.cos(a) * .0165) for a in np.linspace(.01, np.pi - .01, 8)], 14, hub, out)
def core(t): t.fill(0xfff2c0, .3); t.light(0xffa22e, 2.6, 1.)
f.add("sun", f.hold(star, "arm.R"), core, density=.5, uv="own")
for k, (R, tilt, sp) in enumerate(((.040, .35, 1.1), (.053, -.55, -.8), (.066, .15, .55))):
    ax = unit(out + np.cross(out, (0, 1, 0)) * tilt * 1.4 + np.array([0, tilt, 0])); u_ = unit(np.cross(ax, (0.3, 1, .2))); w_ = np.cross(ax, u_); th = np.linspace(0, 2 * np.pi, 31)[:-1]; ring = hub + R * (np.cos(th)[:, None] * u_ + np.sin(th)[:, None] * w_); planet = lathe([(np.sin(a) * (.0085 - .0012 * k), -np.cos(a) * (.0085 - .0012 * k)) for a in np.linspace(.01, np.pi - .01, 6)], 9, ring[3], ax); g = join(tube(ring, .0024, 5, 1.5, closed=True, up=np.tile(ax, (30, 1))), planet); f.chain(f"ring{k}", [hub, hub + ax * .02], "arm.R"); f.bones[-1]["spin"] = sp; f.add(f"ring{k}", f.hold(g, f"ring{k}.0"), metal(gold, .14), share=GOLD, sharp=35)

# Hair: combed off the face, held by a crescent, burning out behind her.
knot = np.array([0, H.mid[1] + .080, E[2] + .070]); hair = (0x3b0510, 0xc01a34)
f.add("pulled", f.hold(pulled(f, line, knot, 118, .0125, .005, wave=.003, edge=.020), "head"), painter(*hair, shine=.3), share=("hair", .3, .36), kind=(0, 0, 1, 0), sharp=70, double=True); rng = np.random.default_rng(4); mane = []; wide = []
for i in range(88):
    a = np.radians(rng.uniform(-104, 104)); lay_ = i % 3; r0 = .074 + .006 * lay_; s0 = H.mid + np.array([np.sin(a) * r0 * .92, np.cos(a) * r0 * 1.0 + .010, .092 * np.cos(a * .8) + .022 - .016 * lay_]); L = (.74 + .20 * rng.random()) * (.75 + .25 * np.cos(a)); e = a * (.72 + .1 * rng.random()); ph = rng.random() * .9 + a * 1.2; s = np.linspace(0, 1, 12); R = .100 + .020 * lay_ + .135 * ss(s, .05, 1.) + .012 * np.sin(ph); sway = .032 * np.sin(s * 7.2 + ph) * s; x = np.sin(a + (e - a) * s) * R + sway * np.cos(a); y = np.cos(a + (e - a) * s) * R * 1.05 + .035 * np.sin(s * 5.5 + ph) * s + .05 * s; z = -L * s ** 1.05 + .045 * np.sin(np.pi * np.clip(s * 4, 0, 1)) * (1 - s); p = np.stack([x, H.mid[1] + y, s0[2] + z], 1); p[0] = s0; mane.append(curve(p, 12)); wide.append(.0195 + .010 * rng.random())
mg = strands(mane, np.array(wide), .30, 7, .55, 1.25, .45, center=H.mid + (0, .02, -.4), lean=.22); f.hold(mg, "head"); swing(f, "hair", mg, E[2] - .02, E[2] - .80, [112, 146, 180, -146, -112], 4, "head", stiff=.06, drag=.03, radius=.03, center=(0, H.mid[1], 0), blend=.6)
def burn(t):
    painter(*hair, shine=.3, lines=60)(t); y = t.a["t"]; w = y + .12 * (value(np.stack([t.a["around"] * 9, y * 3, 0 * y], 1), 1, 3) - .5); t.fill(0xe33a1a, where=ss(w, .38, .62)); t.fill(ember, where=ss(w, .56, .78)); t.fill(sun, where=ss(w, .80, .97)); t.fill(0x8a0f24, where=.55 * (1 - ss(y, 0, .3))); t.light(0xff5a12, 1.15, ss(w, .46, .95)); t.light(0xffb43a, .5, ss(w, .84, 1.))
f.add("mane", mg, burn, share=("mane", .3, .5), kind=(0, 0, 1, 0), sharp=75, double=True); sweep = []
for k in range(13): x0 = .030 - k * .0046; q = lambda x, z, l: (lambda h: h[0] + h[1] * l)(f.nearest(np.array([x, -.16, E[2] + z]), [0])[:2]); sweep.append(curve([q(x0, .062, .003), q(x0 - .012, .058, .018), q(x0 - .034, .040, .017), q(-.062, .012, .014), np.array([-.082, H.mid[1] - .045, E[2] - .035 - .003 * k]), np.array([-.084 + .001 * k, H.mid[1] - .050, E[2] - .10 - .006 * k])], 10))
for k in range(5): x0 = .034 + k * .004; sweep.append(curve([q(x0, .060, .003), q(x0 + .016, .046, .014), q(.066, .010, .010), np.array([.082, H.mid[1] - .040, E[2] - .040]), np.array([.081, H.mid[1] - .042, E[2] - .095 - .01 * k])], 10))
f.add("sweep", f.hold(strands(sweep, .0088, .5, 4, .7, 1.1, .6, center=H.mid, lean=.12), "head"), painter(*hair, shine=.3), share=("hair", .3, .36), kind=(0, 0, 1, 0), sharp=70, double=True)
th = np.radians(np.linspace(-118, 118, 23)); R = .098; cr = np.stack([np.sin(th) * R, np.full(23, knot[1] + .018), knot[2] + .055 - np.cos(th) * R + .002], 1); f.add("crescent", f.hold(tube(cr, .0165 * np.maximum(np.cos(th * .74), .03) ** .75 + .001, 8, .42, up=np.tile((0, 1., 0), (23, 1))), "head"), metal(gold, .15), share=GOLD, sharp=35); f.add("gem", f.hold(lathe([(0, .010), (.007, .007), (.010, 0), (0, -.004)], 8, np.array([0, knot[1] + .018, knot[2] + .055 - R]) + (0, .010, 0), (0, 1, 0)), "head"), core, density=.5, uv="own")
for s in (1, -1): ear = f.nearest(np.array([s * .1, H.mid[1] + .004, E[2] - .034]))[0]; f.add(f"ear{s}", f.hold(join(tube([ear + (s * .004, 0, -.004), ear + (s * .005, 0, -.022)], .0012, 4), lathe([(0, .004), (.009, .0), (0, -.004)], 5, ear + (s * .006, 0, -.030), (1, 0, 0)), tube([ear + (s * .005, 0, -.038), ear + (s * .005, 0, -.075)], np.array([.0022, .0004]), 4)), "head"), metal(gold, .16), share=GOLD)
f.pose = dict(thigh=.09, shin=.065); f.tall = 2.02
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
