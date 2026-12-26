"""Meshes as plain arrays, and the shapes a wardrobe is made from.

A Geo carries vertices, polygons, named per-vertex numbers for the painter,
and bone weights. Units are metres in Blender space: +Z up, facing -Y.
"""
import numpy as np
from scipy import sparse
from scipy.spatial import cKDTree


def unit(a):
    a = np.asarray(a, float); return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


class Geo:
    def __init__(s, v, f, a=None, w=None, uv=None):
        s.v = np.asarray(v, float).reshape(-1, 3)
        s.f = [tuple(int(i) for i in q) for q in f]
        s.a = {k: np.broadcast_to(np.asarray(x, float), (len(s.v),)).copy() for k, x in (a or {}).items()}
        s.w = w          # vertices x bones
        s.uv = uv        # one (u, v) in metres per polygon corner, for a hand-laid island

    def copy(s): return Geo(s.v.copy(), s.f, {k: x.copy() for k, x in s.a.items()}, None if s.w is None else s.w.copy(), None if s.uv is None else [list(q) for q in s.uv])

    def triangles(s): return np.array([(q[0], q[i], q[i + 1]) for q in s.f for i in range(1, len(q) - 1)], int).reshape(-1, 3)

    def normals(s):
        t = s.triangles(); n = np.cross(s.v[t[:, 1]] - s.v[t[:, 0]], s.v[t[:, 2]] - s.v[t[:, 0]]); out = np.zeros_like(s.v)
        for k in range(3): np.add.at(out, t[:, k], n)
        return unit(out)

    def move(s, fn): s.v = np.asarray(fn(s.v), float); return s
    def shift(s, *d): s.v = s.v + np.asarray(d, float); return s
    def scale(s, k, at=(0, 0, 0)): at = np.asarray(at, float); s.v = (s.v - at) * np.asarray(k, float) + at; return s
    def turn(s, R, at=(0, 0, 0)): at = np.asarray(at, float); s.v = (s.v - at) @ np.asarray(R).T + at; return s
    def flip(s): s.f = [q[::-1] for q in s.f]; s.uv = None if s.uv is None else [q[::-1] for q in s.uv]; return s
    def tag(s, /, **k):
        for n, x in k.items(): s.a[n] = np.broadcast_to(np.asarray(x, float), (len(s.v),)).copy()
        return s

    def mirror(s):
        g = s.copy(); g.v[:, 0] *= -1; g.flip()
        return g

    def keep(s, faces):
        """Only these polygons (a mask or a test on each polygon's indices)."""
        sel = [i for i, q in enumerate(s.f) if (faces(q) if callable(faces) else faces[i])]
        ids = np.unique([i for k in sel for i in s.f[k]]).astype(int); m = -np.ones(len(s.v), int); m[ids] = np.arange(len(ids))
        return Geo(s.v[ids], [tuple(m[list(s.f[k])]) for k in sel], {n: x[ids] for n, x in s.a.items()}, None if s.w is None else s.w[ids], None if s.uv is None else [s.uv[k] for k in sel])

    def subdivide(s, times=1, crease_edges=True):
        g = s
        for _ in range(times): g = _catmull(g)
        return g

    def smooth(s, times=1, k=.5, keep_edges=True, mask=None):
        A, border = _adjacency(s); m = np.ones(len(s.v)) if mask is None else np.asarray(mask, float).copy()
        if keep_edges: m[border] = 0
        for _ in range(times): s.v += (A @ s.v - s.v) * (k * m)[:, None]
        return s

    def near(s, other, k=5):
        """Weights and attributes borrowed from the closest points of another Geo."""
        tree = cKDTree(other.v); d, i = tree.query(s.v, k=k); q = 1 / np.maximum(d, 1e-5) ** 2; q /= q.sum(1, keepdims=True)
        if other.w is not None: s.w = np.einsum("ij,ijk->ik", q, other.w[i])
        for n, x in other.a.items(): s.a.setdefault(n, (x[i] * q).sum(1))
        return s


def _edges(s):
    e = {}
    for k, q in enumerate(s.f):
        for i in range(len(q)):
            a, b = q[i], q[(i + 1) % len(q)]; e.setdefault((min(a, b), max(a, b)), []).append(k)
    return e


def _adjacency(s):
    e = _edges(s); ab = np.array(list(e), int); n = len(s.v)
    A = sparse.coo_matrix((np.ones(len(ab) * 2), (np.r_[ab[:, 0], ab[:, 1]], np.r_[ab[:, 1], ab[:, 0]])), (n, n)).tocsr()
    A = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    border = np.unique([i for k, v in e.items() if len(v) == 1 for i in k]).astype(int)
    return A, border


