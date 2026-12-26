"""7 Stripes, Neon: a white tiger whose stripes light up, in a souvenir jacket and fight shorts."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from beast import *; import atlas, face

f = Fighter(7, "Stripes", dict(gender=1, muscle=1., weight=.40, height=.70, ideal=1., race=(.3, .4, .3)), {
    "arms/*-upperarm-shoulder-muscle-incr": .7, "arms/*-upperarm-muscle-incr": .6, "arms/*-lowerarm-muscle-incr": .7, "legs/*-upperleg-muscle-incr": .8, "legs/*-lowerleg-muscle-incr": .9, "torso/torso-vshape-incr": 1., "torso/torso-muscle-pectoral-incr": .5, "stomach/stomach-tone-incr": 1., "hands/*-hand-scale-incr": .9, "legs/measure-lowerleg-height-incr": .3})
J = f.joint; white, shade_, ink, teal, glow, red, gold, cream = 0xf3f1ea, 0xb9b9bd, 0x0c0b0e, 0x0e8f8c, 0x2dffe2, 0xc8202c, 0xe6ae3e, 0xffe9b0; neck = J["neck"][2]; pel = J["pelvis"][2]; knee = J["knee.L"][2]; GOLD = ("gold", .05, .05); print("height", f.h.height)

def mark(t, on, amount=1.):
    """Black stripes with a lit core."""
    t.fill(ink, .55, where=ss(on, .0, .03) * amount); core = ss(on, .118, .140) * amount; t.fill(0x9ffff2, .3, where=core); t.light(glow, 1.35, core)
def hide(t):
    p = t.p; fur(t, white, shade_, k=165); t.shade(.80 + .32 * fbm(p, 12, 3)); w = (fbm(p, 9, 3, 7) - .5); fr = np.abs(p[:, 0]) * ss(-t.n[:, 1], -.2, .3)
    torso = (p[:, 2] > pel) * (off_arm(f, "L", p) > .085) * (off_arm(f, "R", p) > .085); u, k = bands(p[:, 2] + .30 * np.abs(p[:, 0]), w * .05, .058, .20 * ss(np.abs(p[:, 0]) + .10 * (t.n[:, 1] > 0), .045, .12)); mark(t, u * torso)
    for X, s in (("L", 1), ("R", -1)):
        near = p[:, 0] * s > 0
        for limb, pitch in ((f"arm.{X}", .060), (f"fore.{X}", .052)): x, y = limb_xy(f, limb, p); r = reach(f, limb, p); on = near * (off_arm(f, X, p) < .085) * (r > (.05 if limb[0] == "a" else 0)) * (r < 1.); u, k = bands(y, w * .05 + .010 * np.cos(x * 60), pitch, .23 - .16 * ss(np.cos(x * 12), .2, .9)); mark(t, u * on)
        for limb, pitch in ((f"thigh.{X}", .070), (f"shin.{X}", .056)): x, y = limb_xy(f, limb, p); r = reach(f, limb, p); on = near * (p[:, 2] < pel - .02) * (r > 0) * (r < 1.02); u, k = bands(y, w * .05 + .010 * np.cos(x * 60), pitch, .23 - .14 * ss(np.cos(x * 12), .2, .9)); mark(t, u * on)
    wraps(t, f, 0xd9b98a, 0xc9a26c, 2, pitch=.0085, up=.105, near=.13)
    for X, s in (("L", 1), ("R", -1)): r = reach(f, f"shin.{X}", p); a = (p[:, 0] * s > 0) * (r > .74) * (p[:, 2] < knee); t.fill(red, .7, where=a); t.h += .0008 * a * (np.abs((p[:, 2] / .006) % 1 - .5) < .3); t.fill(cream, .6, where=a * (np.abs(r - .77) < .012))
bare(f, "body", lambda c, s: (s("head") < .5) & (s(*both_sides("foot", "toe")) < .5) & (c[:, 2] < neck + .06), hide, 1.25, 5600, kind=(0, 1, 0, 0))
def foot(t): fur(t, white, shade_, (0, -1, -.3)); u, k = bands(t.a["l"] * .27, (fbm(t.p, 9, 3, 7) - .5) * .04, .050, .20 * ss(t.a["h"], .02, .05)); mark(t, u * (t.a["l"] < .75))
paws(f, foot, nails=0x22252b); claws(f, 0x9ffff2, .034, .0066, share=("glowclaw", .04, .04))
def face_(t, x, y, z, on):
    ax = np.abs(x); fur(t, white, shade_, around=((0, -.150 * h_s + cy, -.03 * h_s + cz), .12), k=150); n_ = .012 * (fbm(t.p, 30, 2, 3) - .5); up = (z > .030) * (y < .06); u, k = bands(z + .55 * ax, n_, .026, .20 * ss(ax, .055, .012) * ss(z, .028, .045) + .10 * ss(ax, .004, .02) * ss(ax, .05, .02) * ss(z, .03, .05)); mark(t, u * up)
    ck = (ax > .050) * (z < .040) * (z > -.10); u, k = bands(z - .42 * ax, n_, .032, .24 * ss(ax, .050, .080)); mark(t, u * ck); bk = y > .05; u, k = bands(z, n_ * 2, .045, .22); mark(t, u * bk); mid = (np.exp(-(x / .0036) ** 2)) * up * (z < .085); t.fill(ink, .5, where=mid); t.fill(0xe08a90, .3, where=on("nose")); t.fill(0x26313a, .7, where=on("inner") * .9); t.light(glow, .35, on("inner") * 1.); t.fill(ink, .6, where=on("ear") * (z > .118) * (1 - on("inner"))); t.fill(white, .7, where=on("chin") * .7)
_H = face.Head(f); h_s = 1.10; cy, cz = _H.mid[1] - .004, _H.eye[2]; h = cat(f, face_, h_s, 0x35f0ff, glow=0x17d6e8, white=0xd8e4e6, neck=.076, snarl=1.1); put, c = h["put"], h["c"]; whiskers(f, h); f.add("teeth", f.hold(join(*h["teeth"]), "head"), plain(0xf6efdc, .2), share=("cream", .03, .03))
# Cheek ruffs
ruff = []; rng = np.random.default_rng(2)
for s in (1, -1):
    for i in range(16): a = -62 + 118 * i / 15; r_ = np.radians(a); b0 = put((s * (.092 + .010 * np.cos(r_)), .004 + .024 * (i % 2), -.040 + .072 * np.sin(r_))); d = np.array([s * (.45 + .3 * np.cos(r_)), .55, -.62 + .55 * np.sin(r_)]); l = .062 + .030 * np.cos(r_ + .5) + .012 * rng.random(); ruff.append(curve([b0 - np.array([s * .020, 0, 0]), b0 + d * l * .45, b0 + d * l + (0, 0, -.012)], 7))
f.add("ruff", f.hold(strands(ruff, .0125, .5, 3, .8, 1.1, .3, center=c), "head"), lambda t: (painter(0xb9b9bd, 0xffffff, shine=.6)(t), t.fill(ink, .5, where=.9 * (np.sin(t.a["around"] * 60) > .72) * ss(t.a["t"], .3, .5))), share=("ruff", .22, .22), kind=(0, 0, .6, 0), sharp=70, double=True)

# Headband with long ribbons.
E = put((0, 0, .062)); th = np.linspace(0, 2 * np.pi, 41)[:-1]; src = [p_ for p_ in f.parts if p_.name == "head"][0].geo
from mathutils.bvhtree import BVHTree; from mathutils import Vector
tree = BVHTree.FromPolygons([tuple(q) for q in src.v], [tuple(q) for q in src.triangles()]); ring_ = []
for a in th: d = Vector((np.sin(a), -np.cos(a), 0)); z0 = E[2] - .012 * (1 - np.cos(a)); hit = tree.ray_cast(Vector((d.x * .4, c[1] + d.y * .4, z0)), -d); ring_.append(np.array(hit[0]) if hit[0] else np.array([d.x * .11, c[1] + d.y * .11, z0]))
ring_ = np.array(ring_); 
for _ in range(3): ring_ = (np.roll(ring_, 1, 0) + ring_ * 2 + np.roll(ring_, -1, 0)) / 4
nrm = unit((ring_ - (0, c[1], E[2])) * (1, 1, 0)); hb = tube(ring_ + nrm * .004, .0165, 8, .36, closed=True, up=nrm); f.add("headband", f.hold(hb, "head"), lambda t: (t.fill(red, .7), t.h.__iadd__(.0012 * (np.abs((t.a["t"] * 90 + t.a["around"] * 2) % 1 - .5) < .3)), t.fill(cream, .6, where=(np.abs((t.a["t"] * 20) % 1 - .5) < .10))), kind=(0, .8, 0, 0), density=.9, uv="own")
kn_ = ring_[20] + (0, .016, 0); f.add("knot", f.hold(join(*[lathe([(np.sin(a) * .018, -np.cos(a) * .014) for a in np.linspace(.01, np.pi - .01, 7)], 9, kn_ + (sx * .015, .004, 0), (sx, .3, 0)) for sx in (1, -1)]), "head"), plain(red, .7), share=("redcloth", .04, .04), kind=(0, .8, 0, 0))
for i, (sx, L) in enumerate(((1, .54), (-1, .44))):
    g = tails(f, f"ribbon{i}", kn_ + (sx * .014, .010, 0), (0, 1, .1), .040, L, "head", spread=sx * .10, n=10, sides=1, stiff=.03, drag=.025, fall=(sx * .1, .75, -.72), curl=.05, segments=4, radius=.02); f.add(f"ribbon{i}", g, lambda t: (t.fill(red, .7), t.shade(.8 + .3 * fbm(t.p, 20, 3)), t.fill(cream, .6, where=(np.abs(np.abs(t.a["pv"] - .5) - .36) < .05) + (np.abs((t.a["pu"] * 9) % 1 - .5) < .07) * (t.a["pu"] > .75))), kind=(0, .8, 0, 0), density=.7, double=True, uv="own")

# Souvenir jacket.
hem = pel + .115
def open_(p, s_): r_ = np.maximum(reach(f, "fore.L", p) * (p[:, 0] > 0), reach(f, "fore.R", p) * (p[:, 0] < 0)); fr = p[:, 1] < J["neck"][1] + .015; return np.minimum(np.minimum(np.minimum(neck - .004 - p[:, 2] + .06 * (np.abs(p[:, 0]) > .10), p[:, 2] - hem), .25 * (.58 - r_)), np.where(fr * (np.abs(p[:, 0]) < .15), np.abs(p[:, 0]) - .070 - .035 * ss(p[:, 2], neck - .02, hem), 1.))
jk = fit(f, open_, .022, 8, 1, flat=4); f.layer(jk)
def satin(t):
    p = t.p; bk = t.n[:, 1] > .05; al = reach(f, "arm.L", p) * (p[:, 0] > 0); ar = reach(f, "arm.R", p) * (p[:, 0] < 0); arm = np.maximum(al, ar) * (np.abs(p[:, 0]) > abs(J["shoulder.L"][0]) - .02); fore = np.maximum(reach(f, "fore.L", p) * (p[:, 0] > 0), reach(f, "fore.R", p) * (p[:, 0] < 0)); t.fill(teal, .22); t.fill(0x101318, .22, where=ss(arm, .10, .11)); pipe = np.abs(arm - .10) < .022; t.fill(cream, .4, where=pipe); t.h += .0008 * pipe; t.shade(.72 + .5 * fbm(p, 8, 3)); weave(t, .0012, .00003); creases(t, .0032, 10, (1, 1, .55), 5)
    for X in "LR":
        x, y = limb_xy(f, f"arm.{X}", p); m = (arm > .15) * (arm < .95) * ((p[:, 0] > 0) == (X == "L")); u, k = bands(y, .02 * np.sin(x * 40), .075, .11); t.fill(red, .4, where=m * ss(u, 0, .02) * (np.abs(x - .045) < .055))
    rib = (p[:, 2] < hem + .045) * (arm < .3) + (fore > .42); t.fill(red, .7, where=rib); s_ = np.where(fore > .42, fore * .28 / .008, p[:, 2] / .008); t.fill(cream, .7, where=rib * (np.abs(np.where(fore > .42, (fore - .42) / .16, (p[:, 2] - hem) / .045) - .55) < .13)); t.h += .0010 * rib * (np.abs((np.arctan2(p[:, 0], p[:, 1]) * 60) % 1 - .5) < .25)
    print_on(t, art("stripes-back.png"), .5 - p[:, 0] / .33, (neck - .045 - p[:, 2]) / .33, bk * (arm < .12), .35, 0, .0009); print_on(t, art("stripes-claw.png"), (p[:, 0] - .085) / .085, (neck - .11 - p[:, 2]) / .085, (~bk) * (arm < .1), .35, 0, .0008); zed = (np.abs(np.abs(p[:, 0]) - .070 - .035 * ss(p[:, 2], neck - .02, hem)) < .007) * (p[:, 1] < J["neck"][1]) * (arm < .1); t.fill(gold, .2, 1, where=zed)
f.add("jacket", jk, satin, high=jk, tris=2700, kind=(0, .6, 0, 0), density=1.05, uv="limbs", double=True); f.lining = [red, 0]
def coll(u, v): th_ = np.radians(50 + 260 * u); r_ = .078 + .012 * v; return np.stack([r_ * np.sin(th_) * 1.18, J["neck"][1] + .010 - r_ * np.cos(th_) * 1.06, neck - .022 + .044 * v - .022 * np.abs(np.sin(th_))], 1)
cg = patch(coll, 26, 2); cg.flip() if (cg.normals() * unit((cg.v - (0, J["neck"][1], neck)) * (1, 1, 0))).sum(1).mean() < 0 else None; f.wear(cg); f.add("collar", shell(cg, .007), lambda t: (t.fill(red, .7), t.fill(cream, .7, where=np.abs(t.a["pv"] - .5) < .14), t.h.__iadd__(.001 * (np.abs((t.a["pu"] * 60) % 1 - .5) < .25))), kind=(0, .8, 0, 0), density=.8, tris=240)
# Fight shorts.
tr = trousers(f, pel + .100, knee + .165, lambda d: .010 + .060 * ss(d, .05, 1.), extra=1.05, frames=34, bend=.6); f.layer(tr)
def shorts(t):
    p = t.p; t.fill(red, .25); t.shade(.72 + .5 * fbm(p, 7, 3)); weave(t, .0012, .00003); creases(t, .0024, 8, (1, 1, .5), 3); wb = p[:, 2] > pel + .040; t.fill(0x101318, .5, where=wb); t.h += .0014 * wb * np.abs((p[:, 2] / .012) % 1 - .5) * 2; t.fill(gold, .3, .6, where=np.abs(p[:, 2] - pel - .038) < .004); print_on(t, art("stripes-back.png")[480:570], .5 + p[:, 0] / .15, (pel + .094 - p[:, 2]) / .048, wb * (p[:, 1] < J["pelvis"][1]), .4, 0, .0004)
    for X, s in (("L", 1), ("R", -1)): x, y = limb_xy(f, f"thigh.{X}", p); on = (p[:, 0] * s > 0) * (1 - wb); fl = on * (np.abs(x - .125) < .040 - .02 * np.sin(y * 45)); t.fill(0x101318, .3, where=fl); t.fill(gold, .3, .6, where=on * (np.abs(np.abs(x - .125) - .045 + .02 * np.sin(y * 45)) < .0045)); print_on(t, art("stripes-claw.png"), (x * 1. + .055) / .10, (y - .10) / .10, on, .35, 0, .0006)
    h_ = p[:, 2] < knee + .165 + .012; 
f.add("shorts", tr, shorts, high=tr.subdivide(), tris=2100, kind=(0, .7, 0, 0), density=.9, uv="limbs", double=True)
# Rope over the fists and a red armband with a tassel
for X in "LR": th_ = np.linspace(0, 7, 120); P = f.spot(f"fore.{X}", .66 + .30 * th_ / 7, th_, .0052); f.add(f"rope.{X}", f.wear(rope(P, .0056, 40, 5, .012, 2)), lambda t: (t.fill(0xe2c493, .8), t.shade(.75 + .4 * fbm(t.p, 90, 2))), share=("rope", .05, .05), tris=1500)
g = f.band("arm.L", .30, .36, .026, 1, 20, soft=2); 
f.pose = dict(thigh=.105, shin=.078); tail(f, lambda t: (fur(t, white, shade_, k=120), mark(t, bands(t.a["t"] * .9, 0., .070, .24)[0]), t.fill(ink, .6, where=ss(t.a["t"], .93, .95))), .0185); f.tall = 1.99
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
