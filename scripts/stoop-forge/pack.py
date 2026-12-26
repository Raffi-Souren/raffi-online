"""Turn a finished fighter into the one file the game downloads.

The file is a gzip stream: a 32-bit header length, a JSON header, then packed
arrays and WebP sheets. Numbers are quantized, stored as differences from the
vertex before and split into byte planes, which gzip then squeezes well.

Game space: +X forward, +Y up, +Z to the character's right.
"""
import gzip, io, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy.spatial import ConvexHull

game = lambda p: np.stack([-p[..., 1], p[..., 2], -p[..., 0]], -1)


def planes(a, bits=16):
    """Difference (wrapped to the width, or a big step would lose its top bit), zigzag, split into bytes."""
    a = np.asarray(a, np.int64); d = np.diff(a, axis=0, prepend=np.zeros((1,) + a.shape[1:], np.int64)); half = 1 << (bits - 1); d = (d + half) % (2 * half) - half; z = ((d << 1) ^ (d >> 63)).astype(np.uint32); out = [z[:, k] for k in range(z.shape[1])] if z.ndim == 2 else [z]
    return b"".join((c >> s & 255).astype(np.uint8).tobytes() for c in out for s in range(0, bits, 8))


def octa(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); x, y = n[:, 0], n[:, 1]; m = n[:, 2] < 0; sx, sy = np.where(x >= 0, 1, -1), np.where(y >= 0, 1, -1); return np.stack([np.where(m, (1 - np.abs(y)) * sx, x), np.where(m, (1 - np.abs(x)) * sy, y)], 1)


def webp(path, size, quality, exact=False):
    im = Image.open(path).convert("RGB")
    if im.size[0] != size: im = im.resize((size, size), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, "WEBP", quality=quality, method=6, use_sharp_yuv=True); return b.getvalue()


def pack(folder, out, sizes=(1024, 1024, 512, 512), quality=(84, 88, 80, 80)):
    d = np.load(f"{folder}/mesh.npz"); rig = json.load(open(f"{folder}/rig.json")); k = rig.get("tall", 2.0) / d["v"][:, 2].max(); d = dict(d, v=d["v"] * k); v, n = game(d["v"]), game(d["n"]); w = d["w"]; order = np.argsort(-w, 1)[:, :4]; z = np.take_along_axis(w, order, 1); z = z / z.sum(1, keepdims=True); q = np.floor(z * 255).astype(int); q[:, 0] += 255 - q.sum(1); order = np.where(q > 0, order, 0)
    lo, hi = v.min(0), v.max(0); span = float((hi - lo).max()); P = np.round((v - lo) / span * 16383).astype(int); N = np.round((octa(n) * .5 + .5) * 1023).astype(int); U = np.round(np.stack([d["uv"][:, 0], 1 - d["uv"][:, 1]], 1).clip(0, 1) * 8191).astype(int); K = np.round(np.concatenate([d["kind"], d["shade"][:, None]], 1).clip(0, 1) * 255).astype(int)
    key = np.concatenate([P, N, U, order, q, K], 1); uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); F = inv.ravel()[d["f"]]; good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, side = F[good], d["side"][good]
    # Closed surfaces first, then hair, then cloth with a lining: the last two are drawn from both sides.
    runs = [int((side == k).sum()) for k in range(3)]; F = np.concatenate([strips(F[side == k], len(uniq)) for k in range(3) if runs[k]]); seen = np.full(len(uniq), -1); flat = F.ravel(); _, at = np.unique(flat, return_index=True); firsts = flat[np.sort(at)]; seen[firsts] = np.arange(len(firsts)); F = seen[F]; uniq = uniq[firsts]; m = len(uniq)
    P, N, U, J, W, K = np.split(uniq, [3, 5, 7, 11, 15], 1)
    # Points that can touch the ground: the hull of what each bone mostly owns.
    pos = P / 16383 * span + lo; top = J[np.arange(m), W.argmax(1)]; hull = []
    for b in np.unique(top):
        ids = np.flatnonzero(top == b)
        try: hull += list(ids[ConvexHull(pos[ids]).vertices]) if len(ids) > 12 else list(ids)
        except Exception: hull += list(ids)
    hull = np.sort(np.array(hull)); g = lambda p: [round(float(x) * k, 5) for x in (-p[1], p[2], -p[0])]
    head = dict(id=rig["id"], name=rig["name"], vertices=m, triangles=len(F), low=[round(float(x), 6) for x in lo], span=round(span, 6), hull=len(hull), runs=runs, lining=rig["lining"], bones=rig["bones"], joints={a: g(b) for a, b in rig["joints"].items()}, chains=[{**{a: b for a, b in c.items() if a not in ("a", "b")}, "a": g(c["a"]), "b": g(c["b"])} for c in rig["chains"]], pose={a: b * k for a, b in rig.get("pose", {}).items()})
    body = planes(P) + planes(N) + planes(U) + planes(J, 8) + planes(W, 8) + planes(K, 8) + planes(hull, 32) + planes(F.ravel(), 32); images = [webp(f"{folder}/{x}.png", s, e) for x, s, e in zip(("color", "normal", "orm", "glow"), sizes, quality)]
    if np.asarray(Image.open(f"{folder}/glow.png")).max() < 8: images[3] = b""
    head["images"] = [len(x) for x in images]; h = json.dumps(head, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4); raw = struct.pack("<I", len(h)) + h + body + b"".join(images); z = gzip.compress(raw, 9, mtime=0); open(out, "wb").write(z)
    print(f"  {rig['name']}: {m} vertices, {len(F)} triangles, {len(hull)} ground points, sheets {[len(x) // 1024 for x in images]} KB, file {len(z) / 1024:.0f} KB"); return head


def strips(F, n):
    """A quick vertex-cache order: keep following triangles that reuse fresh corners."""
    from collections import deque
    use = [[] for _ in range(n)]
    for i, t in enumerate(F):
        for v in t: use[v].append(i)
    done = np.zeros(len(F), bool); out = []; cache = deque(maxlen=24); start = 0
    while len(out) < len(F):
        best, score = -1, -1; inside = set(cache)
        for v in cache:
            for t in use[v]:
                if not done[t]:
                    s = sum(x in inside for x in F[t])
                    if s > score: best, score = t, s
            if score >= 3: break
        if best < 0:
            while done[start]: start += 1
            best = start
        done[best] = True; out.append(best)
        for x in F[best]:
            if x in cache: cache.remove(x)
            cache.appendleft(x)
    return F[out]


if __name__ == "__main__": pack(sys.argv[1], sys.argv[2])
