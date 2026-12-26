"""Hair as solid locks: swept clumps, braids, locs, curls and fur."""
import numpy as np
from geo import *
from noise import fbm, mix, ss, value
from atlas import hexed


def lock(points, r, sides=6, n=9, flat=.55, taper=1.4, root=.8, up=None, twist=0, tip=.02):
    """One clump: wide in the body, drawn to a point."""
    p = curve(points, n); t = np.linspace(0, 1, n); k = (root + (1 - root) * ss(t, 0, .25)) * (1 - ss(t, .35, 1) ** taper * (1 - tip)); g = tube(p, r * k, sides, flat, up, twist=np.asarray(twist) * t, profile=lambda a: 1 + .12 * np.cos(3 * a)); return strip(g, sides, n)


def strip(g, sides, n):
    """Lay every clump on the same strip of texture: around, then root to tip."""
    uv = []
    for i in range(n - 1):
        for q in range(sides): uv.append([(q / sides, i / (n - 1)), ((q + 1) / sides, i / (n - 1)), ((q + 1) / sides, (i + 1) / (n - 1)), (q / sides, (i + 1) / (n - 1))])
    rest = len(g.f) - len(uv)
    for k in range(rest): e = .004 if k == 0 else .996; m = len(g.f[len(uv)]); uv.append([(j / m, e) for j in range(m)])
    g.uv = uv; return g


def braid(points, r, n=60, sides=5, plaits=3, turns=None, taper=.55, lump=.0):
    """Three strands crossing over one another."""
    p = curve(points, n); t, a, b = frames(p); L = np.linalg.norm(np.diff(p, axis=0), axis=1).sum(); turns = turns or L / (r * 5.2); s = np.linspace(0, 1, n); w = r * (1 - taper * s ** 1.5); out = []
    for k in range(plaits):
        h = 2 * np.pi * (turns * s + k / plaits); q = p + a * (np.sin(h) * w * .62)[:, None] + b * (np.sin(2 * h) * w * .36)[:, None]; out.append(strip(tube(q, w * .56, sides, .85), sides, n))
    return join(*out)


def loc(points, r, n=12, sides=6, taper=.35, seed=0, tip=.55):
    """A rope lock with a slightly uneven body."""
    p = curve(points, n); s = np.linspace(0, 1, n); k = r * (1 - taper * s) * (.9 + .25 * value(s * 9 + seed * 7.1, 1, seed)); k[-1] *= tip; return strip(tube(p, k, sides, .92), sides, n)


def coil(at, direction, r, length, turns=2.5, wire=.006, n=26, sides=5, seed=0, flat=.8):
    """A springy curl growing out of the scalp."""
    d = unit(direction); u = unit(np.cross(d, (.3, .5, .8))); v = np.cross(d, u); s = np.linspace(0, 1, n); h = 2 * np.pi * turns * s + seed; q = np.asarray(at, float) + d * (s * length)[:, None] + (u * np.cos(h)[:, None] + v * np.sin(h)[:, None]) * (r * np.sin(np.pi * np.clip(s * .8 + .2, 0, 1)))[:, None]; return strip(tube(q, wire * (1 - .4 * s), sides, flat), sides, n)


def painter(dark, light, tip=None, tips=(.6, 1), shine=.42, lines=46, relief=.0009, glow=None, streak=None):
    """Strand lines, a root shadow and lighter ends on the shared strip."""
    a, b = hexed(dark), hexed(light)
    def paint(t):
        x, y = t.a["around"], t.a["t"]; c = np.cos(x * 2 * np.pi), np.sin(x * 2 * np.pi); q = np.stack([c[0] * lines / 6.3, c[1] * lines / 6.3, y * 2.4], 1); fine = value(q, 1, 3) * .6 + value(q * (2.3, 2.3, 1.3), 1, 5) * .4; t.rgb[:] = mix(a, b, np.clip(ss(fine, .25, .8) * (.35 + .75 * y) + .1 * y, 0, 1)); t.h += relief * fine * (1 - .6 * y)
        if tip is not None: t.fill(tip, where=ss(y + .12 * (fine - .5), *tips))
        if streak is not None: t.fill(streak[0], where=streak[1] * ss(fine, .55, .7))
        if glow is not None: t.light(glow[0], glow[1], ss(y + .2 * (fine - .5), glow[2], 1))
        t.shade(.34 + .66 * ss(y, 0, .3)); t.up[:] = .45 + .55 * ss(y, 0, .35); t.rough[:] = shine + .16 * (1 - fine)
    return paint