def _catmull(s):
    """Catmull-Clark, with open borders kept as smooth curves."""
    n, m = len(s.v), len(s.f); e = _edges(s); keys = list(e); at = {k: n + m + i for i, k in enumerate(keys)}
    R, C, D = [], [], []
    def put(r, c, d): R.append(r); C.append(c); D.append(d)
    for k, q in enumerate(s.f):
        for i in q: put(n + k, i, 1 / len(q))
    face_rows = sparse.coo_matrix((D, (np.array(R) - n, C)), (m, n)).tocsr()
    R, C, D = [], [], []
    er, ec, ed = [], [], []          # edge points from faces
    val = np.zeros(n); fsum_r, fsum_c = [], []; border = {}
    for (a, b), fs in e.items():
        r = at[(a, b)] - n - m
        if len(fs) == 2:
            for i in (a, b): R.append(r); C.append(i); D.append(.25)
            for f in fs: er.append(r); ec.append(f); ed.append(.25)
        else:
            for i in (a, b): R.append(r); C.append(i); D.append(.5)
            border.setdefault(a, []).append(b); border.setdefault(b, []).append(a)
    E = sparse.coo_matrix((D, (R, C)), (len(keys), n)).tocsr() + sparse.coo_matrix((ed, (er, ec)), (len(keys), m)).tocsr() @ face_rows
    A = sparse.lil_matrix((n, n))
    ab = np.array(keys, int); N = sparse.coo_matrix((np.ones(len(ab) * 2), (np.r_[ab[:, 0], ab[:, 1]], np.r_[ab[:, 1], ab[:, 0]])), (n, n)).tocsr()
    val = np.asarray(N.sum(1)).ravel()
    fr = np.array([i for q in s.f for i in q]); fc = np.array([k for k, q in enumerate(s.f) for _ in q])
    F = sparse.coo_matrix((np.ones(len(fr)), (fr, fc)), (n, m)).tocsr(); fval = np.maximum(np.asarray(F.sum(1)).ravel(), 1)
    val = np.maximum(val, 1)
    V = sparse.diags((val - 2) / val) + sparse.diags(1 / val ** 2) @ N + sparse.diags(1 / (val * fval)) @ F @ face_rows
    if border:
        V = V.tolil()
        for i, js in border.items():
            V.rows[i], V.data[i] = [], []
            if len(js) == 2: V[i, i] = .75; V[i, js[0]] += .125; V[i, js[1]] += .125
            else: V[i, i] = 1
        V = V.tocsr()
    M = sparse.vstack([V, face_rows, E]).tocsr()
    f, uv = [], [] if s.uv is not None else None
    for k, q in enumerate(s.f):
        L = len(q)
        for i in range(L):
            a, b, z = q[i], q[(i + 1) % L], q[i - 1]
            f.append((a, at[(min(a, b), max(a, b))], n + k, at[(min(a, z), max(a, z))]))
            if uv is not None:
                c = s.uv[k]; mid = np.mean(c, 0); uv.append([c[i], np.add(c[i], c[(i + 1) % L]) / 2, mid, np.add(c[i], c[i - 1]) / 2])
    return Geo(M @ s.v, f, {k: M @ x for k, x in s.a.items()}, None if s.w is None else M @ s.w, uv)


def join(*parts):
    parts = [p for p in parts if p is not None]; v, f, uv, n = [], [], [], 0; names = sorted({k for p in parts for k in p.a})
    for p in parts:
        v.append(p.v); f += [tuple(i + n for i in q) for q in p.f]; n += len(p.v)
        if p.uv is not None: uv += list(p.uv)
    a = {k: np.concatenate([p.a.get(k, np.zeros(len(p.v))) for p in parts]) for k in names}
    w = np.concatenate([p.w for p in parts]) if all(p.w is not None for p in parts) else None
    return Geo(np.concatenate(v), f, a, w, uv if all(p.uv is not None for p in parts) else None)


# --- Shapes -----------------------------------------------------------------

