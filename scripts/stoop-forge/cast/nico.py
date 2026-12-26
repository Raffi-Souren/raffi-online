"""2 Nico Cruz, Vejigante: a carnival devil's mask pushed up on his head, bat-wing cape, hoop shorts."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import studio; studio.reset()
from kit import *; from tailor import *; from hair import *; from noise import *; from wardrobe import *
from sculpt import Clay, euler, ADD, CUT, KEEP
import atlas, face

f = Fighter(2, "Nico", dict(gender=1, muscle=.88, weight=.36, height=.74, ideal=.9, race=(.42, .06, .52)), {
    "head/head-oval": .5, "chin/chin-bones-incr": .3, "chin/chin-triangle": .35, "cheek/*-cheek-bones-incr": .6, "nose/nose-width2-incr": .3, "nose/nose-hump-incr": .2, "eyes/*-eye-scale-incr": .35, "mouth/mouth-lowerlip-volume-incr": .5, "mouth/mouth-upperlip-volume-incr": .3,
    "arms/*-upperarm-shoulder-muscle-incr": .5, "arms/*-lowerarm-muscle-incr": .5, "hands/*-hand-scale-incr": .8, "legs/*-lowerleg-muscle-incr": .5, "arms/measure-lowerarm-length-incr": .3, "arms/measure-upperarm-length-incr": .3, "torso/torso-vshape-incr": .5,
    "expression/units/caucasian/mouth-corner-puller": .55, "expression/units/caucasian/eyebrows-right-extern-up": .7, "neck/neck-scale-horiz-incr": .4})
J = f.joint; ink, lime, orange, pink, sun, cream, gold = 0x100d16, 0x9be31d, 0xff6a13, 0xe01c80, 0xffc21a, 0xf5ead2, 0xd99a34
H = face.Head(f); E = H.eye; neck = J["neck"][2]; pel = J["pelvis"][2]; knee = J["knee.L"][2]; GOLD = ("gold", .05, .05); print("height", f.h.height)
STRIPES = [atlas.hexed(c) for c in (pink, orange, sun, lime)]

# Hoop shorts over striped tights.
shorts = trousers(f, pel + .075, knee - .015, lambda d: .010 + .062 * ss(d, .05, .9), extra=1.0, frames=34, bend=.8); f.layer(shorts)
def mesh_cloth(t, hole=.0055): p = t.p; d = np.hypot((p[:, 0] / hole) % 1 - .5, (p[:, 2] / hole) % 1 - .5); t.h -= .0004 * (d < .28); t.shade(1 - .16 * (d < .28)); return t
def hoop(t):
    p = t.p; t.fill(ink, .5); t.shade(.8 + .5 * fbm(p, 8, 3)); creases(t, .0016, 9, (1, 1, .3), 6); mesh_cloth(t); lo = p[:, 2] - (knee - .015); s = np.abs(p[:, 0]); out = ss(s, .185, .19) * (np.abs(p[:, 1] - J["hip.L"][1] - .01) < .055); t.fill(lime, .45, where=out); z = (p[:, 2] / .04) % 1; tooth = out * (np.abs(p[:, 1] - J["hip.L"][1] - .01) < .042 * np.abs(z * 2 - 1)); t.fill(pink, .45, where=tooth); hem = lo < .05; t.fill(orange, .45, where=(lo < .046) * (lo > .034)); t.fill(sun, .45, where=(lo < .026) * (lo > .018)); t.fill(ink, .5, where=(lo < .018) * hem)
f.add("shorts", shorts, hoop, high=shorts.subdivide(), tris=2400, kind=(0, .5, 0, 0), density=.85, uv="limbs", double=True)

for X in "LR":
    up, sole = shoe(f, X, height=.19, bulk=1.14, sole=.036, collar=.011); fr = up.frame; flip = 1 if X == "L" else -1
    def kicks(t, flip=flip):
        l, h, s = t.a["l"], t.a["h"], t.a["s"]; t.fill(ink, .42); t.h += .0002 * cells(t.p, 420)[0]; toe = ss(l, .73, .75) * (h > .0); t.fill(lime, .4, where=toe); guard = ss(.024 - h + .03 * ss(l, .8, .95), 0, .003); t.fill(pink, .38, where=guard); t.h += .0012 * guard; flash = (np.abs(((l - .3) * 1.6 + (h - .06) * 7) % .34 - .1) < .05) * (l > .16) * (l < .62) * (h > .02) * (h < .1); t.fill(orange, .36, where=flash); t.h += .001 * flash; back = ss(l, .15, .13) * (h > .02); t.fill(sun, .4, where=back * (h < .085)); tongue = (np.abs(s) < .4) * (l > .2) * (l < .6); t.fill(0x1d1825, .7, where=tongue * (h > .04)); col = ss(h, .125, .13); t.fill(lime, .7, where=col); t.shade(.85 + .3 * fbm(t.p, 40, 3))
    f.add(f"shoe.{X}", up, kicks, high=up, tris=1050, uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"sole.{X}", sole, lambda t: (t.fill(cream, .55), t.fill(pink, .5, where=t.a["h"] < -.022), t.fill(orange, .4, where=(t.a["l"] < .35) * (np.abs(t.a["h"] + .009) < .006))), high=sole, tris=340, density=.75); f.layer(up)
    ties = laces(fr, 6, .021, .0032, .56, .27, probe=f.layers[-1])
    if ties: f.add(f"laces.{X}", f.hold(ties, f"foot.{X}"), plain(cream, .7), share=("lace", .02, .02))

# A loose sleeveless jersey for his town.
bottom = pel - .035; src = f.tights.keep(lambda q: f.tights.v[list(q), 2].max() > bottom - .05 and f.tights.w[list(q)][:, [I["fore.L"], I["fore.R"], I["hand.L"], I["hand.R"], I["head"]]].sum(1).max() < .2).subdivide(1)
scoop = lambda p: np.where(p[:, 1] < J["neck"][1] - .005, np.interp(np.abs(p[:, 0]), [0, .05, .085, .11], [neck - .125, neck - .10, neck - .03, neck + .05]), np.interp(np.abs(p[:, 0]), [0, .05, .09, .11], [neck - .045, neck - .03, neck + .02, neck + .06]))
jersey_in = lambda p, s: np.minimum(np.minimum(armhole(f, p, .0, 1.4), scoop(p) - p[:, 2]), p[:, 2] - bottom); cut = clip(loosen(src, lambda v: .010 + .022 * ss(neck - v[:, 2], .1, .35), 5), jersey_in(src.v, None)); w = cut.w; pin = ss(cut.v[:, 2], neck - .075, neck - .03); jersey = drape(cut, [f.flesh, shorts], pin, 34, tension=16, bend=.5, mass=.3, shrink=-.05); jersey.w = w; f.layer(jersey); front, rear = art("nico-front.png"), art("nico-back.png")
def shirt(t):
    p = t.p; t.fill(ink, .52); t.shade(.8 + .5 * fbm(p, 8, 3)); creases(t, .002, 7, (1, 1, .4), 9); side = ss(np.abs(p[:, 0]), .125, .128) * (p[:, 2] < neck - .2); t.fill(lime, .45, where=side); z = (p[:, 2] / .05) % 1; t.fill(pink, .45, where=side * (np.abs(np.abs(p[:, 0]) - .15) < .02 * np.abs(z * 2 - 1))); mesh_cloth(t); fr = t.n[:, 1] < 0; c = neck - .27
    print_on(t, front, .5 + p[:, 0] / .27, (c + .13 - p[:, 2]) / .27, fr, .42, 0, .0006); print_on(t, rear, .5 - p[:, 0] / .29, (c + .15 - p[:, 2]) / .29, ~fr, .42, 0, .0006); t.fill(orange, .45, where=(p[:, 2] - bottom < .028) * (p[:, 2] - bottom > .014))
f.add("jersey", jersey, shirt, high=jersey, tris=2800, kind=(0, .5, 0, 0), density=1.05, uv="limbs", double=True); f.lining = [0x1b1422, 0]; f.add("binding", trim(f, jersey, .0048, flat=.7, pick=lambda c, p: c[2] > bottom + .1), plain(lime, .45), share=("lime", .04, .04))

# Skin and harlequin tights in one.
tone = 0x9a6238
def legs(t, *_):
    p = t.p
    for X, s in (("L", 1), ("R", -1)):
        a, k, b = J[f"hip.{X}"], J[f"knee.{X}"], J[f"ankle.{X}"]; z = p[:, 2:3]; c = np.where(z > k[2], a + (k - a) * (a[2] - z) / (a[2] - k[2]), k + (b - k) * (k[2] - z) / (k[2] - b[2])); d = p - c; th = np.arctan2(d[:, 0] * s, -d[:, 1]) / (2 * np.pi); on = (p[:, 0] * s > 0) * (p[:, 2] < pel); v = (p[:, 2] / .115 + th * 2) ; i = np.floor(v * 1.0).astype(int) % 4; e = np.minimum(v % 1, 1 - v % 1)
        for j in range(4): t.fill(STRIPES[j], .5, where=on * (i == j))
        t.fill(ink, .5, where=on * (e < .05)); t.h += .0004 * on * (e > .05)
        u, q = (v % 1 - .5), ((th * 6 + v) % 1 - .5); t.fill(ink, .5, where=on * (np.hypot(u * .115, q * .055) < .0095)); t.shade(.9 + .2 * np.sin(p[:, 2] * 5200) * .3, where=on)
    for X in "LR": wraps(t, f, lime, pink, 3, X=X, up=.09)
sk = face.skin(f, tone, 0x5a3217, lips=(0x8a4637, .4, .8), brow=dict(color=0x0d0907, thick=.0066, angry=.001, arch=.0095, low=.0195, strength=1., slit=(.034,)), beard=dict(color=0x120b08, density=.9, side=60, cheek=(-.07, -.082), line=.002, fade=.3, goatee=False, neck=-.128), scalp=dict(color=0x0d0907, front=.055, temple=.044), extra=legs)
skin_left(f, "skin", [jersey_in, lambda p, s: np.minimum(p[:, 2] - knee - .03, pel - p[:, 2] + .06)], sk, 1.35, 6600, overlap=.03)
for X in "LR": face.eyeball(f, X, 0x4a2a14)
beads = []
for X in "LR":
    for k, a in enumerate((.60, .66, .72)): b = f.band(f"fore.{X}", a, a + .001, .004, 1, 16, soft=3); ring = b.v[:16]; beads.append((k, f.wear(join(*[lathe([(0, -.0052), (.0045, -.0028), (.0056, 0), (.0045, .0028), (0, .0052)], 6, q, ring[(i + 1) % 16] - ring[i - 1]) for i, q in enumerate(ring)]))))
for k, c in enumerate((pink, sun, orange)): f.add(f"beads{k}", join(*[g for i, g in beads if i == k]), plain(c, .25), share=(f"bead{k}", .03, .03))

# The mask: papier-mache, dotted by hand, horns everywhere.
m = Clay(); m.ball((0, 0, 0), (.098, .075, .112), .02).ball((0, -.055, -.040), (.058, .062, .040), .035).ball((0, -.045, -.075), (.050, .050, .026), .02)
m.twin(lambda s: (m.ball((s * .044, -.056, .030), (.030, .026, .028), .012, tag="eye"), m.ring((s * .044, -.066, .030), .030, .007, .008, euler(x=80, z=s * 22), tag="lid"), m.stick((s * .015, -.080, .062), (s * .075, -.045, .085), .013, .007, .015, tag="brow"), m.ball((s * .066, -.040, -.022), .026, .025), m.ball((s * .017, -.112, -.028), .013, .012, tag="nose")))
m.slab((0, -.10, -.062), (.052, .05, .0075), .004, .01, op=CUT, tag="mouth"); M = m.mesh((-.13, -.16, -.13), (.13, .10, .14), .0042); tilt = euler(x=-52); at = np.array([0, H.mid[1] - .030, E[2] + .134]); put_ = lambda g: g.scale(.93).turn(tilt).shift(*at); loc = M.v.copy(); M.tag(lx=loc[:, 0], ly=loc[:, 1], lz=loc[:, 2]); put_(M); f.hold(M, "head")
def mache(t):
    x, y, z = t.a["lx"], t.a["ly"], t.a["lz"]; c = t.a["clay"]; t.fill(pink, .3); t.h += .0009 * fbm(np.stack([x, y, z], 1), 70, 3); front_ = y < .01; cheek = np.hypot(np.abs(x) - .066, z + .022) < .026; t.fill(orange, .3, where=cheek * front_); t.fill(sun, .3, where=(np.hypot(np.abs(x) - .066, z + .022) < .014) * front_); t.fill(lime, .3, where=(z < -.078) * front_); t.fill(lime, .3, where=(np.abs(c - 2) < .4)); t.fill(ink, .3, where=(np.abs(c - 3) < .4)); eye = np.hypot(np.abs(x) - .044, z - .030); f_ = y < -.045; t.fill(cream, .2, where=(eye < .0245) * f_); t.fill(orange, .2, where=(eye < .0165) * f_); t.fill(ink, .15, where=(eye < .0085) * f_); t.fill(sun, .3, where=np.abs(c - 4) < .4); t.fill(0x3a0412, .5, where=(np.abs(z + .062) < .0095) * (y < -.055))
    for k, col in enumerate((sun, lime, cream)):
        q = np.stack([x, y, z], 1) * 1.0; d, _, i = cells(q, 62, 5); on = (d < .23) * (np.floor(i * 3) == k) * (eye > .036) * (~cheek) * (np.abs(z + .062) > .016) * (np.abs(c) < .4); t.fill(col, .3, where=on); t.h += .0008 * on
    t.shade(.85 + .25 * fbm(t.p, 40, 3))
f.add("mask", M, mache, high=M, tris=2300, density=1.5); teeth = [lathe([(.0062, 0), (.0048, .010), (.0006, .021)], 6, (x, -.097 + 5.5 * x * x, -.0545), (0, -.1, -1)) for x in np.linspace(-.036, .036, 7)] + [lathe([(.0062, 0), (.0046, .009), (.0006, .018)], 6, (x, -.090 + 5.5 * x * x, -.0705), (0, -.1, 1)) for x in np.linspace(-.030, .030, 6)]
f.add("teeth", f.hold(put_(join(*teeth)), "head"), plain(cream, .3), share=("cream", .03, .03)); horns = []
for s in (1, -1):
    for pts, r in (([(.045, .0, .085), (.085, .0, .135), (.120, .01, .175), (.115, .02, .225), (.085, .025, .255)], .023), ([(.080, .0, .040), (.135, .0, .060), (.180, .01, .062), (.215, .02, .095), (.222, .025, .135)], .019), ([(.085, .0, -.030), (.130, -.005, -.045), (.165, -.005, -.035), (.185, .0, -.005)], .015)): horns.append(tube(curve(np.array(pts) * (s, 1, 1), 13), r * np.linspace(1, .12, 13) ** .8, 8, kind_=len(horns)))
horns.append(tube(curve([(0, -.03, .095), (0, -.055, .135), (0, -.095, .155), (0, -.125, .145)], 11), .017 * np.linspace(1, .12, 11) ** .8, 8)); hg = put_(join(*horns)); f.hold(hg, "head")
def horn(t): a = t.a["t"] * 5 + t.a["around"]; i = np.floor(a) % 2; t.fill(lime, .28); t.fill(sun, .28, where=i); t.fill(orange, .28, where=ss(t.a["t"], .74, .78)); dot = (np.hypot(a % 1 - .5, ((t.a["around"] * 5) % 1 - .5) * .7) < .2) * (t.a["t"] < .74); t.fill(pink, .28, where=dot); t.fill(ink, .3, where=np.abs(a % 1 - .5) > .455); t.h += .0008 * dot; t.shade(.85 + .2 * fbm(t.p, 60, 3))
f.add("horns", hg, horn, uv="own", density=1.1)
rng = np.random.default_rng(6); curls = []; P, Nn = scatter(f, lambda q: (lambda c: f.flesh.w[list(q)][:, 4].mean() > .8 and H.high(c[None])[0] > np.interp(H.turn(c[None])[0], [0, 30, 60, 80, 120, 180], [.050, .048, .036, .034, .03, .0]) and H.high(c[None])[0] < .098)(f.flesh.v[list(q)].mean(0)), 58, 3)
for p, n in zip(P, Nn): curls.append(coil(p - n * .004, n + np.array([0, -.25, .1]) + rng.normal(0, .25, 3), .0085 + .003 * rng.random(), .020 + .014 * rng.random(), 1.6, .0062, 10, 4, rng.random() * 6))
f.add("curls", f.hold(join(*curls), "head"), painter(0x080504, 0x35211a, shine=.45), share=("hair", .3, .36), kind=(0, 0, 1, 0))

# Bat-wing cape under a carnival ruff.
c0 = np.array([0, J["neck"][1] + .005, 0]); ribs = 6; hem = knee - .02; span = np.radians(104)
def wing(u, v):
    th = (u * 2 - 1) * span; sx, sy = np.sin(th), np.cos(th); top = np.stack([.150 * sx, c0[1] + .012 + .085 * sy, neck - .035 - .055 * np.abs(sx) ** 1.5], 1); pt = np.abs(np.sin(u * ribs * np.pi)); low = hem + .11 * pt ** .8 + .10 * np.abs(sx) ** 3; r = .40 + .03 * np.cos(u * ribs * 2 * np.pi); bot = np.stack([r * sx * 1.12, c0[1] + .10 + (r - .06) * sy, low], 1); k = v ** .85; q = top + (bot - top) * np.stack([k, k, v], 1); return q + np.stack([sx, sy, 0 * sx], 1) * (.030 * np.cos(u * ribs * 2 * np.pi) * v + .035 * np.sin(np.pi * v))[:, None]
cape = patch(wing, 48, 14); cape.flip() if (cape.normals() * unit(cape.v - c0 - (0, 0, 1.1))).sum(1).mean() < 0 else None
for i in range(len(cape.v)):
    if cape.a["pv"][i] < .3: q, n, _ = f.nearest(cape.v[i]); d = (cape.v[i] - q) @ n; cape.v[i] += n * max(0, .012 - d)
f.wear(cape); swing(f, "cape", cape, neck - .10, hem, [102, 130, 158, -158, -130, -102], 4, parent="chest", stiff=.05, drag=.035, blend=.7, center=c0)
def bat(t):
    u, v = t.a["pu"], t.a["pv"]; i = np.floor(u * ribs).astype(int); x = u * ribs % 1; edge = np.abs(np.sin(u * ribs * np.pi)); cols = (pink, orange, pink, orange, pink, orange); t.fill(ink, .55)
    for k in range(ribs): t.fill(cols[k], .42, where=(i == k))
    inner_ = (v > .30) * (np.abs(x - .5) < .30 * ss(v, .25, .8)); t.fill(lime, .42, where=inner_); t.fill(ink, .5, where=inner_ * (np.abs(x - .5) < .17 * ss(v, .4, .9)) * (v > .45)); rib_ = np.minimum(x, 1 - x) < .035; t.fill(ink, .4, where=rib_); t.h += .002 * rib_; b = v > .955; t.fill(ink, .4, where=b); t.shade(.8 + .4 * fbm(t.p, 7, 3)); weave(t, .0024, .00008); t.shade(1 - .35 * (1 - ss(v, 0, .25)))
f.add("cape", cape, bat, high=cape.subdivide(), kind=(0, .7, 0, 0), density=.85, uv="own", double=True)
def ruff(u, v): th = u * 2 * np.pi; w = np.sin(th * 13); r = .066 + .070 * v; return np.stack([r * np.sin(th) * 1.12, c0[1] - .012 + (r + .002) * -np.cos(th), neck + .002 - .034 * v + .020 * w * v + .008 * np.sin(np.pi * v) + .012 * np.cos(th) * -1 - .018 * np.abs(np.sin(th)) * v], 1)
for k, (dz, col) in enumerate(((0, lime), (-.016, orange))): r = patch(ruff, 78, 3, wrap_u=True); r.shift(0, 0, dz); r.scale((1 + .10 * k, 1 + .10 * k, 1), (0, c0[1], 0)); r.flip() if r.normals()[:, 2].mean() < 0 else None; f.add(f"ruff{k}", f.hold(r, "chest", .8), (lambda c: lambda t: (t.fill(c, .45), t.fill(pink if c == lime else ink, .4, where=t.a["pv"] > .88), t.shade(.55 + .5 * ss(t.a["pv"], 0, .6)), weave(t)))(col), kind=(0, .7, 0, 0), double=True, uv="own", density=.7)
bells = [lathe([(0, .011), (.0035, .0105), (.004, .008), (.010, .002), (.0112, -.004), (.008, -.010), (0, -.0118)], 10, wing(np.array([k / ribs]), np.array([1.]))[0] + (0, 0, -.010)) for k in range(ribs + 1)]; bg = join(*bells); f.wear(bg, k=3, source=cape); f.add("bells", bg, metal(gold, .22), share=GOLD)
for s in (1, -1): ear = f.nearest(np.array([s * .1, H.mid[1] + .004, E[2] - .034]))[0]; f.add(f"ear{s}", f.hold(tube([ear + (s * .003, 0, -.010) + .011 * np.array([0, np.cos(a), np.sin(a)]) for a in np.linspace(0, 6.283, 13)[:-1]], .0024, 5, closed=True), "head"), metal(gold), share=GOLD)
f.pose = dict(thigh=.10, shin=.065); f.tall = 2.03
atlas.build(f, sys.argv[1], int(os.environ.get("SIZE", 1024)), int(os.environ.get("SS", 1)), int(os.environ.get("AO", 12)))