def scatter(f, region, count, seed=1, skin=None):
    """Even points over part of the skin: positions and normals."""
    g = (skin or f.flesh).keep(region); t = g.triangles(); n = g.normals(); rng = np.random.default_rng(seed); A = np.linalg.norm(np.cross(g.v[t[:, 1]] - g.v[t[:, 0]], g.v[t[:, 2]] - g.v[t[:, 0]]), axis=1); k = rng.choice(len(t), count * 14, p=A / A.sum()); b = rng.dirichlet((1, 1, 1), len(k)); P = np.einsum("ij,ijk->ik", b, g.v[t[k]]); N = unit(np.einsum("ij,ijk->ik", b, n[t[k]])); gap = np.sqrt(A.sum() / 2 / count) * .86; keep = []
    from scipy.spatial import cKDTree
    while len(keep) < count and gap > 1e-4:
        keep = []; pts = []; tree = None
        for i in range(len(P)):
            if all(np.linalg.norm(P[i] - q) > gap for q in pts[-4000:]): pts.append(P[i]); keep.append(i)
            if len(keep) == count: break
        gap *= .93
    return P[keep], N[keep]


def comb(f, P, N, toward, length, height, rise=.3, wave=0., seed=0, n=8, steps=14, droop=0., free=None, skin=0):
    """Paths that grow out of the scalp and lie along a direction.

    toward(p, s) gives the way the hair is swept at a point and a fraction of
    its length; length and height are per root; free is the fraction after
    which a lock leaves the head and simply falls.
    """
    rng = np.random.default_rng(seed); out = []; length = np.broadcast_to(length, (len(P),)); height = np.broadcast_to(height, (len(P),)); base = f.layers[skin]
    from mathutils import Vector
    for i, (p, nrm) in enumerate(zip(P, N)):
        q = p.copy(); m = nrm.copy(); path = [p - nrm * .007]; ds = length[i] / steps; k = rng.normal(0, 1, 3); ph = rng.random() * 6.3
        for j in range(1, steps + 1):
            s = j / steps; d = np.asarray(toward(q, s), float) + k * .12
            if free is not None and s > free: q = path[-1] + unit(d + np.array([0, 0, -droop * (s - free) * 6])) * ds; path.append(q); continue
            d = d - m * d.dot(m); q = q + unit(d) * ds; hit = base.find_nearest(Vector(q)); q, m = np.array(hit[0]), unit(np.array(hit[1]) * .6 + m * .4); side = np.cross(m, unit(d)); lift = height[i] * (1 - (1 - min(s / rise, 1)) ** 2) * (1 - .35 * max(s - .6, 0) / .4); path.append(q + m * lift + side * wave * np.sin(s * 7 + ph) * s)
        out.append(curve(np.array(path), n))
    return out


def ribbons(paths, width, flat=.34, sides=5, ups=None, seed=0, root=.55, taper=1.3, twist=.25, center=None):
    """Flat locks along combed paths, turned to lie on the head."""
    rng = np.random.default_rng(seed); width = np.broadcast_to(width, (len(paths),)); out = []
    for i, p in enumerate(paths):
        n = len(p); up = unit(p - center) if center is not None else None; t = np.linspace(0, 1, n); k = (root + (1 - root) * ss(t, 0, .3)) * (1 - ss(t, .45, 1) ** taper * .94); g = tube(p, width[i] * k, sides, flat, up, twist=rng.normal(0, twist) * t, profile=lambda a: 1 + .1 * np.cos(4 * a)); out.append(strip(g, sides, n))
    return join(*out)


