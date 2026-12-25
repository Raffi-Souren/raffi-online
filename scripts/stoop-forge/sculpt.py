"""Clay: smooth blends of simple solids, turned into a surface."""
import numpy as np
from numba import njit, prange
from skimage.measure import marching_cubes
from geo import Geo, unit

BALL, STICK, SLAB, RING, FLAT = 0, 1, 2, 3, 4
ADD, CUT, KEEP, DENT = 0, 1, 2, 3


def euler(x=0, y=0, z=0):
    """Degrees about X, then Y, then Z. Returns a rotation matrix."""
    x, y, z = np.radians([x, y, z]); cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])


class Clay:
    def __init__(s): s.rows = []; s.names = []

    def _put(s, kind, op, k, a, b, tag, R=None):
        if tag not in s.names: s.names.append(tag)
        R = np.eye(3) if R is None else np.asarray(R); s.rows.append(np.r_[kind, op, k, s.names.index(tag), a, b, R.T.ravel()]); return s

    def ball(s, at, r, k=.01, R=None, op=ADD, tag="base"):
        r = np.broadcast_to(np.asarray(r, float), (3,)); return s._put(BALL, op, k, at, np.r_[r, 0, 0], tag, R)

    def stick(s, a, b, ra, rb=None, k=.01, op=ADD, tag="base", flat=1.0):
        """A tapered capsule; flat < 1 thins it along its local X."""
        a, b = np.asarray(a, float), np.asarray(b, float); return s._put(STICK, op, k, a, np.r_[b, ra, ra if rb is None else rb], tag, None)

    def slab(s, at, half, round=.004, k=.004, R=None, op=ADD, tag="base"): return s._put(SLAB, op, k, at, np.r_[half, round, 0], tag, R)

    def ring(s, at, R1, r2, k=.004, R=None, op=ADD, tag="base"): return s._put(RING, op, k, at, np.r_[R1, r2, 0, 0, 0], tag, R)

    def plane(s, at, n, k=.004, op=KEEP, tag="base"): return s._put(FLAT, op, k, at, np.r_[unit(n), 0, 0], tag, None)

    def path(s, pts, r, k=.01, op=ADD, tag="base"):
        r = np.broadcast_to(np.asarray(r, float), (len(pts),))
        for i in range(len(pts) - 1): s.stick(pts[i], pts[i + 1], r[i], r[i + 1], k, op, tag)
        return s

    def twin(s, fn):
        """Run fn for each side: +1 is the character's left."""
        for x in (1, -1): fn(x)
        return s

    def field(s, p):
        d, t = _field(np.asarray(p, float), np.array(s.rows)); return d, t

    def mesh(s, lo, hi, step=.004, warp=None):
        lo, hi = np.asarray(lo, float), np.asarray(hi, float); n = np.ceil((hi - lo) / step).astype(int) + 1
        ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]; P = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
        d, _ = s.field(P)
        if warp is not None: d = d + warp(P, d)
        v, f, _, _ = marching_cubes(d.reshape(n), 0, spacing=(step,) * 3); v = v + lo
        f = f[:, ::-1]
        e = step * .5; g = np.stack([s.field(v + np.eye(3)[i] * e)[0] - s.field(v - np.eye(3)[i] * e)[0] for i in range(3)], 1)
        geo = Geo(v, f); n0 = geo.normals()
        if (n0 * g).sum(1).mean() < 0: geo.flip()
        geo.tag(clay=s.field(v)[1]); return geo


@njit(parallel=True, cache=True, fastmath=True)
def _field(P, rows):
    out = np.empty(len(P)); tag = np.empty(len(P))
    for i in prange(len(P)):
        best = 1e3; bt = 0.0; bd = 1e3
        for j in range(len(rows)):
            r = rows[j]; kind = int(r[0]); op = int(r[1]); k = max(r[2], 1e-6)
            x, y, z = P[i, 0] - r[4], P[i, 1] - r[5], P[i, 2] - r[6]
            if kind == 1:
                bx, by, bz = r[7] - r[4], r[8] - r[5], r[9] - r[6]; L = bx * bx + by * by + bz * bz
                h = 0.0 if L < 1e-12 else min(1.0, max(0.0, (x * bx + y * by + z * bz) / L))
                d = np.sqrt((x - bx * h) ** 2 + (y - by * h) ** 2 + (z - bz * h) ** 2) - (r[10] + (r[11] - r[10]) * h)
            elif kind == 4: d = x * r[7] + y * r[8] + z * r[9]
            else:
                a = r[12] * x + r[13] * y + r[14] * z; b = r[15] * x + r[16] * y + r[17] * z; c = r[18] * x + r[19] * y + r[20] * z
                if kind == 0:
                    u, v, w = a / r[7], b / r[8], c / r[9]; k0 = np.sqrt(u * u + v * v + w * w); u /= r[7]; v /= r[8]; w /= r[9]; k1 = np.sqrt(u * u + v * v + w * w)
                    d = k0 * (k0 - 1) / k1 if k1 > 1e-9 else -min(r[7], r[8], r[9])
                elif kind == 2:
                    qx, qy, qz = abs(a) - r[7] + r[10], abs(b) - r[8] + r[10], abs(c) - r[9] + r[10]
                    d = np.sqrt(max(qx, 0) ** 2 + max(qy, 0) ** 2 + max(qz, 0) ** 2) + min(max(qx, max(qy, qz)), 0) - r[10]
                else: q = np.sqrt(a * a + b * b) - r[7]; d = np.sqrt(q * q + c * c) - r[8]
            if op == 0:
                if d < bd: bd = d; bt = r[3]
                h = max(k - abs(best - d), 0) / k; best = min(best, d) - h * h * k * .25
            elif op == 1:
                if -d > best - 1e-4: bt = r[3]
                h = max(k - abs(-best - d), 0) / k; best = -(min(-best, d) - h * h * k * .25)
            elif op == 2:
                if d > best: bt = r[3]
                h = max(k - abs(-best + d), 0) / k; best = -(min(-best, -d) - h * h * k * .25)
        out[i] = best; tag[i] = bt
    return out, tag