def curve(points, n=None, closed=False, step=None):
    """Catmull-Rom through the points, evenly spaced."""
    P = np.asarray(points, float); k = len(P)
    Q = np.concatenate([P[-1:], P, P[:2]]) if closed else np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]])
    fine = []
    for i in range(k if closed else k - 1):
        a, b, c, d = Q[i:i + 4]; t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        fine.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    fine = np.concatenate(fine + [P[:1] if closed else P[-1:]]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(fine[:, :3], axis=0), axis=1))]
    if n is None: n = max(3, int(round(L[-1] / (step or .02))) + 1)
    s = np.linspace(0, L[-1], n + (1 if closed else 0))[:n]
    return np.stack([np.interp(s, L, fine[:, j]) for j in range(P.shape[1])], 1)


def frames(path, up=None, closed=False):
    """Tangent, normal and side along a path, carried without twisting."""
    p = np.asarray(path, float)[:, :3]
    t = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else unit(np.gradient(p, axis=0))
    if up is not None and np.ndim(up) == 2: n = unit(up - t * (up * t).sum(1, keepdims=True)); return t, n, np.cross(t, n)
    u = np.array(up if up is not None else (0, 0, 1) if abs(t[0][2]) < .9 else (0, -1, 0), float); n = np.empty_like(p)
    n[0] = unit(u - t[0] * u.dot(t[0]))
    for i in range(1, len(p)):
        a = n[i - 1] - t[i] * n[i - 1].dot(t[i]); n[i] = unit(a) if np.linalg.norm(a) > 1e-6 else n[i - 1]
    return t, n, np.cross(t, n)


def tube(path, r, sides=8, flat=1., up=None, closed=False, caps=True, twist=0, profile=None, **tags):
    """r and flat may vary along the path. profile(theta) reshapes the section."""
    p = np.asarray(path, float)[:, :3]; n = len(p); t, u, s = frames(p, up, closed)
    r = np.broadcast_to(np.asarray(r, float), (n,)); flat = np.broadcast_to(np.asarray(flat, float), (n,)); tw = np.broadcast_to(np.asarray(twist, float), (n,))
    th = np.arange(sides) * 2 * np.pi / sides; k = np.ones(sides) if profile is None else profile(th)
    A = th[None] + tw[:, None]
    c, d = (np.cos(th) * k)[None], (np.sin(th) * k)[None]
    # flat squashes along the frame's normal; the twist turns the finished section
    U = u[:, None] * np.cos(tw)[:, None, None] + s[:, None] * np.sin(tw)[:, None, None]; V = np.cross(t[:, None], U)
    v = p[:, None] + r[:, None, None] * (U * (c * flat[:, None])[..., None] + V * np.repeat(d, n, 0)[..., None])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    f, uv = [], []; around = 2 * np.pi * max(r.max(), 1e-4) / sides
    for i in range(n if closed else n - 1):
        j = (i + 1) % n; l0, l1 = L[i], L[i + 1] if i + 1 < n else L[-1] + np.linalg.norm(p[0] - p[-1])
        for q in range(sides):
            z = (q + 1) % sides; f.append((i * sides + q, i * sides + z, j * sides + z, j * sides + q))
            uv.append([(q * around, l0), ((q + 1) * around, l0), ((q + 1) * around, l1), (q * around, l1)])
    a = dict(along=np.repeat(L, sides), t=np.repeat(L / max(L[-1], 1e-9), sides), around=np.tile(np.arange(sides) / sides, n))
    v = v.reshape(-1, 3)
    if caps and not closed:
        for i, sign in ((0, 1), (n - 1, -1)):
            ring = [i * sides + q for q in range(sides)]; f.append(tuple(ring[::-1] if sign > 0 else ring))
            uv.append([(around * sides / 6.3 * np.cos(h), around * sides / 6.3 * np.sin(h) - (.02 if sign > 0 else -L[-1] - .02)) for h in (th[::-1] if sign > 0 else th)])
    return Geo(v, f, a, None, uv).tag(**tags)