def strands(paths, width, crown=.42, seed=0, root=.6, taper=1.2, start=.4, center=None, ups=None, lean=.35):
    """Light ribbons with a raised middle: two faces across, drawn from both sides."""
    rng = np.random.default_rng(seed); width = np.broadcast_to(width, (len(paths),)); V, Fs, UV, T, A = [], [], [], [], []; b = 0
    for i, p in enumerate(paths):
        n = len(p); t = unit(np.gradient(p, axis=0)); up = unit(p - center) if center is not None else (np.asarray(ups[i], float) if ups is not None else frames(p)[1]); side = unit(np.cross(t, up)); up = np.cross(side, t); s = np.linspace(0, 1, n); a = rng.normal(0, lean) + rng.normal(0, lean) * s; side, up = side * np.cos(a)[:, None] + up * np.sin(a)[:, None], up * np.cos(a)[:, None] - side * np.sin(a)[:, None]
        w = width[i] * (root + (1 - root) * ss(s, 0, .3)) * (1 - ss(s, start, 1) ** taper * .97); V.append(np.stack([p - side * w[:, None], p + up * (w * crown)[:, None], p + side * w[:, None]], 1).reshape(-1, 3)); u0 = rng.random() * .5
        for k in range(n - 1):
            for c in range(2): Fs.append((b + k * 3 + c, b + (k + 1) * 3 + c, b + (k + 1) * 3 + c + 1, b + k * 3 + c + 1)); UV.append([(u0 + c * .25, s[k]), (u0 + c * .25, s[k + 1]), (u0 + c * .25 + .25, s[k + 1]), (u0 + c * .25 + .25, s[k])])
        T.append(np.repeat(s, 3)); A.append(np.tile([0, .5, 1], n)); b += n * 3
    g = Geo(np.concatenate(V), Fs, dict(t=np.concatenate(T), across=np.concatenate(A)), None, UV)
    if center is not None and (g.normals() * unit(g.v - center)).sum(1).mean() < 0: g.flip()
    return g


def field(f, part=None, back=1., side=0., down=0., spread=.6):
    """A combing direction: away from the face, spreading round the skull."""
    def go(q, s): return np.array([side + spread * q[0] * 8, back, -down * s])
    return go


def pulled(f, line, knot, count=120, width=.0085, lift=.005, seed=3, wave=.002, n=7, crown=.45, short=1., region=None, over=.0, edge=None):
    """Hair drawn from the hairline to a point, lying close to the skull. Returns strands bound for the head."""
    import face
    H = face.Head(f); knot = np.asarray(knot, float); knots = knot if knot.ndim == 2 else knot[None]
    ok = region or (lambda q: (lambda c: f.flesh.w[list(q)][:, 4].mean() > .6 and H.high(c[None])[0] > np.interp(H.turn(c[None])[0], *line))(f.flesh.v[list(q)].mean(0)))
    if edge: whole = ok; ok = lambda q: whole(q) and (lambda c: H.high(c[None])[0] < np.interp(H.turn(c[None])[0], *line) + edge)(f.flesh.v[list(q)].mean(0))
    P, N = scatter(f, ok, count, seed); near = np.argmin(np.linalg.norm(P[:, None] - knots[None], axis=2), 1); rng = np.random.default_rng(seed); r = rng.random(len(P)); gap = np.linalg.norm(P - knots[near], axis=1); out = []
    for i in range(len(P)): out += comb(f, P[i:i + 1], N[i:i + 1], lambda q, s, k=knots[near[i]]: k - q + np.array([0, 0, 1e-6]), (gap[i] * 1.02 if edge else min(gap[i] * 1.05, .11)) * short, lift * (.7 + .8 * r[i]) + over * ss(gap[i], .02, .09), rise=.25, wave=wave, seed=seed + i, n=n)
    return strands(out, width * (.8 + .5 * r), crown, seed, .5, 1.1, .62, center=H.mid + (0, .012, -.01), lean=.16)
