"""Clothes: cut from the body, hung by simulation, trimmed along their edges."""
import numpy as np
import rig
from cloth import drape
from geo import *
from geo import _edges
from noise import ss
from sculpt import Clay, euler
from sculpt import ADD, CUT, KEEP

I = rig.INDEX


def rims(g):
    """Open edges as ordered lines of vertices. Returns (indices, closed)."""
    nxt, into = {}, set()
    for (a, b), fs in _edges(g).items():
        if len(fs) == 1:
            q = g.f[fs[0]]; k = q.index(a); a, b = (a, b) if q[(k + 1) % len(q)] == b else (b, a); nxt.setdefault(a, []).append(b); into.add(b)
    out = []
    for a in [a for a in nxt if a not in into] + list(nxt):
        while nxt.get(a):
            line = [a]
            while nxt.get(line[-1]) and (len(line) == 1 or line[-1] != a): line.append(nxt[line[-1]].pop())
            closed = line[-1] == a; out.append((line[:-1] if closed else line, closed))
    return sorted(out, key=lambda x: -len(x[0]))


def share(g, *bones): return g.w[:, [I[b] for b in bones]].sum(1)


def both_sides(*names): return [f"{n}.{s}" for n in names for s in "LR"]


def face_mean(g, x): return np.array([np.mean(x[list(q)], axis=0) for q in g.f])


def torso_cut(f, low, high, sleeve=None, gap=None, source=None):
    """The torso (and sleeves down to a fraction of the arm) of the tights."""
    g = source or f.tights; c = face_mean(g, g.v); arm = face_mean(g, share(g, *both_sides("arm", "elbow", "fore", "hand"))); keep = (c[:, 2] > low) & (c[:, 2] < high) | (arm > .5)
    for X, sgn in (("L", 1), ("R", -1)):
        a, e, w = f.joint[f"shoulder.{X}"], f.joint[f"elbow.{X}"], f.joint[f"wrist.{X}"]; on = (c[:, 0] * sgn > abs(a[0]) * .8) & (arm > .35)
        t1 = ((c - a) @ (e - a)) / ((e - a) @ (e - a)); t2 = ((c - e) @ (w - e)) / ((w - e) @ (w - e)); t = np.where(t1 < 1, t1, 1 + np.clip(t2, 0, 2)); limit = sleeve[X] if isinstance(sleeve, dict) else sleeve
        keep &= ~on | (t < (limit if limit is not None else -1))
    if gap is not None: keep &= ~((c[:, 1] < f.joint["neck"][1] - .02) & (np.abs(c[:, 0]) < np.vectorize(gap)(c[:, 2])) & (arm < .3))
    return g.keep(keep)


def pull_down(f, g, waist, hem, rings=7, flare=1.35, front=None, lengths=None):
    """Extend the lowest edge of a cut downwards into a skirt."""
    line = max((l for l, c in rims(g)), key=lambda l: sum(g.v[i, 2] < waist + .03 for i in l)); low = [i for i in line if g.v[i, 2] < waist + .03]
    # keep it one run: rotate the list so the run starts after a gap
    pos = [line.index(i) for i in low]; n = len(line); marks = set(pos); start = next((p for p in pos if (p - 1) % n not in marks), pos[0]); run = []; p = start
    while p % n in marks and len(run) < len(pos): run.append(line[p % n]); p += 1
    whole = len(run) == n; c = g.v[run].mean(0); c = np.array([0, c[1], 0]); v = [g.v]; f_ = list(g.f); w = [g.w]; prev = run; m = len(run); base = len(g.v); zs = np.linspace(0, 1, rings + 1)[1:]; top = g.v[run]
    for k, z in enumerate(zs):
        d = top - c; d[:, 2] = 0; th = np.arctan2(d[:, 0], -d[:, 1]); h = hem if lengths is None else lengths(th); q = c + d * (1 + (flare - 1) * z ** .8); q[:, 2] = top[:, 2] + (h - top[:, 2]) * z; v.append(q); w.append(g.w[run]); cur = list(range(base + k * m, base + (k + 1) * m))
        for i in range(m if whole else m - 1): j = (i + 1) % m; f_.append((prev[j], prev[i], cur[i], cur[j]))
        prev = cur
    out = Geo(np.concatenate(v), f_, {}, np.concatenate(w)); n0 = out.normals()
    return out