def lathe(profile, sides=24, at=(0, 0, 0), axis=(0, 0, 1), ref=None, arc=(0, 1), **tags):
    """profile: (radius, height) pairs swept about an axis."""
    P = np.asarray(profile, float); z = unit(axis); x = np.array(ref if ref is not None else ((1, 0, 0) if abs(z[0]) < .9 else (0, 1, 0)), float); x = unit(x - z * x.dot(z)); y = np.cross(z, x)
    full = abs(arc[1] - arc[0]) >= .9999; th = (arc[0] + (arc[1] - arc[0]) * np.arange(sides + (0 if full else 1)) / sides) * 2 * np.pi; m = len(th)
    v = np.asarray(at, float) + P[:, None, :1] * (np.cos(th)[None, :, None] * x + np.sin(th)[None, :, None] * y) + P[:, None, 1:2] * z
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; f, uv = [], []; R = max(P[:, 0].max(), 1e-4)
    for i in range(len(P) - 1):
        for q in range(sides):
            z2 = (q + 1) % m
            quad = (i * m + q, i * m + z2, (i + 1) * m + z2, (i + 1) * m + q); w = R * 2 * np.pi * abs(arc[1] - arc[0]) / sides
            f.append(quad); uv.append([(q * w, L[i]), ((q + 1) * w, L[i]), ((q + 1) * w, L[i + 1]), (q * w, L[i + 1])])
    return Geo(v.reshape(-1, 3), f, dict(along=np.repeat(L, m), t=np.repeat(L / L[-1], m), around=np.tile(th / 2 / np.pi, len(P))), None, uv).tag(**tags)


def patch(fn, nu, nv, wrap_u=False, wrap_v=False, **tags):
    """fn(u, v) over the unit square gives points. Attributes pu, pv."""
    u = np.linspace(0, 1, nu + 1)[:nu + (0 if wrap_u else 1)]; v = np.linspace(0, 1, nv + 1)[:nv + (0 if wrap_v else 1)]
    U, V = np.meshgrid(u, v, indexing="ij"); p = np.asarray(fn(U.ravel(), V.ravel()), float).reshape(-1, 3); a, b = len(u), len(v); f = []
    for i in range(nu):
        for j in range(nv):
            i2, j2 = (i + 1) % a, (j + 1) % b; f.append((i * b + j, i2 * b + j, i2 * b + j2, i * b + j2))
    P = p.reshape(a, b, 3); du = np.linalg.norm(np.diff(P, axis=0), axis=2).mean() if a > 1 else .01; dv = np.linalg.norm(np.diff(P, axis=1), axis=2).mean() if b > 1 else .01
    uv = [[(i * du, j * dv), ((i + 1) * du, j * dv), ((i + 1) * du, (j + 1) * dv), (i * du, (j + 1) * dv)] for i in range(nu) for j in range(nv)]
    return Geo(p, f, dict(pu=U.ravel(), pv=V.ravel()), None, uv).tag(**tags)


def shell(g, thickness, rim=True, inward=True):
    """Give an open surface a second side and a rim. Tag 'inner' marks the back."""
    n = g.normals(); k = len(g.v); out = g.copy().tag(inner=0); inn = g.copy().tag(inner=1); inn.v = g.v - n * np.broadcast_to(np.asarray(thickness, float), (k,))[:, None] * (1 if inward else -1); inn.flip()
    f = list(out.f) + [tuple(i + k for i in q) for q in inn.f]; v = np.concatenate([out.v, inn.v]); a = {m: np.concatenate([out.a[m], inn.a[m]]) for m in out.a}
    if rim:
        e = _edges(g); direct = {(q[i], q[(i + 1) % len(q)]) for q in g.f for i in range(len(q))}
        for (x, y), fs in e.items():
            if len(fs) == 1:
                if (x, y) not in direct: x, y = y, x
                f.append((y, x, x + k, y + k))
        a["rim"] = np.zeros(2 * k)
    return Geo(v, f, a, None if g.w is None else np.concatenate([g.w, g.w]))


def box(size, bevel=.12, at=(0, 0, 0), R=None, seg=2, **tags):
    """A rounded box: a cube's subdivided faces pulled onto a rounded hull."""
    hx, hy, hz = np.asarray(size, float) / 2; r = min(hx, hy, hz) * 2 * bevel; ks = [-1, *(-1 + (np.arange(1, seg + 1) / seg) * 0 + 0)] ; n = seg + 1
    g = []
    marks = lambda h: np.r_[-h, np.linspace(-h, -h + r, seg + 1)[1:], np.linspace(h - r, h, seg + 1)]
    for ax in range(3):
        for sgn in (-1, 1):
            a, b = [(1, 2), (2, 0), (0, 1)][ax]; H = (hx, hy, hz); U, V = marks(H[a]), marks(H[b]); A, B = np.meshgrid(U, V, indexing="ij"); p = np.zeros((A.size, 3)); p[:, a] = A.ravel(); p[:, b] = B.ravel(); p[:, ax] = sgn * H[ax]; m = len(V)
            f = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(len(U) - 1) for j in range(m - 1)]
            q = Geo(p, f if sgn > 0 else [x[::-1] for x in f]); g.append(q)
    g = weld(join(*g), 1e-6); inner = np.clip(g.v, [-hx + r, -hy + r, -hz + r], [hx - r, hy - r, hz - r]); g.v = inner + unit(g.v - inner) * r
    if R is not None: g.turn(R)
    return g.shift(*at).tag(**tags)


