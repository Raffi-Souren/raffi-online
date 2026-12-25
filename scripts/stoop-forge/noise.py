"""Noise and pattern helpers, vectorised and compiled."""
import numpy as np
from numba import njit, prange


@njit(inline="always")
def _h(x, y, z, s):
    n = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 974634777) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffffff) / 4294967295.0


@njit(parallel=True, cache=True)
def _value(p, s):
    out = np.empty(len(p), np.float32)
    for i in prange(len(p)):
        x, y, z = p[i, 0], p[i, 1], p[i, 2]
        X, Y, Z = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
        fx, fy, fz = x - X, y - Y, z - Z
        ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10); uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10); uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
        r = 0.0
        for a in range(2):
            for b in range(2):
                for c in range(2):
                    w = (ux if a else 1 - ux) * (uy if b else 1 - uy) * (uz if c else 1 - uz)
                    r += w * _h(X + a, Y + b, Z + c, s)
        out[i] = r
    return out


@njit(parallel=True, cache=True)
def _cells(p, s):
    """Distance to the nearest and second nearest feature point, and its id."""
    out = np.empty((len(p), 3), np.float32)
    for i in prange(len(p)):
        x, y, z = p[i, 0], p[i, 1], p[i, 2]
        X, Y, Z = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
        a = b = 9.0; k = 0.0
        for dx in range(-1, 2):
            for dy in range(-1, 2):
                for dz in range(-1, 2):
                    u, v, w = X + dx, Y + dy, Z + dz
                    qx = u + _h(u, v, w, s) - x; qy = v + _h(u, v, w, s + 1) - y; qz = w + _h(u, v, w, s + 2) - z
                    d = np.sqrt(qx * qx + qy * qy + qz * qz)
                    if d < a: b = a; a = d; k = _h(u, v, w, s + 3)
                    elif d < b: b = d
        out[i, 0], out[i, 1], out[i, 2] = a, b, k
    return out


def grid(p, freq):
    p = np.asarray(p, np.float64)
    if p.ndim == 1: p = p[:, None]
    f = np.broadcast_to(np.asarray(freq, float), (p.shape[1],))
    q = np.zeros((len(p), 3)); q[:, :p.shape[1]] = p * f
    return q


def value(p, freq=1, seed=0): return _value(grid(p, freq), seed)


def fbm(p, freq=1, octaves=4, seed=0, gain=.5):
    q = grid(p, freq); total = np.zeros(len(q), np.float32); amp, norm = 1.0, 0.0
    for o in range(octaves):
        total += amp * _value(q * 2 ** o + o * 17.3, seed + o); norm += amp; amp *= gain
    return total / norm


def cells(p, freq=1, seed=0): return _cells(grid(p, freq), seed).T


def ss(x, a, b):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    """Blend numbers, or colours (last axis 3) by one amount per row."""
    t = np.asarray(t)
    if t.ndim and t.shape[-1:] != (1,) and any(np.ndim(x) and np.shape(x)[-1] == 3 for x in (a, b)): t = t[..., None]
    return a + (b - a) * t
