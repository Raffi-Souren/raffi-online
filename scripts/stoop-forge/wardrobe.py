"""Garments the fighters share, each hung on the body it is made for."""
import numpy as np
from scipy.spatial import cKDTree
import face
from atlas import hexed, linear
from cloth import drape
from geo import *
from noise import cells, fbm, mix, ss, value
from tailor import *


def metal(color, rough=.26, grain=.35):
    def paint(t): t.fill(color, rough, 1); t.shade(.78 + grain * fbm(t.p, 60)); t.rough += .12 * (fbm(t.p, 34, 3, 5) - .5)
    return paint


def plain(color, rough=.6, noise=.2, metalness=0.):
    def paint(t): t.fill(color, rough, metalness); t.shade(1 - noise * .5 + noise * fbm(t.p, 50))
    return paint


def coat(f, waist, hem, neck=None, sleeve=1.2, gap=None, flare=1.3, ease=.014, rings=7, frames=40, solids=(), shrink=-.05, tension=20, bend=.7, mass=.4, belted=True, lengths=None, hold=None, fine=1, relax=5):
    """A robe, jacket or coat cut from the body and hung. Open at the front by gap(z)."""
    J = f.joint; neck = neck if neck is not None else J["neck"][2] - .008; cut = torso_cut(f, waist, neck, sleeve=sleeve, gap=gap); e = ease if callable(ease) else (lambda v: ease * np.ones(len(v))); cut = loosen(cut, e, relax)
    if hem is not None: cut = pull_down(f, cut, waist, hem, rings, flare, lengths=lengths)
    cut = cut.subdivide(fine); z = cut.v[:, 2]; arm = share(cut, *both_sides("arm", "elbow", "fore", "hand")); top = ss(z, neck - .085, neck - .035) * (1 - ss(arm, .3, .7)); pin = top
    if belted: pin = np.maximum(pin, ss(np.abs(z - waist - .005), .045, .018) * (arm < .2))
    front = (cut.v[:, 1] < J["neck"][1] - .03) & (np.abs(cut.v[:, 0]) < .15) & (z > waist) & (arm < .3); pin = np.maximum(pin, .3 * front)
    pin = np.maximum(pin, cap(f, cut.v) * ss(cut.normals()[:, 2], .1, .5))
    if hold is not None: pin = np.maximum(pin, hold(cut, arm))
    w, a = cut.w, cut.a; g = drape(cut, [f.flesh, *solids], np.clip(pin, 0, 1), frames, tension=tension, bend=bend, mass=mass, shrink=shrink); g.w, g.a = w, a; g.tag(arm=arm); return shoulders(f, g)


def cap(f, v, near=.07, far=.15):
    """1 on the point of each shoulder, fading out."""
    return np.max([1 - ss(np.linalg.norm(v - f.joint[f"shoulder.{X}"] - (0, 0, .045), axis=1), near, far) for X in "LR"], 0)


def shoulders(f, g, times=10):
    """Iron the cloth where a sleeve meets a shoulder, then lift it clear of what is underneath."""
    m = cap(f, g.v, .11, .19); w, a = g.w, g.a; g = g.smooth(times, .5, True, m); g.w, g.a = w, a; g.w = g.w * (1 - m[:, None] * .7) + m[:, None] * .7 * f.wear(Geo(g.v, []), 12).w[:, :g.w.shape[1]] if g.w.shape[1] == len(I) else g.w; return g


def opening(g, hem):
    """The free front edge of a coat, bottom to top to bottom, as a smooth line with the cloth's normal and the way inward."""
    edge = max(rims(g), key=lambda e: len(e[0]))[0]; n0 = g.normals(); low = lambda i: g.v[i, 2] < hem + .03; k0 = max(range(len(edge)), key=lambda k: low(edge[k]) and not low(edge[(k + 1) % len(edge)])); order = edge[k0:] + edge[:k0]; run = [i for i in order if g.v[i, 2] >= hem + .012]; line = curve(g.v[run], step=.022); N = n0[cKDTree(g.v).query(line)[1]]
    for _ in range(5): N[1:-1] = N[:-2] + 2 * N[1:-1] + N[2:]; line[1:-1] = .25 * line[:-2] + .5 * line[1:-1] + .25 * line[2:]
    N = unit(N); T = unit(np.gradient(line, axis=0)); inward = unit(np.cross(N, T)); inward *= 1 if (inward * (g.v[run].mean(0) - line)).sum(1).mean() > 0 else -1; return line, N, inward