def loosen(g, amount, relax=6):
    """Ease a cut away from the body, forgetting the anatomy underneath."""
    g = g.copy(); n = g.normals()
    for _ in range(relax): n = unit(n + _nbr(g) @ n)
    amount = amount(g.v) if callable(amount) else amount; g.v = g.v + n * np.broadcast_to(np.asarray(amount, float), (len(g.v),))[:, None]; g.smooth(relax, .5, keep_edges=True); return g


def _nbr(g):
    from geo import _adjacency
    return _adjacency(g)[0]


def trousers(f, waist, ankle, ease=lambda d: .006 + .04 * d, extra=1.05, subdivide=1, frames=34, solids=(), pin=.07, bend=.5, tension=16, cuff=None, only=None, gather=None):
    """Hang a pair of trousers. ease runs over 0 at the waist to 1 at the ankle."""
    g = f.tights; c = face_mean(g, g.v); arm = face_mean(g, share(g, *both_sides("arm", "elbow", "fore", "hand"))); z0 = {X: (ankle[X] if isinstance(ankle, dict) else ankle) for X in "LR"}
    keep = (arm < .05) & (c[:, 2] < waist) & (c[:, 2] > np.where(c[:, 0] > 0, z0["L"], z0["R"])); g = g.keep(keep).subdivide(1 + subdivide); n = g.normals(); d = np.clip((waist - g.v[:, 2]) / (waist - np.where(g.v[:, 0] > 0, z0["L"], z0["R"])), 0, 1); g.v += n * np.vectorize(ease)(d)[:, None]
    top = g.v[:, 2].max(); knee = f.joint["knee.L"][2]; lo = g.v[:, 2] < knee; g.v[lo, 2] = knee - (knee - g.v[lo, 2]) * extra; g.tag(down=d); p = ss(g.v[:, 2], top - pin, top - pin * .25)
    if gather is not None: p = np.maximum(p, gather(g))
    if cuff: p = np.maximum(p, ss(d, 1 - cuff, 1 - cuff * .35))
    if frames: w = g.w; g = drape(g, [f.flesh, *solids], p, frames, tension, bend); g.w = w
    return g


def rounds(f, X, z, lift=.004, n=36):
    """The outline of a leg at a height, just outside whatever is on it."""
    a, b = (f.joint[f"knee.{X}"], f.joint[f"ankle.{X}"]) if z < f.joint[f"knee.{X}"][2] else (f.joint[f"hip.{X}"], f.joint[f"knee.{X}"]); t = (z - a[2]) / (b[2] - a[2]); return t


