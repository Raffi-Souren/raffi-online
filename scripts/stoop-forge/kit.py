"""One fighter on the bench: a body, and everything fitted to it."""
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree
import hands, rig
from geo import *
from human import Human

I = rig.INDEX


class Part:
    def __init__(s, name, geo, paint, high=None, uv="smart", density=1., sharp=40, kind=(0, 0, 0, 0), tris=None, share=None, ao=True, double=False):
        s.name, s.geo, s.paint, s.high, s.uv, s.density, s.sharp, s.kind, s.tris, s.share, s.ao, s.double = name, geo, paint, high, uv, density, sharp, kind, tris, share, ao, double


class Fighter:
    def __init__(s, id, name, mac, details=(), left=hands.FIST, right=hands.FIST):
        s.id, s.name = id, name; s.h = h = Human(details=details, **mac); s.W = rig.skin()
        s.joint = {n: h.joint(n) for n in ("pelvis", "neck", "head", "head-2", "spine-1", "spine-2", "spine-3", "spine-4")}
        for x, X in (("l", "L"), ("r", "R")):
            for n, k in (("clavicle", "clavicle"), ("shoulder", "shoulder"), ("elbow", "elbow"), ("hand", "wrist"), ("upper-leg", "hip"), ("knee", "knee"), ("ankle", "ankle"), ("foot-1", "ball"), ("foot-2", "tip"), ("finger-3-1", "knuckle"), ("eye", "eye")): s.joint[f"{k}.{X}"] = h.joint(f"{x}-{n}")
        s.hand = {}
        for x, spec in (("l", left), ("r", right)):
            if spec: s.hand[x.upper()] = hands.pose(h, x, **spec)
        s.parts, s.bones, s.layers, s.bulk = [], [], [], 1.
        f = [q for q, n in zip(h.faces, h.names) if n == "body"]; s.uvs = [[tuple(h.uvs[i]) for i in q] for q, n in zip(h.fuv, h.names) if n == "body"]
        s.flesh = Geo(h.v, f, {}, s.W, s.uvs).keep(lambda q: True)
        s.tights = Geo(h.v, [q for q, n in zip(h.faces, h.names) if n == "helper-tights"], {}, s.W).keep(lambda q: True)
        s.skirt = Geo(h.v, [q for q, n in zip(h.faces, h.names) if n == "helper-skirt"], {}, s.W).keep(lambda q: True)
        s.eyes = {X: Geo(h.v, [q for q, n in zip(h.faces, h.names) if n == f"helper-{x}-eye"], {}, s.W).keep(lambda q: True) for x, X in (("l", "L"), ("r", "R"))}
        s.lashes = {X: Geo(h.v, [q for q, n in zip(h.faces, h.names) if n.startswith(f"helper-{x}-eyelashes")], {}, s.W).keep(lambda q: True) for x, X in (("l", "L"), ("r", "R"))}
        s.layer(s.flesh)

    # --- surfaces -------------------------------------------------------
    def layer(s, g):
        """Anything worn becomes ground for what is worn over it."""
        t = g.triangles(); s.layers.append(BVHTree.FromPolygons([tuple(x) for x in g.v], [tuple(x) for x in t], epsilon=0)); return g

    REACH = dict(arm=.1, fore=.088, hand=.1, thigh=.122, shin=.115, torso=.235, neck=.2, head=.3)

    def outer(s, origin, direction, far=.6, layers=None):
        """Outermost surface point along a ray out of the body."""
        d = Vector(direction); best = None
        for b in (s.layers if layers is None else [s.layers[i] for i in layers]):
            hit = b.ray_cast(Vector(origin) + d * far, -d, far)
            if hit[0] is not None and (best is None or hit[3] < best[1]): best = (hit[0], hit[3])
        return None if best is None else far - best[1]

    def nearest(s, p, layers=None):
        best = None
        for b in (s.layers if layers is None else [s.layers[i] for i in layers]):
            hit = b.find_nearest(Vector(p))
            if hit[0] is not None and (best is None or hit[3] < best[2]): best = (np.array(hit[0]), np.array(hit[1]), hit[3])
        return best

    def limb(s, name):
        """Start, end and front direction of a part of the body."""
        j = s.joint; k, _, S = name.partition("."); front = np.array([0, -1, 0.])
        if k == "torso": return j["pelvis"], j["neck"], front
        if k == "neck": return j["neck"], j["head"], front
        if k == "head": return j["head"], j["head-2"], front
        a, b = {"arm": ("shoulder", "elbow"), "fore": ("elbow", "wrist"), "hand": ("wrist", "knuckle"), "thigh": ("hip", "knee"), "shin": ("knee", "ankle")}[k]; a, b = j[f"{a}.{S}"], j[f"{b}.{S}"]
        if k in ("arm", "fore", "hand"):    # the outside of the arm, so plates face away from the ribs
            d = unit(b - a); o = np.array([1 if S == "L" else -1, 0, .55]); front = unit(o - d * o.dot(d))
        return a, b, front

    def spot(s, limb, t, turn, lift=0., layers=None, smooth=None):
        """Points on a limb by distance along (0..1) and angle about it (turns; + is the character's left)."""
        a, b, front = s.limb(limb); d = unit(b - a); f = unit(front - d * front.dot(d)); side = np.cross(d, f) * (-1 if limb.split(".")[0] in ("torso", "neck", "head") else 1)
        if limb.endswith(".R"): side = -side
        t, turn, lift = np.broadcast_arrays(np.asarray(t, float), turn, lift); out = np.empty(t.shape + (3,)); r = np.empty(t.shape)
        for k in np.ndindex(t.shape):
            o = a + (b - a) * t[k]; q = f * np.cos(turn[k] * 2 * np.pi) + side * np.sin(turn[k] * 2 * np.pi); h = s.outer(o, q, s.REACH[limb.split('.')[0]] * s.bulk, layers); r[k] = .05 if h is None else h; out[k] = q
        if smooth: r = smooth(r)
        o = a + (b - a) * t[..., None]; return o + out * (r + lift)[..., None]

    def band(s, limb, t0, t1, lift=.004, nt=3, n=28, layers=None, soft=2, flare=None, turns=(0, 1), **tags):
        """A sleeve of cloth or metal round a limb: a grid over (along, around)."""
        full = abs(turns[1] - turns[0]) >= .999; m = n if full else n + 1; T, A = np.meshgrid(np.linspace(t0, t1, nt + 1), turns[0] + (turns[1] - turns[0]) * np.arange(m) / n, indexing="ij")
        L = np.broadcast_to(np.asarray(lift, float).reshape(-1, 1) if np.ndim(lift) else lift, T.shape).copy()
        if flare is not None: L = L + flare(np.linspace(0, 1, nt + 1))[:, None]
        def sm(r):
            for _ in range(soft):
                if full: r = (np.roll(r, 1, 1) + 2 * r + np.roll(r, -1, 1)) / 4
                else: q = np.pad(r, ((0, 0), (1, 1)), "edge"); r = (q[:, :-2] + 2 * q[:, 1:-1] + q[:, 2:]) / 4
            return r
        P = s.spot(limb, T, A, L, layers, sm); v = P.reshape(-1, 3); f, uv = [], []
        cl = np.linalg.norm(np.diff(P, axis=0), axis=2).mean(); ca = np.linalg.norm(P - np.roll(P, 1, 1), axis=2)[:, 1:].mean()
        for i in range(nt):
            for j in range(n):
                k = (j + 1) % m; f.append((i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j)); uv.append([(j * ca, i * cl), ((j + 1) * ca, i * cl), ((j + 1) * ca, (i + 1) * cl), (j * ca, (i + 1) * cl)])
        g = Geo(v, f, dict(pu=(A.ravel() - turns[0]) / (turns[1] - turns[0]), pv=(T.ravel() - t0) / (t1 - t0)), None, uv).tag(**tags)
        a, b, _ = s.limb(limb); c = a + (b - a) * T.ravel()[:, None]
        if ((g.normals() * unit(v - c)).sum(1)).mean() < 0: g.flip()
        return g

    def drape_on(s, pts, lift=.004, layers=None, smooth=3):
        """Lay a line of points on the clothes and get the surface's normals."""
        P = np.array(pts, float); N = np.empty_like(P)
        for i, p in enumerate(P): q, n, _ = s.nearest(p, layers); P[i], N[i] = q, n
        for _ in range(smooth):
            P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4; N[1:-1] = (N[:-2] + 2 * N[1:-1] + N[2:]) / 4
        N = unit(N); return P + N * lift, N

    def strap(s, pts, width, thick=.004, lift=.002, step=.02, closed=False, layers=None, smooth=3, project=True, normals=None, **tags):
        """A flat strap with rounded edges following the clothes."""
        P = curve(pts, step=step, closed=closed)
        if project: P, N = s.drape_on(P, lift + thick / 2, layers, smooth)
        else: N = np.repeat(np.array([normals], float), len(P), 0) if np.ndim(normals) == 1 else curve(normals, len(P))
        width = np.broadcast_to(np.asarray(width, float), (len(P),)); t = unit(np.gradient(P, axis=0)) if not closed else unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)); side = unit(np.cross(t, N)); N = np.cross(side, t)
        sec = np.array([(-.5, -.5), (-.5, .2), (-.42, .5), (.42, .5), (.5, .2), (.5, -.5)]); m = len(sec); v = (P[:, None] + side[:, None] * (sec[None, :, :1] * width[:, None, None]) + N[:, None] * (sec[None, :, 1:] * thick)).reshape(-1, 3)
        f, uv, L = [], [], np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = len(P); wm = width.max(); x = np.array([-.5, -.5 + 0, -.42, .42, .5, .5]) * wm + np.array([-thick, 0, 0, 0, 0, thick])
        for i in range(n if closed else n - 1):
            j = (i + 1) % n; l1 = L[j] if j else L[-1] + np.linalg.norm(P[0] - P[-1])
            for q in range(m - 1): f.append((i * m + q, j * m + q, j * m + q + 1, i * m + q + 1)); uv.append([(x[q], L[i]), (x[q], l1), (x[q + 1], l1), (x[q + 1], L[i])])
        if not closed:
            f.append(tuple(range(m))); f.append(tuple((n - 1) * m + q for q in range(m))[::-1]); uv += [[(x[q], sec[q][1] * thick - .01) for q in range(m)], [(x[q], L[-1] + .01 + sec[q][1] * thick) for q in range(m)][::-1]]
        g = Geo(v, f, dict(along=np.repeat(L, m), across=np.tile(sec[:, 0], n) * np.repeat(width / wm, m), wide=np.repeat(width, m)), None, uv).tag(**tags)
        if ((g.normals() * np.repeat(N, m, 0))[np.tile(np.arange(m), n) % m == 2].sum(1)).mean() < 0: g.flip()
        return g

    # --- binding --------------------------------------------------------
    def wear(s, g, k=6, source=None):
        """Move with the skin underneath."""
        src = source or s.flesh; tree = cKDTree(src.v); d, i = tree.query(g.v, k=k); q = 1 / np.maximum(d, 2e-3) ** 2; q /= q.sum(1, keepdims=True); g.w = np.einsum("ij,ijk->ik", q, src.w[i]); return g

    def hold(s, g, bone, amount=1.):
        """Rigid on one bone, or blended by a per-vertex amount."""
        w = np.zeros((len(g.v), s.width)); k = s.at(bone); w[:, k] = amount
        if np.ndim(amount) or amount != 1:
            if g.w is None: s.wear(g)
            old = np.zeros((len(g.v), s.width)); old[:, :g.w.shape[1]] = g.w; w = w + old * (1 - np.broadcast_to(amount, (len(g.v),)))[:, None]
        g.w = w; return g

    @property
    def width(s): return len(rig.BONES) + len(s.bones)

    def at(s, bone): return I[bone] if bone in I else len(rig.BONES) + [b["name"] for b in s.bones].index(bone)

    def chain(s, name, points, parent, stiff=.25, drag=.06, radius=.02, heavy=1.):
        """A string of bones that swings in the game: hair, tails, coat panels."""
        P = np.asarray(points, float)
        for i in range(len(P) - 1): s.bones.append(dict(name=f"{name}.{i}", parent=parent if i == 0 else f"{name}.{i - 1}", chain=name, a=P[i], b=P[i + 1], stiff=stiff, drag=drag, radius=radius, heavy=heavy))
        return [f"{name}.{i}" for i in range(len(P) - 1)]

    def hang(s, g, name, x, parent=None, blend=.5):
        """Weight a part along a chain: x is 0 at the root and 1 at the tip."""
        ks = [s.at(b["name"]) for b in s.bones if b["chain"] == name]; n = len(ks); w = np.zeros((len(g.v), s.width)); x = np.clip(np.broadcast_to(np.asarray(x, float), (len(g.v),)), 0, 1) * n
        for i, k in enumerate(ks):
            lo = np.clip((x - (i - blend / 2)) / blend, 0, 1) if i else np.ones_like(x); hi = np.clip(((i + 1 + blend / 2) - x) / blend, 0, 1) if i < n - 1 else np.ones_like(x); w[:, k] = np.minimum(lo, hi)
        g.w = w / w.sum(1, keepdims=True); return g

    def add(s, name, geo, paint, **k): p = Part(name, geo, paint, **k); s.parts.append(p); return p