def facing(line, N, inward, width, lift=.006, puff=.012, rows=5):
    """A lapel or shawl collar laid along an opening."""
    k = np.arange(len(line)); at = lambda a, i: np.stack([np.interp(i, k, a[:, c]) for c in range(3)], 1); width = np.broadcast_to(width, (len(line),))
    def lay(u, v): i = u * (len(line) - 1); q = np.interp(i, k, width); return at(line, i) + unit(at(inward, i)) * ((v * 1.12 - .12) * q)[:, None] + unit(at(N, i)) * (lift + puff * np.sin(np.pi * np.clip(v, 0, 1)) ** .8 * (q / .05))[:, None]
    g = patch(lay, len(line) - 1, rows); g.flip() if (g.normals() * np.repeat(N, rows + 1, 0)).sum(1).mean() < 0 else None; g.tag(along=np.repeat(np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))], rows + 1)); return g, lay


def cuffs(f, g, width=.06, puff=.006, lift=.007, turned=.3):
    """Turned-back cuffs on the open ends of sleeves."""
    out = {}
    for l, closed in rims(g):
        if not closed or share(g, *both_sides("arm", "elbow", "fore", "hand"))[l].mean() < .5: continue
        q = curve(g.v[l], step=.018, closed=True); X = "L" if q[:, 0].mean() > 0 else "R"; a, b = f.joint[f"elbow.{X}"], f.joint[f"wrist.{X}"]; d = unit(b - a); mid = q.mean(0); o = unit(q - mid - d * ((q - mid) @ d)[:, None]); wrap = lambda x, u: np.stack([np.interp(u * len(q), range(len(q) + 1), np.r_[x[:, k], x[:1, k]]) for k in range(3)], 1); c = patch(lambda u, v: wrap(q, u) - d * ((v - turned) * width)[:, None] + unit(wrap(o, u)) * (lift + puff * np.sin(np.pi * v))[:, None], len(q), 4, wrap_u=True)
        if (c.normals() * np.repeat(o, 5, 0)).sum(1).mean() < 0: c.flip()
        out[X] = f.wear(c, source=g)
    return out


def bare(f, name, where, paint, density=1.3, tris=None, fine=1, uv="skin", kind=(1, 0, 0, 0)):
    """Skin that shows. where(centre, share) keeps polygons."""
    W = f.flesh.w; c = face_mean(f.flesh, f.flesh.v); s = lambda *n: face_mean(f.flesh, W[:, [I[b] for b in n]].sum(1)); g = f.flesh.keep(where(c, s)); return f.add(name, g, paint, uv=uv, density=density, kind=kind, high=g.subdivide(fine) if fine else None, tris=tris)


def lift_off(f, where, ease=.004, relax=3, source=None, fine=0):
    """A close-fitting garment: part of the body, eased and smoothed."""
    src = source or f.flesh; W = src.w; c = face_mean(src, src.v); s = lambda *n: face_mean(src, W[:, [I[b] for b in n]].sum(1)); g = src.keep(where(c, s)); g.uv = None; g.smooth(relax, .5); g.v = g.v + g.normals() * (ease(g.v)[:, None] if callable(ease) else ease); return g.subdivide(fine) if fine else g


def wraps(t, f, color, second=None, every=4, pitch=.017, up=.135, over=1.03, X=None, start=None, near=None):
    """Tape or cloth wound round the hand and wrist."""
    p = t.p; out = np.zeros(t.count)
    for X in ([X] if X else "LR"):
        a, b, k = f.joint[f"elbow.{X}"], f.joint[f"wrist.{X}"], f.joint[f"knuckle.{X}"]; d = unit(b - a); m = (p[:, 0] > 0) if X == "L" else (p[:, 0] < 0); m = m if near is None else m & (off_arm(f, X, p) < near); s = (p - b) @ d; r = p - b - d * s[:, None]; e = unit(np.cross(d, (0, 0, 1))); th = np.arctan2(r @ np.cross(d, e), r @ e) / (2 * np.pi); L = np.linalg.norm(k - b); on = m * ss(s, -up, -up + .004) * (1 - ss(s, L * over, L * over + .004)); x = (s / pitch + th) % 1; turn_ = np.floor(s / pitch + th); t.fill(color, .85, 0, where=on)
        if second is not None: t.fill(second, .8, 0, where=on * (turn_ % every == 0))
        t.h += on * (.0016 * x + .0002 * np.sin(s * 5200)); t.shade(.55 + .5 * ss(x, 0, .28), where=on); t.shade(.85 + .25 * fbm(p, 60), where=on); out = np.maximum(out, on)
    return out


