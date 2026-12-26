"""Fur, claws, paws, tails and heads for the animal fighters."""
import numpy as np
from kit import *; from tailor import *; from hair import *; from noise import *; from wardrobe import *
from sculpt import Clay, euler, ADD, CUT, KEEP
import face


def fur(t, light, dark, flow=(0, 0, -1), k=170, long=7, depth=.0011, around=None, rough=.8, soft=.55):
    """Short hair lying one way. around=(point, radius) combs it out from a point instead."""
    a, b = hexed(light) if np.ndim(light) == 0 else light, hexed(dark) if np.ndim(dark) == 0 else dark
    if around is not None: d = t.p - np.asarray(around[0], float); r = np.linalg.norm(d, axis=1); q = d / np.maximum(r, 1e-4)[:, None] * around[1] * k + (r * k / long)[:, None]
    else: w = unit(flow); y = t.p @ w; q = (t.p - y[:, None] * w + (y / long)[:, None] * w) * k
    s = value(q, 1, 3) * .6 + value(q * 2.1, 1, 5) * .4; big = fbm(t.p, 9, 3, 4); t.rgb[:] = mix(b, a, np.clip(ss(s * soft + big * (1 - soft), .18, .68), 0, 1)[:, None] if np.ndim(a) == 1 else np.clip(ss(s * soft + big * (1 - soft), .18, .68), 0, 1)[:, None]); t.h += depth * s; t.shade(.74 + .42 * s); t.rough[:] = rough; return s


def bands(x, warp, pitch, width):
    """Tapering stripes: positive inside."""
    u = (x + warp) / pitch; return width - np.abs(u - np.floor(u) - .5), np.floor(u).astype(int)


def claws(f, color=0xe8e2d2, length=.030, r=.0065, share=("claw", .04, .04), gold_=False):
    out = []
    for X in "LR":
        h = f.hand[X]
        for k in range(2, 6): j = h["joint"][k][1]; d = unit(h["out"] * 1. - h["palm"] * .1); s = j + h["out"] * .004 - h["palm"] * .004; g = tube(curve([s, s + d * length * .55 - h["palm"] * .004, s + d * length + h["palm"] * .008], 6), r * np.array([1., .95, .82, .62, .38, .08]), 6); out.append(f.hold(g, f"hand.{X}"))
    f.add("claws", join(*out), metal(color, .2) if gold_ else plain(color, .25), share=share, density=.8)


def paws(f, paint, nails=0xe8e2d2, height=.105, bulk=1.22, share=("claw", .04, .04), gold_=False):
    out = []
    for X in "LR":
        up, sole = shoe(f, X, height=height, bulk=bulk, sole=.012, wedge=.002, length=.97); f.layer(up); J = f.joint; A, T = J[f"ankle.{X}"], J[f"tip.{X}"]; fw = unit((T - A) * (1, 1, 0)); sd = np.cross((0, 0, 1), fw); L = up.a["l"]; tip = up.v[np.argmax((up.v - A) @ fw)]
        def toes(t, sd=sd, A=A): paint(t); x = (t.p - A) @ sd; g = np.exp(-(((x / .0235) % 1 - .5) / .09) ** 2) * ss(t.a["l"], .74, .84); t.h -= .003 * g; t.shade(1 - .55 * g)
        f.add(f"paw.{X}", up, toes, high=up, tris=820, kind=(0, 1, 0, 0), uv=lambda g: (face_mean(g, g.a["s"]) > 0).astype(int)); f.add(f"pad.{X}", sole, plain(0x1a1312, .7), high=sole, tris=200, density=.4)
        for k in range(4): x = (k - 1.5) * .0235; q = A + sd * x; best = up.v[np.argmax((up.v - A) @ fw - 6 * np.abs((up.v - A) @ sd - x))]; s = best + (0, 0, .004) - fw * .008; out.append(f.hold(tube(curve([s, s + fw * .018 + (0, 0, .001), s + fw * .028 - (0, 0, .010)], 5), .0062 * np.array([1, .95, .75, .45, .08]), 6), f"toe.{X}"))
    f.add("nails", join(*out), metal(nails, .2) if gold_ else plain(nails, .25), share=share, density=.8)