def both(fn):
    """Run a builder for each side: sign +1/-1 and 'L'/'R'."""
    return [fn(1, "L"), fn(-1, "R")]


def simplify(g, tris, sharp=.012):
    """Collapse edges to a triangle budget, keeping original points and what they carry."""
    import os, subprocess, tempfile
    t = g.triangles(); g = g.copy(); g.tag(**{f"_n{k}": x for k, x in zip("xyz", g.normals().T)})
    if len(t) <= tris: return g
    here = os.path.dirname(os.path.abspath(__file__))
    with tempfile.TemporaryDirectory() as d:
        open(f"{d}/a", "wb").write(np.array([len(g.v), len(t), tris], np.uint32).tobytes() + g.v.astype(np.float32).tobytes() + g.normals().astype(np.float32).tobytes() + t.astype(np.uint32).tobytes())
        subprocess.run(["node", f"{here}/reduce.mjs", f"{d}/a", f"{d}/b", str(sharp)], check=True); f = np.fromfile(f"{d}/b", np.uint32).reshape(-1, 3).astype(int)
    ids = np.unique(f); m = -np.ones(len(g.v), int); m[ids] = np.arange(len(ids)); return Geo(g.v[ids], [tuple(x) for x in m[f]], {k: x[ids] for k, x in g.a.items()}, None if g.w is None else g.w[ids])
