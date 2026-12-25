"""5 Kit, Courier Ronin: a bike helmet worn like a samurai's, tyre-tread armour, a delivery banner."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from kit import *; from tailor import *; from hair import *; from noise import *; from wardrobe import *
from sculpt import Clay, euler, ADD, CUT, KEEP
import atlas, face

f = Fighter(5, "Kit", dict(gender=.45, muscle=.92, weight=.38, height=.55, ideal=.95, race=(.35, .4, .25)), {
    "head/head-oval": .4, "cheek/*-cheek-bones-incr": .5, "eyes/*-eye-scale-incr": .5, "legs/*-lowerleg-muscle-incr": .7, "legs/*-upperleg-muscle-incr": .6, "arms/*-upperarm-shoulder-muscle-incr": .4, "arms/*-lowerarm-muscle-incr": .5, "hands/*-hand-scale-incr": .7, "torso/measure-bust-circ-decr": .8, "torso/torso-vshape-incr": .3,
    "expression/units/caucasian/eyebrows-left-down": .4, "expression/units/caucasian/eyebrows-right-down": .4})
J = f.joint; ink, blue, sky, orange, white, chrome, rubber = 0x0f1218, 0x1257e8, 0x49b6ff, 0xff6a0a, 0xf2f3f0, 0xcfd6e0, 0x15161a; H = face.Head(f); E = H.eye; neck = J["neck"][2]; pel = J["pelvis"][2]; knee = J["knee.L"][2]; CHROME = ("chrome", .05, .05); LACE = ("lace", .03, .03); BLACK = ("black", .05, .05); print("height", f.h.height)
def laced(t, x, y, w, gap=.018): """Orange cord crossing over an edge."""; u = (x / gap) % 1; m = (np.abs(u - .5) < .17) * (np.abs(y) < w); t.fill(orange, .6, 0, where=m); t.h += .0014 * m; return m
def tread(t, x, y, pitch=.026):
    """Rubber blocks: a chevron down the middle, lugs at the sides."""
    t.fill(rubber, .72); c = ((y + np.abs(x) * .8) / pitch) % 1; a = (np.abs(x) < .021) * (c < .62) * (np.abs(x) > .0022); s = (np.abs(x) > .025) * (((y + .009) / (pitch * .62)) % 1 < .66); m = a + s; t.h += .0032 * m; t.shade(.62 + .6 * m); t.shade(.85 + .3 * fbm(t.p, 70, 3)); return m

# Billowing cargo trousers gathered at the calf.
cuffz = J["ankle.L"][2] + .175
pants = trousers(f, pel + .085, cuffz, lambda d: .012 + .058 * ss(d, .02, .5) * (1 - .82 * ss(d, .86, 1.)), extra=1.12, frames=38, bend=.7); f.layer(pants)
def cargo(t):
    p = t.p; t.fill(0x17233f, .72); t.shade(.72 + .55 * fbm(p, 7, 3)); weave(t, .002, .00008); creases(t, .0024, 8, (1, 1, .6), 7)
    for X, s in (("L", 1), ("R", -1)): x, y = limb_xy(f, f"thigh.{X}", p); on = p[:, 0] * s > 0; pk = on * (np.abs(x - .115) < .058) * (np.abs(y - .27) < .078); t.fill(0x1f2f54, .7, where=pk); t.h += .0022 * pk; fl = pk * (y < .222); t.h += .0014 * fl; t.fill(orange, .45, where=pk * (np.abs(y - .226) < .004)); t.fill(white, .3, .3, where=on * (np.abs(p[:, 2] - knee + .055) < .013)); t.light(0xffffff, .16, on * (np.abs(p[:, 2] - knee + .055) < .013)); t.fill(orange, .5, where=on * (np.abs(np.abs(p[:, 2] - knee + .055) - .018) < .0035))
f.add("trousers", pants, cargo, high=pants.subdivide(), tris=2700, kind=(0, .6, 0, 0), density=.85, uv="limbs", double=True); f.lining = [0x10192d, 0]
for X in "LR":
    up, sole = shoe(f, X, height=.13, bulk=1.05, sole=.028, split=True); f.layer(up)
    f.add(f"shoe.{X}", up, lambda t: (t.fill(white, .42), t.h.__iadd__(.0003 * cells(t.p, 380)[0]), t.shade(.86 + .25 * fbm(t.p, 40, 3)), t.fill(blue, .35, where=(np.abs(((t.a["l"] - .25) * 1.4 + t.a["h"] * 5) % .5 - .2) < .09) * (t.a["l"] > .1) * (t.a["l"] < .66) * (t.a["h"] < .085)), t.fill(ink, .5, where=ss(t.a["h"], .088, .090)), t.fill(orange, .4, where=np.abs(t.a["h"] - .088) < .004), t.fill(orange, .4, where=(t.a["l"] < .1) * (t.a["h"] < .08))), high=up, tris=820, uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"sole.{X}", sole, lambda t: (t.fill(orange, .45), t.fill(rubber, .7, where=t.a["h"] < -.014), t.h.__iadd__(.002 * ((t.a["l"] * 14) % 1 > .5) * (t.a["h"] < -.014))), high=sole, tris=320, density=.75)
    g = f.band(f"shin.{X}", .30, .93, np.array([.014, .012, .010, .009, .010]), 4, 20, turns=(-.30, .30), soft=3); f.wear(g); f.layer(g)
    def guard(t): x, y = (t.a["pu"] - .5) * .15, t.a["pv"] * .25; tread(t, x, y); e = (np.abs(x) > .064); t.fill(orange, .5, where=e); t.h += .001 * e; t.fill(chrome, .2, 1, where=np.hypot(np.abs(x) - .0695, (y % .05) - .025) < .0035)
    f.add(f"guard.{X}", shell(g, .008), guard, density=1., tris=420)

# Anorak: electric blue, white yoke, orange tape.
hem = pel + .045
coat_in = lambda p, s: np.minimum(np.minimum(np.where(p[:, 1] < J["neck"][1], neck - .015 + 0 * p[:, 2], neck + .02) - p[:, 2] + .10 * (np.abs(p[:, 0]) > .12), p[:, 2] - hem), .30 - np.maximum(reach(f, "fore.L", p) * (p[:, 0] > 0), reach(f, "fore.R", p) * (p[:, 0] < 0)) * .25 - .23)
jacket = fit(f, coat_in, .016, 8, 1, flat=4); f.layer(jacket)
def anorak(t):
    p = t.p; t.fill(blue, .38); t.shade(.72 + .5 * fbm(p, 9, 3)); weave(t, .0016, .00005); creases(t, .0026, 9, (1, 1, .6), 5); arm = np.maximum(reach(f, "arm.L", p) * (p[:, 0] > 0), reach(f, "arm.R", p) * (p[:, 0] < 0)); yoke = (p[:, 2] > neck - .135 - .05 * np.abs(p[:, 0]) / .15) * (arm < .25); t.fill(white, .42, where=yoke); edge = np.abs(p[:, 2] - (neck - .135 - .05 * np.abs(p[:, 0]) / .15)) < .0075; t.fill(orange, .4, where=edge * (arm < .25)); t.h += .0008 * edge; tape = (np.abs(p[:, 2] - hem - .115) < .014) * (arm < .3); t.fill(0xdfe6ea, .25, .4, where=tape); t.light(0xffffff, .18, tape * 1.); t.fill(orange, .4, where=(np.abs(np.abs(p[:, 2] - hem - .115) - .0185) < .0035) * (arm < .3)); fr = p[:, 1] < J["neck"][1]; z = (np.abs(p[:, 0]) < .004) * fr; t.fill(ink, .4, where=z); t.h += .0012 * z * ((p[:, 2] / .005) % 1 > .5); t.fill(ink, .6, where=(p[:, 2] - hem < .022) * (arm < .3))
    for X in "LR":
        for a_, b_ in (("arm", "elbow"),): folds(t, J[f"shoulder.{X}"], J[f"elbow.{X}"], np.linalg.norm(J[f"elbow.{X}"] - J[f"shoulder.{X}"]), .06, 6, .0028, 9, where=(arm > .3) * 1.)
    print_on(t, art("kit-back.png"), .5 - p[:, 0] / .26, (neck - .15 - p[:, 2]) / .26, (~fr) * (arm < .3), .4, 0, .0005)
f.add("jacket", jacket, anorak, high=jacket, tris=3000, kind=(0, .6, 0, 0), density=1.05, uv="limbs", double=True)
def collar(u, v): th = u * 2 * np.pi; r = .066 + .012 * v; return np.stack([r * np.sin(th) * 1.04, J["neck"][1] + .002 - r * np.cos(th) * 1.10, neck - .022 + .052 * v - .016 * np.cos(th)], 1)
cg = patch(collar, 24, 3, wrap_u=True); cg.flip() if (cg.normals() * unit((cg.v - (0, J["neck"][1], neck)) * (1, 1, 0))).sum(1).mean() < 0 else None; f.hold(cg, "neck", .5); f.add("collar", shell(cg, .005), lambda t: (t.fill(blue, .4), t.fill(orange, .4, where=t.a["pv"] > .84)), kind=(0, .6, 0, 0), density=.8, tris=260)

# Skin: gloves, tattooed forearms, war paint across the eyes.
tone = 0xb07a55
def hands(t, *_):
    p = t.p
    for X in "LR": near = (p[:, 0] > 0) == (X == "L"); s = reach(f, f"fore.{X}", p); g = near * ss(s, .90, .905); t.fill(ink, .55, where=g); t.h += .0005 * g * cells(p, 260)[0]; t.fill(orange, .5, where=near * (np.abs(s - .90) < .012)); h = f.hand[X]; tip = near * (reach(f, f"hand.{X}", p) > 1.12); t.fill(tone, .5, where=tip * .85); sl = near * (s < .88) * (s > .05); x, y = limb_xy(f, f"fore.{X}", p); m = sl * (np.abs(((y * 26 + 1.2 * np.sin(x * 45)) % 1) - .5) < .13); t.fill(0x1a2b4d, .5, where=.85 * m)
    m = (np.abs(p[:, 2] - E[2] + .001) < .0135) * (p[:, 1] < H.mid[1] - .01); t.fill(0xff5a0a, .45, where=m * .9)
sk = face.skin(f, tone, 0x6b3f28, brow=dict(color=0x100b09, thick=.0062, angry=.007, arch=.006, low=.018, strength=1.), liner=(0x080608, .0026, True), extra=hands)
skin_left(f, "skin", [coat_in, lambda p, s: pel + .06 - p[:, 2]], sk, 1.3, 4600)
for X in "LR": face.eyeball(f, X, 0x2f6fb8)

# Shoulder plates: strips of tyre laced with orange cord.
for X, s in (("L", 1), ("R", -1)):
    for k in range(5): a0 = -.13 + .165 * k; g = f.band(f"arm.{X}", a0, a0 + .20, np.array([.016, .022, .030]) + .003 * k, 2, 14, turns=(-.24 + .06, .24 + .06), soft=3); f.hold(g, f"arm.{X}", .9); f.add(f"plate.{X}{k}", shell(g, .009), (lambda k: lambda t: (tread(t, (t.a["pu"] - .5) * .16, t.a["pv"] * .05 + k * .013, .030), laced(t, (t.a["pu"] - .5) * .16, (t.a["pv"] - .06) * .05, .0085)))(k), density=.95, tris=170)
# Chain round the right forearm
th = np.linspace(0, 3.6, 40); cp = f.spot("fore.R", .22 + .50 * th / 3.6, th, .0075); f.add("chain", f.wear(links(cp, (.0165, .0115), .0026, 5, 8)), metal(chrome, .16, .3), share=CHROME, tris=2000, sharp=30)

# Courier box, strap and tail light.
bx = np.array([0, J["neck"][1] + .165, neck - .245]); bag = box((.300, .135, .330), .16, bx); f.hold(bag, "chest"); f.layer(bag)
def courier(t):
    q = t.p - bx; t.fill(orange, .5); t.shade(.78 + .4 * fbm(t.p, 14, 3)); weave(t, .003, .0001); lid = q[:, 2] > .085; t.fill(ink, .55, where=lid); t.h += .002 * lid; bk = t.n[:, 1] > .5; r = np.hypot(q[:, 0], q[:, 2] + .035); t.fill(white, .35, where=bk * (r < .088)); t.fill(blue, .35, where=bk * (r < .078)); bolt = bk * (r < .072) * ((np.abs(q[:, 0] + (q[:, 2] + .035) * .35 + .014) < .017) * (q[:, 2] + .035 > -.012) + (np.abs(q[:, 0] + (q[:, 2] + .035) * .35 - .014) < .017) * (q[:, 2] + .035 < .012)); t.fill(white, .3, where=bolt); tape = (np.abs(q[:, 2] - .070) < .010) + (np.abs(q[:, 2] + .140) < .010); t.fill(0xe8edf0, .25, .4, where=tape); t.light(0xffffff, .18, tape * 1.)
f.add("bag", bag, courier, high=bag.subdivide(2), density=.95, tris=420); buckles = [box((.030, .012, .070), .3, bx + (s * .085, .070, .070)) for s in (1, -1)]; f.add("buckles", f.hold(join(*buckles), "chest"), plain(ink, .4), share=BLACK)
lamp = lathe([(0, .012), (.018, .011), (.022, .006), (.022, -.004)], 16, bx + (0, .070, -.130), (0, 1, 0)); f.add("lamp", f.hold(lamp, "chest"), lambda t: (t.fill(0xff2a1a, .15), t.light(0xff1a0a, 3., 1.)), density=.6, uv="own")
strap = f.strap([(-.12, .10, neck - .01), (-.105, -.02, neck + .01), (-.06, -.13, neck - .10), (.02, -.16, neck - .22), (.11, -.12, neck - .33), (.165, .0, neck - .39), (.13, .12, neck - .37)], .042, .005, .006, smooth=5); f.add("strap", f.wear(strap), lambda t: (t.fill(ink, .6), t.h.__iadd__(.0004 * ((t.a["along"] / .004) % 1 > .5)), t.fill(orange, .5, where=np.abs(np.abs(t.a["across"]) - .40) < .05)), density=.8)
q, n, _ = f.nearest(np.array([.02, -.3, neck - .215])); f.add("buckle", f.wear(box((.060, .014, .044), .25, q + n * .008, frame_to(unit(np.array([.75, 0, -.66])), n))), metal(chrome, .2), share=CHROME)

# A delivery banner on a pole, the way a messenger's horse would carry one.
top = H.mid[2] + .30; pole0 = bx + (-.105, .045, -.10); pole = np.array([pole0, (pole0[0], pole0[1] + .02, top)]); f.add("pole", f.hold(join(tube(pole, .0065, 7), tube(np.array([(pole0[0], pole0[1] + .02, top - .012), (pole0[0], pole0[1] + .285, top - .002)]), .0045, 6)), "chest"), metal(chrome, .2), share=CHROME)
def flag(u, v): return np.stack([pole0[0] + .012 * np.sin(u * 7 + v * 3) * v + .0 * u, pole0[1] + .030 + .25 * u + .02 * v * u, top - .018 - .74 * v + .010 * u], 1)
fl = patch(flag, 8, 18); fb = fl.copy(); side_ = fl.normals()[:, 0].mean() > 0; (fl if side_ else fb).flip(); fl.shift(-.0015, 0, 0); fb.shift(.0015, 0, 0); f.chain("flag", [flag(np.array([.5]), np.array([v]))[0] for v in np.linspace(0, 1, 6)], "chest", .05, .03, .02, .6); f.hang(fl, "flag", fl.a["pv"]); f.hang(fb, "flag", fb.a["pv"])
def banner(t, turn=False):
    u, v = t.a["pu"], t.a["pv"]; t.fill(white, .6); t.shade(.85 + .25 * fbm(t.p, 8, 3)); img = art("kit-flag.png"); print_on(t, img, u if turn else 1 - u, v, np.ones(len(u), bool), .55, 0, .0002); weave(t, .003, .0001); e = (u < .035) | (u > .965) | (v > .985); t.fill(orange, .5, where=e)
f.add("flag", fl, banner, high=fl.subdivide(), kind=(0, .7, 0, 0), density=.8, uv="own"); f.add("flag.far", fb, lambda t: banner(t, True), high=fb.subdivide(), kind=(0, .7, 0, 0), density=.5, uv="own")

# Skirt armour: road plates on cords.
c0 = np.array([0, J["pelvis"][1], pel + .06]); belt = f.band("torso", (pel + .035 - pel) / (neck - pel), (pel + .085 - pel) / (neck - pel), .010, 2, 40, soft=5); f.wear(belt); f.layer(belt); f.add("belt", shell(belt, .006), lambda t: (t.fill(ink, .5), t.fill(orange, .5, where=np.abs(np.abs(t.a["pv"] - .5) - .40) < .06), t.fill(chrome, .2, 1, where=np.hypot((t.a["pu"] * 30) % 1 - .5, (t.a["pv"] - .5) * 1.6) < .2)), density=.8)
for i, a in enumerate((-32, 32, 78, -78, 128, -128)):
    r = np.radians(a); o = np.array([np.sin(r), -np.cos(r), 0]); at = f.nearest(c0 + o * .3 + (0, 0, -.0))[0] + o * .012 + (0, 0, -.004); g = tails(f, f"tasset{i}", at, unit(o + (0, 0, -.55)), .148 if abs(a) < 120 else .165, .30, "pelvis", spread=o @ np.cross((0, 0, 1), o) * 0, n=9, sides=4, stiff=.18, drag=.06, taper=-.22, segments=2, radius=.03)
    def lames(t, i=i): u, v = t.a["pu"], t.a["pv"]; k = u * 3 % 1; j = np.floor(u * 3).astype(int); x, y = (v - .5) * .16, u * .30; t.fill(blue, .3, .15); t.fill(rubber, .6, where=(j == 1)); m = (j == 1) * ((np.abs(((y + np.abs(x) * .8) / .024) % 1 - .5) < .32)); t.h += .002 * m; t.shade(.8 + .35 * fbm(t.p, 20, 3)); t.h += .004 * ss(k, 0, .1); t.shade(.55 + .45 * ss(k, 0, .16)); laced(t, x, (k - .08) * .1, .012); r_ = (j == 2) * (np.hypot(x, (k - .56) * .10) < .021); t.fill(0xff3a1a if i % 2 else 0xffb21a, .1, where=r_); t.light(0xff3a1a if i % 2 else 0xffa21a, .5, r_ * 1.); t.fill(chrome, .2, 1, where=(j == 2) * (np.abs(np.hypot(x, (k - .56) * .10) - .0235) < .0028)); t.fill(white, .4, where=(u > .965))
    f.add(f"tasset{i}", g, lames, density=.85, double=True, uv="own", high=g.subdivide())

# The helmet: vented shell, neck guard, handlebar horns and a chainring crest.
c = H.mid + (0, .006, .040); m = Clay(); m.ball((0, .0, 0), (.0925, .120, .098), .01).ball((0, .075, -.020), (.070, .060, .060), .04); m.plane((0, 0, -.020), (0, -.22, -1), .004)
for x, y0, y1, w in ((0, -.085, .085, .010), (.034, -.080, .080, .009), (-.034, -.080, .080, .009), (.066, -.045, .060, .008), (-.066, -.045, .060, .008)):
    for a0, a1 in ((y0, y0 + .055), (y0 + .078, y1)): zf = lambda y: .098 * np.sqrt(max(0, 1 - (x / .0925) ** 2 - (y / .120) ** 2)); m.stick((x, a0, zf(a0) + .001), (x, a1, zf(a1) + .001), w, w, .004, op=CUT, tag="vent")
hm = m.mesh((-.12, -.15, -.07), (.12, .16, .12), .0036); loc = hm.v.copy(); hm.tag(lx=loc[:, 0], ly=loc[:, 1], lz=loc[:, 2]); hm.shift(*c); f.hold(hm, "head")
def kabuto(t): x, y, z = t.a["lx"], t.a["ly"], t.a["lz"]; t.fill(white, .16); t.shade(.86 + .2 * fbm(t.p, 30, 3)); s = np.abs(np.abs(x) - .0165) < .0055; t.fill(blue, .16, where=s); lo = z < .012 + .02 * (y > .05); t.fill(blue, .18, where=lo); t.fill(orange, .3, where=np.abs(z - .012 - .02 * (y > .05)) < .0032); v = np.abs(t.a["clay"] - 1) < .45; t.fill(0x07080b, .6, where=v); t.shade(.4, where=v)
f.add("helmet", hm, kabuto, high=hm, tris=2300, density=1.3)
for k in range(3):
    def lame(u, v, k=k): th = np.radians(-118 + 236 * u); r = .098 + .020 * k + .026 * v; return np.stack([r * np.sin(th) * .98, H.mid[1] + .020 + r * np.cos(th) * 1.10, c[2] - .012 - .034 * k - .044 * v - .02 * np.cos(th) * 0 + .018 * (1 - np.cos(np.radians(-118 + 236 * u))) * .6], 1)
    g = patch(lame, 26, 2); g.flip() if (g.normals() * unit((g.v - H.mid) * (1, 1, 0))).sum(1).mean() < 0 else None; f.hold(g, "head"); f.add(f"neck{k}", shell(g, .006), (lambda k: lambda t: (tread(t, (t.a["pv"] - .5) * .05, t.a["pu"] * .42, .024) if k == 1 else (t.fill(blue, .2), t.shade(.8 + .3 * fbm(t.p, 30, 3))), laced(t, t.a["pu"] * .42, (t.a["pv"] - .12) * .044, .0075, .021), t.fill(orange, .3, where=t.a["pv"] > .93)))(k), density=.9, tris=230)
fc = c + (0, -.113, .012)
for s in (1, -1):
    P = curve([fc + (s * .006, .010, .004), fc + (s * .040, -.004, .022), fc + (s * .082, .000, .052), fc + (s * .112, .004, .100), fc + (s * .118, -.022, .142), fc + (s * .110, -.060, .150), fc + (s * .102, -.082, .124), fc + (s * .097, -.078, .092)], 22); bar = tube(P, .0085, 9); f.add(f"horn{s}", f.hold(bar, "head"), lambda t: (t.fill(chrome, .14, 1), t.fill(orange, .55, 0, where=t.a["t"] > .34), t.h.__iadd__(.0012 * (t.a["t"] > .34) * np.abs(((t.a["t"] * 26 + t.a["around"]) % 1) - .5)), t.shade(1 - .25 * (t.a["t"] > .34) * ((t.a["t"] * 26 + t.a["around"]) % 1 < .12)), t.fill(ink, .4, 0, where=t.a["t"] > .965)), density=1., uv="own"); hood = tube(curve([P[13], P[13] + (s * .002, -.022, .012), P[13] + (s * .002, -.036, .030)], 6), np.array([.010, .0115, .0105, .0085, .006, .003]), 8); lever = tube(curve([P[13] + (0, -.026, .008), P[13] + (s * -.002, -.050, -.018), P[13] + (s * -.004, -.056, -.050)], 7), .0036, 6); f.add(f"brake{s}", f.hold(hood, "head"), plain(ink, .5), share=BLACK); f.add(f"lever{s}", f.hold(lever, "head"), metal(chrome, .14), share=CHROME)
n = unit(np.array([0, -1, .28])); Fm = frame_to(n, (0, 0, 1)); q0 = fc + n * .012 + (0, 0, .016); teeth = 26; a = np.linspace(0, 2 * np.pi, teeth * 4 + 1)[:-1]; r1 = .046 + .0042 * (np.arange(len(a)) % 4 < 2); ax1, ax2 = Fm[:, 0], Fm[:, 1]; dirs = np.cos(a)[:, None] * ax1 + np.sin(a)[:, None] * ax2; m_ = len(a)
ringv = np.concatenate([q0 + dirs * r1[:, None] + n * .002, q0 + dirs * .034 + n * .0035, q0 + dirs * r1[:, None] - n * .002, q0 + dirs * .034 - n * .002]); rf = []
for i in range(m_): j = (i + 1) % m_; rf += [(i, j, m_ + j, m_ + i), (2 * m_ + i, 3 * m_ + i, 3 * m_ + j, 2 * m_ + j), (i, 2 * m_ + i, 2 * m_ + j, j), (m_ + i, m_ + j, 3 * m_ + j, 3 * m_ + i)]
cr = Geo(ringv, rf); cr.flip() if (cr.normals()[:m_] @ n).mean() < 0 else None; spider = [box((.010, .005, .030), .3).turn(frame_to(np.cos(b) * ax1 + np.sin(b) * ax2, n)).shift(*(q0 + (np.cos(b) * ax1 + np.sin(b) * ax2) * .022)) for b in np.linspace(0, 2 * np.pi, 6)[:-1]]; f.add("crest", f.hold(join(cr, *spider, lathe([(0, .008), (.009, .007), (.012, .002), (.012, -.004)], 12, q0, n)), "head"), metal(0xf0b23c, .16), share=("gold", .05, .05), sharp=30, tris=900)

# War mask: a respirator with teeth painted on.
b0 = np.array([0, H.nose[1], E[2]]); m = Clay(); m.ball((0, .006, -.062), (.050, .046, .044), .02).ball((0, -.010, -.040), (.024, .034, .034), .02).ball((0, .012, -.092), (.036, .036, .024), .02); m.twin(lambda s: (m.stick((s * .030, .010, -.062), (s * .058, .062, -.044), .024, .013, .02), m.stick((s * .042, -.016, -.070), (s * .056, -.030, -.076), .016, .018, .008, tag="port")))
m.ball((0, .066, -.050), (.056, .072, .080), .006, op=CUT); mk = m.mesh((-.10, -.08, -.14), (.10, .09, .02), .0034); mk.shift(*b0); lp = mk.v - b0; mk.tag(lx=lp[:, 0], ly=lp[:, 1], lz=lp[:, 2]); f.hold(mk, "head")
def mempo(t): x, z = t.a["lx"], t.a["lz"]; t.fill(0x22262e, .42); t.shade(.8 + .35 * fbm(t.p, 40, 3)); jaw = (np.abs(z + .078) < .0125) * (np.abs(x) < .034); t.fill(0x5b0a12, .4, where=jaw); u = (x / .0112) % 1; tooth = jaw * (np.abs(z + .078) > .0012) * (np.abs(u - .5) < .43) * (np.abs(z + .078) < .0105 - .004 * np.abs(u - .5) * 2); t.fill(white, .25, where=tooth); t.h += .0010 * tooth; wr = (z > -.060) * (np.abs(x) < .026) * (np.abs((z * 90 + np.abs(x) * 26) % 1 - .5) < .14); t.h -= .0014 * wr; t.shade(1 - .4 * wr); t.fill(orange, .35, where=(np.abs(np.abs(x) - .0365 - .06 * (z + .078) * 0) < .0016) * (z < -.06) * (z > -.098))
f.add("mask", mk, mempo, high=mk, tris=1300, density=1.4)
for s in (1, -1):
    at = b0 + (s * .058, -.034, -.078); d = unit(np.array([s * .80, -.60, -.12])); f.add(f"can{s}", f.hold(lathe([(0, .026), (.014, .026), (.016, .024), (.021, .024), (.0225, .021), (.0225, .004), (.0205, .002), (.0205, -.002), (.0225, -.004), (.018, -.010)], 18, at, d), "head"), lambda t: (t.fill(orange, .35), t.shade(.8 + .3 * fbm(t.p, 50, 3)), t.fill(ink, .5, where=(t.a["t"] < .22)), t.h.__iadd__(.0009 * ((t.a["around"] * 24) % 1 > .5) * (t.a["t"] > .45))), density=1., uv="own", sharp=30)
f.pose = dict(thigh=.12, shin=.085); f.tall = 2.035
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