def tail(f, paint, r=.022, points=None, tuft=None, tip=None, name="tail"):
    p0 = f.joint["pelvis"] + (0, .115, .055); P = points or [p0, p0 + (0, .10, -.02), p0 + (0, .24, -.16), p0 + (0, .33, -.36), p0 + (.02, .44, -.50), p0 + (.03, .57, -.46), p0 + (.02, .63, -.34)]; c = curve([np.asarray(p, float) for p in P], 26); f.chain(name, curve(P, 6), "pelvis", .10, .035, r, .15); g = tube(c, r * (1 - .35 * np.linspace(0, 1, 26)) * (1 + .5 * ss(np.linspace(0, 1, 26), .1, 0)), 10); f.hang(g, name, g.a["t"]); f.add(name, g, paint, kind=(0, 1, 0, 0), density=.7, uv="own")
    if tuft: e = c[-1]; d = unit(c[-1] - c[-3]); side = unit(np.cross(d, (1, 0, .1))); up = np.cross(side, d); L = [[e - d * .05, e - d * .02 + (side * np.cos(a) + up * np.sin(a)) * .034, e + d * .05 + (side * np.cos(a) + up * np.sin(a)) * .040, e + d * (.12 + .03 * np.sin(a * 3)) + (side * np.cos(a) + up * np.sin(a)) * .008] for a in np.linspace(0, 2 * np.pi, 15)[:-1]]; g = strands([curve(q, 8) for q in L], .017, .45, 3, .5, 1.1, .45, center=e); f.hang(g, name, 1.); f.add(name + "tuft", g, painter(*tuft), share=("hair", .3, .36), kind=(0, 0, 1, 0), sharp=70, double=True)
    return c