def shoe(f, X, height=.17, bulk=1.0, length=1.0, sole=.03, toe=.0, wedge=.008, collar=.0, pointed=0, shaft=0, split=False, lugs=False, step=.0032):
    """Sculpt a shoe or boot round the foot. Returns (upper, sole) with numbers
    for the painter: l heel to toe, s side, h height."""
    J = f.joint; A, B, T = J[f"ankle.{X}"], J[f"ball.{X}"], J[f"tip.{X}"]; fw = unit((T - A) * (1, 1, 0)); sd = np.cross((0, 0, 1), fw); foot = f.flesh.keep(lambda q: f.flesh.w[list(q)][:, [I[f"foot.{X}"], I[f"toe.{X}"]]].sum(1).mean() > .5); l = (foot.v - A) @ fw; heel, tip = l.min() - .006, l.max() + .008; mid = np.median((foot.v - A) @ sd); L = (tip - heel) * length; k = bulk; up = np.array([0, 0, 1.]); o = A * (1, 1, 0) + fw * heel + sd * mid * .5
    P = lambda a, b, c: o + fw * (a * L) + sd * (b * k) + up * c; R = np.stack([fw, sd, up], 1); s0 = sole; c = Clay(); wid = lambda a: k * np.interp(a, [0, .12, .3, .5, .7, .85, 1], [.028, .034, .033, .037, .046, .042, .024 - pointed * .012])
    inner = 1 if X == "L" else -1       # the big toe's side carries more
    for a, r, h, b in ((.11, .036, .05, 0), (.24, .036, .055, 0), (.42, .039, .046, .002), (.56, .043, .035, .003), (.7, .0465, .027, .003), (.84, .0405, .022, .002), (.93 + pointed * .02, .028 - pointed * .008, .017, .0)): c.ball(P(a, -b * inner, s0 + h * .8), (.05 * L / .3, r * k, h * (1 + toe * (a > .6)) + .008), k=.035, R=R, tag="upper")
    c.path([P(.5, 0, s0 + .055), P(.36, 0, s0 + .085), P(.25, 0, s0 + .115)], np.array([.03, .037, .04]) * k, k=.03, tag="tongue"); ank = A + up * (s0 * .3); top = height + (sole - .02)
    leg = unit(J[f"knee.{X}"] - A); q = [ank + leg * h for h in np.linspace(-.02, max(top - A[2], .03), 6)]; rad = np.interp(np.linspace(0, 1, 6), [0, .3, 1], [.043, .042, .046 + shaft]) * k; c.path(q, rad, k=.03, tag="shaft")
    if collar: c.ring(q[-1], (rad[-1] - .002), collar, k=.012, R=frame_to(leg), tag="collar")
    c.plane(q[-1] + leg * .004, leg, k=.002, op=KEEP, tag="shaft"); c.plane(P(.5, 0, s0 + .002), -up, k=.004, op=KEEP, tag="upper")
    lo, hi = np.minimum(o - .1, q[-1] - .11), np.maximum(o + .1, q[-1] + .11); e = P(1.05, 0, 0); lo, hi = np.minimum(lo, e - .08), np.maximum(hi, e + .08); lo[2] = 0; g = c.mesh(lo, hi, step)
    S = Clay(); m = 15; a = np.linspace(.0, 1, m)
    for i in range(m): S.stick(P(.045 + a[i] * .905, -(.003 * inner if .4 < a[i] < .95 else 0), .0), P(.045 + a[i] * .905, -(.003 * inner if .4 < a[i] < .95 else 0), .07), wid(a[i]) + .0035, k=.03, tag="sole")
    S.plane(P(0, 0, s0 + .009 + 0 * wedge), up, k=.004, op=KEEP); S.plane(P(0, 0, 0), -up, k=.004, op=KEEP); S.plane(P(1, 0, .0), unit(-up * .93 + fw * .36), k=.02, op=KEEP)
    if lugs:
        for i in range(9): S.slab(P(.06 + i * .11, 0, -.002), (.0055, .09, .008), .002, .002, R=R, op=CUT, tag="tread")
    b = S.mesh((lo[0], lo[1], -.01), (hi[0], hi[1], .06), step)
    for z in (g, b): z.tag(l=((z.v - o) @ fw) / L, s=((z.v - o) @ sd) / (.045 * k), h=z.v[:, 2] - s0); w = np.zeros((len(z.v), len(rig.BONES))); bend = ss(z.a["l"], .66, .78); shin = ss((z.v - A) @ leg, .035, .12); w[:, I[f"toe.{X}"]] = bend; w[:, I[f"shin.{X}"]] = shin * (1 - bend); w[:, I[f"foot.{X}"]] = (1 - bend) * (1 - shin); z.w = w
    g.frame = b.frame = dict(o=o, fw=fw, sd=sd, L=L, P=P, sole=s0, top=q[-1], leg=leg, r=rad[-1], R=R, k=k)
    return g, b


def frame_to(z, ref=(0, -1, 0)):
    """A rotation whose third axis is z."""
    z = unit(z); x = np.array(ref, float); x = unit(x - z * x.dot(z)) if abs(z.dot(x)) < .95 else unit(np.cross(z, (1, 0, 0))); return np.stack([x, np.cross(z, x), z], 1)