def chain_on(f, pts, size=(.0125, .0095), wire=.0019, n=24, lift=.006, sides=5, ring=8, skin=None):
    """A link chain lying on whatever is worn."""
    q = [f.nearest(p, skin)[0] for p in curve(pts, n)]; m = [f.nearest(p, skin)[1] for p in curve(pts, n)]; return links([a + b * lift for a, b in zip(q, m)], size, wire, sides, ring)


# --- clean cuts -----------------------------------------------------------------

def armhole(f, p, out=.012, tilt=1.1, up=0., drop=.17):
    """Metres inside a sleeveless edge: a plane through each shoulder, leaning towards the ribs."""
    v = np.full(len(p), 1.)
    for X, s in (("L", 1), ("R", -1)): a, b = f.joint[f"shoulder.{X}"], f.joint[f"elbow.{X}"]; n = unit(unit(b - a) + np.array([s * tilt, 0, up])); x = p[:, 0] * s; ribs = np.minimum(a[2] - drop - p[:, 2], abs(a[0]) * 1.02 - x); v = np.minimum(v, np.where(x > 0, np.maximum(out - (p - a) @ n, ribs), 1.))
    return v


def reach(f, limb, p):
    """How far along a limb each point sits: 0 at its start, 1 at its end."""
    a, b, _ = f.limb(limb); d = b - a; return ((p - a) @ d) / (d @ d)


def fit(f, inside, ease=.006, relax=4, fine=1, source=None, flat=0):
    """A close garment cut from the body along inside(p, share) >= 0, measured in metres."""
    src = source or f.flesh; val = lambda g: inside(g.v, lambda *n: share(g, *n)); m = val(src); g = src.keep(lambda q: m[list(q)].max() > -.05); g.uv = None; g = g.subdivide(fine) if fine else g; cut = val(g); n = g.normals()
    for _ in range(relax): n = unit(n + _nbr(g) @ n)
    g.v = g.v + n * (ease(g.v)[:, None] if callable(ease) else ease)
    if flat: g.smooth(flat, .5, keep_edges=False)
    return clip(g, cut)


def _nbr(g):
    from geo import _adjacency
    return _adjacency(g)[0]


def trim(f, g, r=.0035, sides=5, step=.02, flat=1., least=8, lift=0., pick=None):
    """Piping along every open edge of a garment."""
    out = []; n = g.normals()
    for line, closed in rims(g):
        if len(line) < least: continue
        p = g.v[line]
        if pick is not None and not pick(p.mean(0), p): continue
        q = curve(p, step=step, closed=closed); m = n[line][cKDTree(p).query(q)[1]]
        for _ in range(2): q = (np.roll(q, 1, 0) + 2 * q + np.roll(q, -1, 0)) / 4 if closed else np.concatenate([q[:1], (q[:-2] + 2 * q[1:-1] + q[2:]) / 4, q[-1:]])
        out.append(tube(q + m * lift, r, sides, flat, up=m, closed=closed))
    t = join(*out); return f.wear(t, k=4, source=g)


def skin_left(f, name, hidden, paint, density=1.4, tris=5000, keep=None, overlap=.012, kind=(1, 0, 0, 0), fine=0, uv="skin", source=None):
    """The body, minus whatever lies under these garments."""
    g = (source or f.flesh).copy(); s = lambda *n: share(g, *n); v = np.full(len(g.v), .05)
    for test in hidden: v = np.minimum(v, overlap - test(g.v, s))
    if keep is not None: v = np.minimum(v, keep(g.v, s))
    if uv == "skin":
        # Cut on whole polygons so the source's texture islands survive.
        g = g.keep(lambda q: v[list(q)].max() > 0)
    else: g = clip(g, v)
    return f.add(name, g, paint, uv=uv, density=density, kind=kind, high=g.subdivide(1), tris=tris)