def cat(f, paint, scale=1.16, iris=0xffb21e, glow=None, ear=1., lift=0., snarl=1., white=0xd98a1a, neck=.080, eyes=1.7):
    """A big cat's head on a human neck: brow, muzzle, nose, chin, ears, an open snarl."""
    J = f.joint; H = face.Head(f); c = np.array([0, H.mid[1] - .004, H.eye[2] + lift]); m = Clay(); two = m.twin
    m.ball((0, .014, .030), (.102, .112, .094), .02).ball((0, -.062, .032), (.072, .046, .034), .03); two(lambda s: (m.ball((s * .066, -.034, -.040), (.048, .058, .056), .03), m.stick((s * .012, -.112, .028), (s * .070, -.080, .046), .0135, .0125, .014, tag="brow")))
    m.ball((0, -.096, -.036), (.054, .064, .043), .022).stick((0, -.070, .026), (0, -.148, -.004), .031, .026, .02); two(lambda s: m.ball((s * .0265, -.144, -.040), (.034, .033, .0275), .010, tag="pad"))
    m.ball((0, -.104, -.092), (.044, .052, .026), .014, tag="chin"); m.ball((0, -.140, -.098), (.026, .020, .018), .014, tag="chin"); m.stick((0, .030, -.030), (0, .046, -.215), neck, neck * 1.14, .04)
    two(lambda s: m.ball((s * .0405, -.114, .0095), (.0215, .020, .0098), .005, euler(y=-s * 20), op=CUT, tag="socket")); m.stick((0, -.160, -.0675), (0, -.095, -.0675), .0135 * snarl, .012 * snarl, .004, op=CUT, tag="mouth"); two(lambda s: (m.stick((0, -.164, -.067), (s * .044, -.104, -.060), .0120 * snarl, .0085 * snarl, .004, op=CUT, tag="mouth"), m.ball((s * .012, -.181, -.018), (.0055, .008, .0038), .002, euler(z=-s * 30), op=CUT, tag="nostril")))
    m.ball((0, -.172, -.015), (.0250, .0125, .0145), .004, tag="nose"); m.stick((0, -.181, -.026), (0, -.177, -.046), .003, .003, .003, op=CUT, tag="nostril")
    two(lambda s: (m.ball((s * .070 * ear, .022, .112), (.033, .016, .038), .012, euler(y=s * 26, z=-s * 18), tag="ear"), m.ball((s * .072 * ear, .006, .115), (.021, .016, .027), .006, euler(y=s * 26, z=-s * 18), op=CUT, tag="inner")))
    g = m.mesh((-.16, -.20, -.24), (.16, .17, .19), .0042); p = g.v.copy(); g.tag(lx=p[:, 0], ly=p[:, 1], lz=p[:, 2]); g.scale(scale).shift(*c); f.hold(g, "head", ss(p[:, 2], -.19, -.10)); names = {n: i for i, n in enumerate(m.names)}
    def coat_(t):
        x, y, z = t.a["lx"], t.a["ly"], t.a["lz"]; on = lambda n: np.abs(t.a["clay"] - names[n]) < .5; paint(t, x, y, z, on); so = on("socket"); t.fill(0x0a0605, .3, where=so); rim = np.exp(-((np.hypot((np.abs(x) - .0405) / .0250, (z - .0095 - .34 * (np.abs(x) - .0405)) / .0128) - 1) / .16) ** 2) * (y < -.05); t.fill(0x0a0605, .45, where=np.clip(rim * 1.2, 0, 1)); t.fill(0x3a0b0d, .3, where=on("mouth")); t.shade(.55, where=on("mouth") * ss(y, -.15, -.11)); t.fill(0x050304, .4, where=on("nostril")); lip = np.exp(-((z + .0545 - .16 * np.abs(x)) / .0022) ** 2) * (y < -.09) * (np.abs(x) < .052); t.fill(0x120808, .4, where=lip * .8)
        w = on("pad") * (value(np.stack([x * 230, z * 230, x * 0], 1), 1, 8) > .80); t.fill(0x1a100c, .6, where=w * .8)
    f.add("head", g, coat_, high=g, tris=4200, density=1.5, kind=(0, 1, 0, 0)); put = lambda q: np.asarray(q, float) * scale + c
    keep = {X: J[f"eye.{X}"].copy() for X in "LR"}
    for X, s in (("L", 1), ("R", -1)): J[f"eye.{X}"] = put((s * .0400, -.0955, .0095)); face.eyeball(f, X, iris, r=.0185 * scale, white=white, glow=glow, size=eyes, slit=False)
    J.update({f"eye.{X}": v for X, v in keep.items()}); teeth = []
    for s in (1, -1): teeth += [tube(curve([put((s * .0190, -.163, -.054)), put((s * .0200, -.168, -.071)), put((s * .0185, -.163, -.0895))], 6), .0066 * scale * np.array([1, .98, .85, .62, .36, .06]), 6), tube(curve([put((s * .0255, -.144, -.082)), put((s * .0265, -.151, -.069)), put((s * .0255, -.149, -.057))], 5), .0052 * scale * np.array([1, .95, .7, .4, .06]), 6)] + [box((.0052 * scale, .005, .0075 * scale), .4, put((s * x_, -.166 + .02 * abs(x_) / .01 * .1, -.0560))) for x_ in (.0032, .0088)]
    return dict(c=c, put=put, scale=scale, teeth=teeth, H=H)


def whiskers(f, h, color=0xf4efe4, n=5):
    out = []
    for s in (1, -1):
        for k in range(n): a = h["put"]((s * (.040 + .003 * (k % 2)), -.150, -.036 - .006 * k)); d = np.array([s * 1., -.10 - .05 * k, .22 - .16 * k]); L = .095 - .006 * k; out.append(tube(curve([a, a + d * L * .5 + (0, 0, .004), a + d * L + (0, .02, -.012)], 5), .0011 * np.array([1, .95, .8, .5, .2]), 3))
    f.add("whiskers", f.hold(join(*out), "head"), plain(color, .4), share=("whisker", .03, .03), density=.5)