def laces(fr, rows=5, width=.03, r=.0026, start=.5, end=.27, lift=.004, probe=None):
    """Crossed laces over the tongue."""
    out = []
    for i in range(rows):
        a = start + (end - start) * i / (rows - 1); b = start + (end - start) * (i + .7) / (rows - 1)
        for s in (-1, 1):
            pts = []
            for t in np.linspace(0, 1, 6):
                p = fr["P"](a + (b - a) * t, s * width * (1 - 2 * t), .25); d = -unit(np.array([0, 0, 1.]) - fr["fw"] * -.25)
                hit = probe.ray_cast(tuple(p), tuple(d), .4)
                if hit[0] is not None: pts.append(np.array(hit[0]) - d * (lift + .002 * np.sin(np.pi * t) * (s > 0)))
            if len(pts) > 3: out.append(tube(curve(pts, 7), r, 5, flat=.6))
    return join(*out) if out else None


def swing(f, name, g, top, hem, angles, segments=2, parent="pelvis", stiff=.22, drag=.06, radius=.03, center=None, blend=.55, keep=None):
    """Give a hanging skirt chains at the given angles (degrees; 0 front, + left)."""
    c = np.array([0, f.joint["pelvis"][1], 0]) if center is None else np.asarray(center, float); d = g.v - c; th = np.degrees(np.arctan2(d[:, 0], -d[:, 1])); z = g.v[:, 2]; low = hem if callable(hem) else (lambda a: hem)
    names = []
    for i, a in enumerate(angles):
        near = np.abs((th - a + 180) % 360 - 180) < 26; pts = []
        for k in np.linspace(0, 1, segments + 1):
            h = top + (low(a) - top) * k; m = near & (np.abs(z - h) < .035); r = np.linalg.norm(d[m][:, :2], axis=1).mean() if m.any() else .16; pts.append(c * (1, 1, 0) + r * np.array([np.sin(np.radians(a)), -np.cos(np.radians(a)), 0]) + (0, 0, h))
        f.chain(f"{name}{i}", pts, parent, stiff, drag, radius); names.append(f"{name}{i}")
    if g.w is None: f.wear(g)
    old = np.zeros((len(g.v), f.width)); old[:, :g.w.shape[1]] = g.w; A = np.array(angles, float); W = np.zeros((len(g.v), len(A)))
    order = np.argsort(A); full = len(A) > 2 and (A.max() - A.min()) > 200
    for k in range(len(A)):
        i, j = order[k], order[(k + 1) % len(A)]; span = (A[j] - A[i]) % 360 or 360; u = ((th - A[i]) % 360) / span; m = u <= 1
        if k == len(A) - 1 and not full: W[m & (u <= .5), i] = 1; W[m & (u > .5), j] = 1
        else: W[m, i] = np.maximum(W[m, i], 1 - ss(u[m], .1, .9)); W[m, j] = np.maximum(W[m, j], ss(u[m], .1, .9))
    W /= np.maximum(W.sum(1, keepdims=True), 1e-6); bottom = np.vectorize(low)(th); x = (top - z) / np.maximum(top - bottom, 1e-3); on = ss(x, -.06, .1); new = np.zeros_like(old)
    for k, n in enumerate(names): t = Geo(g.v, []); f.hang(t, n, x, blend=blend); new += t.w * W[:, k:k + 1]
    if keep is not None: on = on * keep
    g.w = old * (1 - on)[:, None] + new * on[:, None]; return g


# --- paint for cloth ----------------------------------------------------------

def art(name):
    """A print from the art folder, as rows of linear colour with alpha."""
    import os
    from PIL import Image
    from atlas import linear
    a = np.asarray(Image.open(os.path.join(os.environ.get("STOOP_WORK", os.path.join(os.path.dirname(__file__), "work")), "art", name)).convert("RGBA"), float) / 255; a[..., :3] = linear(a[..., :3]); return a