def slick(f, line, toward, dark, light, lift=.005, shine=.3, tris=900, name="slick", relief=.0011, part=None, line_paint=1.):
    """Hair pulled tight over the skull towards a point."""
    H = face.Head(f); ins = lambda p, s: np.minimum((H.high(p) - np.interp(H.turn(p), *line)) * H.unit, (s("head", "neck") - .5) * .05); g = fit(f, ins, lift, 3, 1); toward = np.asarray(toward, float)
    def paint(t):
        d = toward - t.p if toward.ndim == 1 else toward[cKDTree(toward).query(t.p)[1]] - t.p; d = d - t.n * (d * t.n).sum(1, keepdims=True); k = face.strands(t.p, d, 900, 14, 7); k2 = face.strands(t.p, d, 340, 9, 9); from atlas import hexed; t.rgb[:] = mix(hexed(dark), hexed(light), np.clip(ss(.55 * k + .45 * k2, .3, .75), 0, 1)); t.h += relief * (.6 * k + .8 * k2); t.rough[:] = shine + .14 * (1 - k)
        if part is not None: m = np.exp(-(part(t.p) / .0016) ** 2); t.shade(1 - .7 * m); t.h -= .0016 * m
    f.hold(g, "head"); f.add(name, g, paint, kind=(0, 0, 1, 0), tris=tris, high=g, density=1.5); return g


def pagoda(f, g, X, out=.05, up=.035, n=22):
    """A pointed shoulder that flares from an armhole."""
    s = 1 if X == "L" else -1; line = max((l for l, c in rims(g) if c and g.v[l][:, 0].mean() * s > .08), key=len); q = curve(g.v[line], n, closed=True); c = q.mean(0); a = unit(f.joint[f"elbow.{X}"] - f.joint[f"shoulder.{X}"]); hi = ss((q - c) @ np.array([0, 0, 1.]), .0, .06)
    def lay(u, v): k = (u * n).astype(int) % n; r = q[k]; o = unit(r - c); h = hi[k]; return r + (np.array([s, 0, 0]) * (out * (.25 + .75 * h))[:, None] + np.array([0, 0, 1.]) * (up * h ** 1.5 * v)[:, None] + o * (.01 * np.sin(np.pi * v))[:, None]) * v[:, None]
    p = patch(lay, n, 4, wrap_u=True); p.flip() if (p.normals() * unit(p.v - c - np.array([s * .03, 0, 0]))).sum(1).mean() < 0 else None; return f.wear(p, source=g)


def tails(f, name, at, out, width, length, parent="pelvis", spread=.0, n=8, sides=2, stiff=.12, drag=.05, fall=(0, 0, -1), curl=.02, taper=.0, segments=3, radius=.015):
    """A hanging ribbon on its own chain. at: root; out: the way it faces."""
    at, out, fall = np.asarray(at, float), unit(out), unit(fall); side = unit(np.cross(fall, out)); P = np.stack([at + fall * length * t + out * curl * np.sin(np.pi * t * 1.3) + side * spread * t for t in np.linspace(0, 1, n + 1)]); f.chain(name, curve(P, segments + 1), parent, stiff, drag, radius)
    def lay(u, v): k = u * n; p = np.stack([np.interp(k, range(n + 1), P[:, c]) for c in range(3)], 1); w = width * (1 - taper * u); return p + side * ((v - .5) * w)[:, None] + out * (.10 * width * np.cos((v - .5) * np.pi))[:, None]
    g = patch(lay, n, sides); g.flip() if (g.normals() @ out).mean() < 0 else None; f.hang(g, name, g.a["pu"]); return g


def spokes(f, name, g, center, r0, r1, count=8, stiff=.35, drag=.12, parent="pelvis", segments=1, radius=.012, heavy=.3):
    """Chains that run outwards like spokes, for stiff skirts the legs can push up."""
    c = np.asarray(center, float); d = g.v - c; th = np.arctan2(d[:, 0], -d[:, 1]); r = np.linalg.norm(d[:, :2], axis=1); W = np.zeros((len(g.v), count)); step = 2 * np.pi / count
    for i in range(count):
        a = i * step + step / 2; near = np.abs((th - a + np.pi) % (2 * np.pi) - np.pi); m = near < step * .5; pts = []
        for q in np.linspace(r0, r1, segments + 1): k = m & (np.abs(r - q) < .05); z = g.v[k, 2].mean() if k.any() else c[2]; pts.append((c[0] + q * np.sin(a), c[1] - q * np.cos(a), z))
        f.chain(f"{name}{i}", pts, parent, stiff, drag, radius, heavy); W[:, i] = np.clip(1 - near / step, 0, 1)
    W /= W.sum(1, keepdims=True); x = (r - r0) / (r1 - r0); new = np.zeros((len(g.v), f.width))
    for i in range(count): t = Geo(g.v, []); f.hang(t, f"{name}{i}", x); new += t.w * W[:, i:i + 1]
    on = ss(x, -.1, .18)[:, None]; f.hold(g, parent); g.w = g.w * (1 - on) + new * on; return g