def weld(g, eps=1e-5):
    key = np.round(g.v / eps).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    f, uv = [], []
    for k, q in enumerate(g.f):
        r = [inv[i] for i in q]; keepers = [i for i in range(len(r)) if r[i] != r[i - 1]]
        if len({r[i] for i in keepers}) >= 3: f.append(tuple(r[i] for i in keepers)); uv.append([g.uv[k][i] for i in keepers] if g.uv is not None else None)
    return Geo(g.v[first], f, {k: x[first] for k, x in g.a.items()}, None if g.w is None else g.w[first], uv if g.uv is not None else None)


def links(path, size=(.03, .02), wire=.0045, sides=6, ring=12, tilt=0, closed=False, **tags):
    """A chain of interlocking oval links along a path."""
    p = curve(path, closed=closed, step=size[0] * .74); t, n, s = frames(p, closed=closed); out = []
    for i in range(len(p)):
        a, b = (n[i], s[i]) if i % 2 else (s[i], n[i]); q = np.radians(tilt); a, b = a * np.cos(q) + b * np.sin(q), b * np.cos(q) - a * np.sin(q)
        th = np.arange(ring) * 2 * np.pi / ring; loop = p[i] + t[i] * (np.cos(th) * size[0] / 2)[:, None] + a * (np.sin(th) * size[1] / 2)[:, None]
        out.append(tube(loop, wire, sides, up=np.repeat(b[None], ring, 0), closed=True, link=i))
    return join(*out).tag(**tags)


def clip(g, val, snap=.16):
    """Keep where val >= 0, cut along a clean line. val: per-vertex numbers or a test on positions."""
    g = g.copy(); s = np.array(val(g.v) if callable(val) else val, float); t = g.triangles(); e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)
    def blend(a, b, u):
        for arr in [g.v] + ([g.w] if g.w is not None else []): arr[a] = arr[a] * (1 - u) + arr[b] * u
        for k in g.a: g.a[k][a] = g.a[k][a] * (1 - u) + g.a[k][b] * u
    x = e[s[e[:, 0]] * s[e[:, 1]] < 0]; u = s[x[:, 0]] / (s[x[:, 0]] - s[x[:, 1]]); best = {}
    for (a, b), k in zip(x, u):
        if k < snap and k < best.get(a, (1,))[0]: best[a] = (k, b)
        if 1 - k < snap and 1 - k < best.get(b, (1,))[0]: best[b] = (1 - k, a)
    old = g.copy()
    for a, (k, b) in best.items():
        for arr, src in [(g.v, old.v)] + ([(g.w, old.w)] if g.w is not None else []) + [(g.a[n], old.a[n]) for n in g.a]: arr[a] = src[a] * (1 - k) + src[b] * k
        s[a] = 0
    s[np.abs(s) < 1e-9] = 0; extra, made = [], {}; n = len(g.v); out = []
    def cross(a, b):
        key = (min(a, b), max(a, b))
        if key not in made: k = s[key[0]] / (s[key[0]] - s[key[1]]); made[key] = n + len(extra); extra.append((key[0], key[1], k))
        return made[key]
    lo, hi = s[t].min(1), s[t].max(1)
    for q, a, b in zip(t, lo, hi):
        if b <= 0: continue
        if a >= 0: out.append(tuple(q)); continue
        poly = []
        for i in range(3):
            p, r = q[i], q[(i + 1) % 3]
            if s[p] >= 0: poly.append(p)
            if s[p] * s[r] < 0: poly.append(cross(p, r))
        out += [(poly[0], poly[i], poly[i + 1]) for i in range(1, len(poly) - 1)]
    if extra:
        a, b, k = np.array([x[0] for x in extra]), np.array([x[1] for x in extra]), np.array([x[2] for x in extra])[:, None]; g.v = np.concatenate([g.v, g.v[a] * (1 - k) + g.v[b] * k])
        if g.w is not None: g.w = np.concatenate([g.w, g.w[a] * (1 - k) + g.w[b] * k])
        for m in g.a: g.a[m] = np.concatenate([g.a[m], g.a[m][a] * (1 - k[:, 0]) + g.a[m][b] * k[:, 0]])
    g.f = out; g.uv = None; return g.keep(lambda q: True)