def print_on(t, im, u, v, where=1., rough=None, metal=None, raised=.0005, glow=0):
    """Lay a picture on the cloth: u across and v down, both 0 to 1."""
    h, w = im.shape[:2]; ok = np.asarray(where, float) * (u > 0) * (u < 1) * (v > 0) * (v < 1); x, y = np.clip(u * w - .5, 0, w - 1.001), np.clip(v * h - .5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); a, b = (x - i)[:, None], (y - j)[:, None]; c = (im[j, i] * (1 - a) + im[j, i + 1] * a) * (1 - b) + (im[j + 1, i] * (1 - a) + im[j + 1, i + 1] * a) * b; m = c[:, 3] * ok
    t.rgb += (c[:, :3] - t.rgb) * m[:, None]; t.h += raised * m
    if rough is not None: t.rough += (rough - t.rough) * m
    if metal is not None: t.metal += (metal - t.metal) * m
    if glow: t.glow = np.maximum(t.glow, c[:, :3] * (m * glow)[:, None])
    return m


def ridge(x, sharp=1.6): return (.5 + .5 * np.cos(2 * np.pi * x)) ** sharp


def folds(t, a, b, at=0., reach=.08, count=14, amp=.0022, seed=1, side=0, where=1.):
    """Gathers running away from a cinched line at a point along a limb. side +1/-1 keeps them to one side."""
    a, b = np.asarray(a, float), np.asarray(b, float); ax = unit(b - a); s = (t.p - a) @ ax - at; r = t.p - a - ax * ((t.p - a) @ ax)[:, None]; F = frame_to(ax); th = np.arctan2(r @ F[:, 1], r @ F[:, 0]) / (2 * np.pi); from noise import value
    ring = np.stack([np.cos(th * 2 * np.pi), np.sin(th * 2 * np.pi)], 1); warp = value(np.c_[ring * 2.2, s * 9], 1, seed) * 1.6 + value(np.c_[ring * 5, s * 22], 1, seed + 1) * .5; k = value(np.c_[ring * 3.1, s * 4], 1, seed + 2); fall = np.exp(-np.abs(s) / (reach * (.4 + 1.1 * k))); fall = fall * (np.sign(s) == side) if side else fall; h = amp * (ridge(th * count + warp) - .4) * fall * where; t.h += h; t.shade(1 + 55 * np.clip(h, -.004, .003)); return t


def creases(t, amp=.0012, freq=9, lean=(1, 1, .35), seed=4, where=1., dark=45):
    """Soft slack creases, longer than they are wide."""
    from noise import fbm, value
    q = t.p * np.asarray(lean, float) * freq; w = np.stack([value(q * .5 + 3, 1, seed), value(q * .5 + 9, 1, seed + 1), value(q * .5 + 17, 1, seed + 2)], 1) * 1.1; n = value(q + w, 1, seed + 3) * .75 + value(q * 2.1 + w, 1, seed + 4) * .25; r = ss(np.abs(2 * n - 1), .5, 0); m = value(t.p * freq * .35, 1, seed + 5); h = amp * (r - .35) * ss(m, .25, .65) * where; t.h += h; t.shade(1 + dark * np.clip(h, -.003, .003)); return t


def weave(t, size=.0016, amp=.00012, twill=0.):
    p = t.p * 2 * np.pi / size; t.h += amp * (np.sin(p[:, 0] + p[:, 2] * twill) + np.sin(p[:, 2] - p[:, 1])); return t


def stitch(t, d, pitch=.006, width=.0011, color=None, along=None, where=1.):
    """A run of stitches where d (a distance) is near zero."""
    a = along if along is not None else t.p[:, 2] + t.p[:, 0]; m = np.exp(-(d / width) ** 2) * (np.abs((a / pitch) % 1 - .5) < .34) * where; t.h += .0004 * m - .0005 * np.exp(-(d / (width * 2)) ** 2) * where
    if color is not None: t.fill(color, .7, 0, where=m)
    return t