def rope(pts, r, twist=26, sides=6, step=.006, plies=3):
    """A twisted gold rope."""
    p = curve(pts, step=step); t, n, b = frames(p); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; out = []
    for k in range(plies): a = L * twist + 2 * np.pi * k / plies; out.append(tube(p + (n * np.cos(a)[:, None] + b * np.sin(a)[:, None]) * r * .55, r * .62, sides, caps=False))
    return join(*out)


def puff(f, at, r, count=80, seed=1, coil_r=.010, wire=.0068, squash=(1, 1, 1)):
    """A cloud of tight curls: a rough ball with springs all over it."""
    from hair import coil
    rng = np.random.default_rng(seed); g = lathe([(np.sin(a) * r * .9, -np.cos(a) * r * .9) for a in np.linspace(.02, np.pi - .02, 11)], 18, (0, 0, 0)); g.flip() if (g.normals() * g.v).sum(1).mean() < 0 else None; g.v *= 1 + .10 * (fbm(g.v, 34, 2, seed)[:, None] - .5); g.uv = [[(np.arctan2(g.v[i, 1], g.v[i, 0]) / 6.283 + .5, .62 + .3 * (g.v[i, 2] / r)) for i in q] for q in g.f]; k = np.arange(count) + .5; ph = np.arccos(1 - 2 * k / count); th = np.pi * (1 + 5 ** .5) * k; d = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1); out = [Geo(g.v, g.f, {}, None, g.uv)]
    for q in d: out.append(coil(q * r * .74, q + rng.normal(0, .3, 3), coil_r * (.8 + .5 * rng.random()), r * (.34 + .16 * rng.random()), 1.7, wire, 10, 4, rng.random() * 6, .8))
    for x in out: x.a = {}
    return join(*out).scale(squash).shift(*at)


def limb_xy(f, limb, p):
    """Points unrolled from a limb: metres round it (0 at the front, + outwards) and metres along it."""
    a, b, front = f.limb(limb); d = unit(b - a); q = p - a; y = q @ d; r = q - y[:, None] * d; fr = unit(front - d * front.dot(d)); side = np.cross(d, fr) * (-1 if limb.split(".")[0] in ("torso", "neck", "head") else 1); side = -side if limb.endswith(".R") else side; side = side if limb.split(".")[0] in ("torso", "neck", "head") else -side; R = np.linalg.norm(r, axis=1); return np.arctan2(r @ side, r @ fr) * np.clip(R, .02, .09), y


def stars(t, x, y, nodes, edges, on, color=0xffd27a, glow=0xffa53a, wire=.0013, dot=.0052, power=1.):
    """A constellation: thin lit lines between four-pointed stars."""
    N = np.array([tuple(q) + (1.,) * (3 - len(q)) for q in nodes], float); d = np.full(len(x), 9.)
    for i, j in edges: a, e = N[i, :2], N[j, :2] - N[i, :2]; k = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / (e @ e), .12, .88); d = np.minimum(d, np.hypot(x - a[0] - k * e[0], y - a[1] - k * e[1]))
    m = on * (d < wire) * .75
    for n in N: s = dot * (n[2] if len(n) > 2 else 1); u, v = np.abs(x - n[0]) / s, np.abs(y - n[1]) / s; m = np.maximum(m, on * (np.sqrt(u) + np.sqrt(v) < 1.25)); m = np.maximum(m, on * (np.hypot(u, v) < .42))
    t.fill(color, .3, 0, where=m); t.light(glow, power, m); return m


def off_arm(f, X, p):
    """Distance from an arm's bones, for paint that must stay on it."""
    J = f.joint; pts = [J[f"shoulder.{X}"], J[f"elbow.{X}"], J[f"wrist.{X}"], J[f"wrist.{X}"] + (J[f"wrist.{X}"] - J[f"elbow.{X}"]) * .8]; d = np.full(len(p), 9.)
    for a, b in zip(pts, pts[1:]): e = b - a; k = np.clip((p - a) @ e / (e @ e), 0, 1); d = np.minimum(d, np.linalg.norm(p - a - k[:, None] * e, axis=1))
    return d
