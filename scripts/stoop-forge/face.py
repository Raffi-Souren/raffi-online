"""Skin, eyes, brows and beards, painted from the head's own landmarks."""
import numpy as np
from atlas import hexed, linear
from geo import *
from noise import cells, fbm, mix, ss, value


class Head:
    """Angles round the skull and heights measured from the eyes."""
    def __init__(s, f):
        j = f.joint; s.f = f; s.eye = j["eye.L"].copy(); s.mid = np.array([0, j["head-2"][1] - .002, s.eye[2]]); face = f.flesh.v
        front = face[(np.abs(face[:, 0]) < .004) & (face[:, 2] > j["neck"][2] + .02)]; low = front[(front[:, 2] < s.eye[2] - .06)]
        s.nose = front[np.argmin(front[:, 1] + 10 * (np.abs(front[:, 2] - s.eye[2] + .035) > .03))]; s.chin = low[np.argmin(low[:, 1] + 10 * (low[:, 2] > s.nose[2] - .045))]
        m = front[(front[:, 2] < s.nose[2] - .012) & (front[:, 2] > s.chin[2] + .012) & (front[:, 1] < s.nose[1] + .035)]; s.mouth = np.array([0, s.chin[1], s.chin[2] + (s.nose[2] - s.chin[2]) * .47]); s.top = j["head-2"][2]
        s.unit = (s.eye[2] - s.chin[2]) / .105

    def turn(s, p): return np.degrees(np.arctan2(np.abs(p[:, 0]), -(p[:, 1] - s.mid[1])))
    def high(s, p): return (p[:, 2] - s.eye[2]) / s.unit


def between(x, xs, ys): return np.interp(x, xs, ys)


def strands(p, along, across=1500, long=110, seed=3):
    """Fine lines running along a direction field."""
    a = unit(along); b = unit(np.cross(a, np.array([.3, .4, .86]))); c = np.cross(a, b)
    return value(np.stack([(p * a).sum(1) * long, (p * b).sum(1) * across, (p * c).sum(1) * across], 1), 1, seed)


def skin(f, tone, deep=None, blush=0xb5463a, lips=None, brow=None, beard=None, scalp=None, liner=None, shadow=None, sweat=.0, rough=.52, extra=None, freckles=0, tan=None):
    """tone is the mid colour; everything else is laid over it from landmarks."""
    H = Head(f); base = hexed(tone); dark = hexed(deep) if deep is not None else base ** 1.12 * np.array([.62, .5, .46]); red = hexed(blush); E = H.eye; J = f.joint
    def paint(t):
        p = t.p; m = fbm(p, 26, 4, 5); big = fbm(p, 7, 3, 9); t.rgb[:] = mix(dark, base, ss(m * .55 + big * .45, .18, .62)[:, None]); t.rough[:] = rough + .08 * (m - .5)
        pores = cells(p, 620, 2)[0]; t.h += .00011 * ss(pores, .1, .6) + .00016 * fbm(p, 210, 2, 4); near = np.abs(p[:, 0]); turn, high = H.turn(p), H.high(p); face = (p[:, 2] > H.chin[2] - .03) & (turn < 120)
        # Blood under the skin: cheeks, nose, ears, knuckles, elbows.
        def glow(c, r, k): d = np.linalg.norm((np.stack([near, p[:, 1], p[:, 2]], 1) - c) / r, axis=1); return k * np.exp(-d * d)
        b = glow((E[0] * 1.42, E[1] + .012, E[2] - .036 * H.unit), (.022, .03, .017), .34) + glow(H.nose + (0, 0, .002), (.013, .015, .014), .34) + glow((E[0] * 2.45, E[1] + .085, E[2] - .02), (.014, .03, .03), .32)
        for X in "LR": b += .34 * np.exp(-(np.linalg.norm(p - J[f"knuckle.{X}"], axis=1) / .035) ** 2) + .16 * np.exp(-(np.linalg.norm(p - J[f"elbow.{X}"], axis=1) / .05) ** 2)
        t.fill(mix(t.rgb, red, .55), where=np.clip(b, 0, .5)); t.shade(1 - .5 * (1 - ss(t.ao, .25, .95)))
        # The mask of the face: sockets a little deeper, forehead and nose bridge a little lighter.
        sock = np.exp(-(((near - E[0]) / .021) ** 2 + ((p[:, 2] - E[2] - .004) / .0125) ** 2)) * (p[:, 1] < E[1] + .02); t.shade(1 - .3 * sock)
        if shadow is not None: t.fill(shadow[0], where=shadow[1] * np.clip(np.exp(-(((near - E[0] * 1.08) / .023) ** 2 + ((p[:, 2] - E[2] - .0085) / .0085) ** 2)) * 1.4 * (p[:, 1] < E[1] + .02) * (p[:, 2] > E[2] - .001), 0, 1))
        if freckles: d, _, k = cells(p, 260, 7); t.shade(1 - .45 * freckles * (1 - ss(d, .12, .3)) * (k > .55) * np.exp(-(((near - .018) / .03) ** 2 + ((high + .035) / .022) ** 2)))
        mouth = lipmask(f, p)
        if lips is not None:
            t.fill(lips[0], rough=lips[1] if len(lips) > 1 else .38, where=mouth * (lips[2] if len(lips) > 2 else .75)); t.h -= .00025 * mouth * value(np.stack([p[:, 0] * 700, p[:, 2] * 60, p[:, 1] * 60], 1), 1, 8)
        line = np.exp(-(seam(f, p) / .0011) ** 2); t.shade(1 - .72 * line)
        if liner is not None:
            d = lidline(f, p); wing = np.exp(-(((near - E[0] - .0215) / .008) ** 2 + ((p[:, 2] - E[2] - .0045 - (near - E[0] - .0145) * .5) / .0017) ** 2)) * (p[:, 1] < E[1] + .02) if len(liner) > 2 and liner[2] else 0
            t.fill(liner[0], .4, where=np.clip(1.15 * np.exp(-(d / liner[1]) ** 2) + wing, 0, 1))
        else: t.shade(1 - .55 * np.exp(-(lidline(f, p) / .0016) ** 2))
        if brow is not None: eyebrow(t, H, near, **brow)
        if beard is not None: whiskers(t, H, turn, high, near, mouth, **beard)
        if scalp is not None: hairline(t, H, turn, high, **scalp)
        if sweat: t.rough -= sweat * ss(fbm(p, 60, 3, 12), .45, .7) * .5
        if extra: extra(t, H, turn, high, near)
        t.rough[:] = np.clip(t.rough, .24, .9)
    return paint


_masks = {}
def lipmask(f, p):
    """Lips come from the library's painted mask, carried on the vertices."""
    from scipy.spatial import cKDTree
    if id(f) not in _masks:
        import os
        from PIL import Image
        from human import DATA
        im = np.asarray(Image.open(f"{DATA}/textures/mpfb_lips.jpg").convert("L"), float) / 255; g = f.flesh.subdivide(1) if len(f.flesh.v) < 9e4 else f.flesh; uv = np.zeros((len(g.v), 2))
        for q, c in zip(g.f, g.uv): uv[list(q)] = c
        m = im[np.clip(((1 - uv[:, 1]) * im.shape[0]).astype(int), 0, im.shape[0] - 1), np.clip((uv[:, 0] * im.shape[1]).astype(int), 0, im.shape[1] - 1)]; near = (np.abs(g.v[:, 0]) < .045) & (g.v[:, 2] > f.joint["neck"][2]) & (g.v[:, 1] < f.joint["head"][1]); keep = near; _masks[id(f)] = (cKDTree(g.v[keep]), m[keep])
    tree, m = _masks[id(f)]; d, i = tree.query(p, k=4, distance_upper_bound=.02); ok = np.isfinite(d); q = np.where(ok, 1 / np.maximum(d, 1e-5) ** 2, 0); s = q.sum(1); return np.where(s > 0, (q * m[np.minimum(i, len(m) - 1)]).sum(1) / np.maximum(s, 1e-9), 0) * ok[:, 0]


def seam(f, p):
    """Distance to the line where the lips meet."""
    c = f.__dict__.setdefault("_seam", None)
    if c is None:
        lips = lipmask(f, f.flesh.v) > .5; v = f.flesh.v[lips]; xs = np.linspace(-.03, .03, 25); pts = []
        for x in xs:
            q = v[np.abs(v[:, 0] - x) < .0026]
            if len(q) < 4: continue
            # The crease: the deepest visible point between the two lips.
            z = np.linspace(q[:, 2].min() + .001, q[:, 2].max() - .001, 24); best = None
            for h in z:
                hit = f.layers[0].ray_cast((x, q[:, 1].min() - .05, h), (0, 1, 0), .12)
                if hit[0] is not None and (best is None or hit[0][1] > best[1]) and hit[0][1] < q[:, 1].max() + .02: best = tuple(hit[0])
            if best: pts.append(best)
        c = f._seam = np.array(pts) if pts else np.zeros((1, 3))
    from scipy.spatial import cKDTree
    fine = curve(c, 160) if len(c) > 2 else c; return cKDTree(fine).query(p, workers=-1)[0]


def lidline(f, p):
    """Distance to the edge of the eyelids, from the lash strips' roots."""
    from scipy.spatial import cKDTree
    if "_lid" not in f.__dict__: f._lid = cKDTree(np.concatenate([f.lashes[X].subdivide(1).v for X in "LR"]))
    return f._lid.query(p, workers=-1)[0]


def eyebrow(t, H, near, color=0x1a120e, inner=.0105, outer=.052, low=.0165, arch=.0085, tail=-.002, thick=.0052, angry=.004, strength=.95, slit=None):
    p = t.p; x = np.clip((near - inner) / (outer - inner), 0, 1); u = H.unit; c = H.eye[2] + u * (low + arch * np.sin(np.pi * np.clip(x * .82 + .08, 0, 1)) + tail * x * x - angry * (1 - x) ** 2); w = u * thick * (1 - .62 * x) * ss(x, -.02, .1); d = (p[:, 2] - c) / np.maximum(w, 1e-5); inside = (near > inner - .003) & (near < outer + .002) & (p[:, 1] < H.eye[1] + .03)
    lean = np.stack([np.sign(p[:, 0]) * (.45 + .6 * x), 0 * x, 1.05 - 1.5 * x], 1); hair = strands(p, lean, 1500, 130); m = np.clip((1 - ss(np.abs(d), .5, 1.25)) * 1.25, 0, 1) * inside
    if slit is not None: m = m * (1 - np.exp(-((p[:, 0] - slit[0] - (p[:, 2] - c) * .3) / .0014) ** 2))
    t.fill(color, .55, where=np.clip(m * strength * (.78 + .5 * hair), 0, 1)); t.h += .0007 * m * (.4 + hair)


def soulgap(near, high):
    """Bare corners either side of the lower lip."""
    return .85 * np.exp(-(((near - .017) / .006) ** 2 + ((high + .0935) / .005) ** 2))


def whiskers(t, H, turn, high, near, mouth, color=0x1c1410, length=.0, density=.9, side=66, cheek=(-.03, -.048), mustache=True, neck=-.138, soul=True, line=.012, goatee=False, fade=.3):
    """A trimmed beard from the sideburns to the chin."""
    p = t.p; top = between(turn, [0, 5, 14, 24, 42, side, side + 12, side + 22], [-.0535, -.0555, -.0565, -.058, cheek[1], cheek[0], .004, .02]); under = between(turn, [0, 40, 80, 110], [neck, neck + .004, neck + .03, neck + .06]); edge = .003 + line * .25; n = (fbm(p, 190, 2, 21) - .5) * .008
    m = ss(top - high + n, -edge, edge) * ss(high - under + n, -.006, .008) * (1 - ss(turn, side + 14, side + 24))
    if goatee: m = m * (1 - ss(turn, 22, 30))
    if not mustache: m = m * (1 - ss(high, -.093, -.086) * (turn < 24))
    m = m * (1 - ss(mouth, .15, .5)) * (1 - np.exp(-(((near) / .004) ** 2 + ((high + .056) / .005) ** 2)) * .5) * (1 - soulgap(near, high))
    down = np.stack([p[:, 0] * 3, -.12 + 0 * near, -1 + 0 * near], 1); hair = strands(p, down, 1150, 70, 31); m = np.clip(m * density * (1 - fade * (1 - hair)), 0, 1); t.fill(color, .62, where=m); t.shade(.72 + .56 * hair, where=m); t.h += (.0009 + length) * m * (.35 + hair)


def hairline(t, H, turn, high, color=0x15100d, front=.06, temple=.045, side=-.01, back=-.07, soft=.006, density=.97, comb=(0, 1, .6), sideburn=True):
    p = t.p; line = between(turn, [0, 22, 38, 52, 64, 72, 82, 100, 125, 180], [front, front - .002, temple, temple - .012, .012, side if sideburn else .012, side, .015, back, back - .01]); n = (fbm(p, 170, 2, 41) - .5) * .006; m = ss(high - line + n, -soft, soft); ear = np.linalg.norm((np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1) - (H.eye[0] * 2.55, H.mid[1] + .006, H.eye[2] - .012)) / (.03, .028, .04), axis=1); m = m * ss(ear, .8, 1.05); hair = strands(p, np.broadcast_to(np.array(comb, float), p.shape), 1100, 60, 51)
    m = np.clip(m * density, 0, 1); t.fill(color, .6, where=m); t.shade(.7 + .6 * hair, where=m); t.h += .0006 * m * hair


def eyeball(f, X, iris=0x5b3a1e, ring=0x1a0f08, r=None, glow=None, slit=False, white=0xf2ebe4, size=1.0, look=(0, 0), push=.0):
    """A proper eyeball with a painted iris and a shaded upper lid."""
    c = f.joint[f"eye.{X}"].copy(); r = r or .0168; sgn = 1 if X == "L" else -1; axis = unit(np.array([np.sin(np.radians(look[0])) + sgn * .02, -1, np.sin(np.radians(look[1])) - .01])); c = c + axis * push; prof = [(np.sin(a) * r, np.cos(a) * r) for a in np.linspace(.0001, 1.9, 13)]; g = lathe(prof, 20, c, axis); 
    if (g.normals() * unit(g.v - c)).sum(1).mean() < 0: g.flip()
    f.hold(g, "head")
    def paint(t):
        d = unit(t.p - c); a = np.degrees(np.arccos(np.clip(d @ axis, -1, 1))) / size; up = d[:, 2] - axis[2]; side = d - axis * (d @ axis)[:, None]; th = np.arctan2(side[:, 2], side[:, 0])
        t.fill(white, .16); t.fill(0xc4574a, where=.32 * ss(a, 38, 70)); fib = value(np.stack([np.cos(th) * 14, np.sin(th) * 14, a * .1], 1), 1, 5); col = mix(hexed(ring), hexed(iris), ss(a, 26.5, 22)[:, None]) * (.55 + .95 * fib)[:, None] * (.75 + .8 * ss(a, 22, 12))[:, None]; pupil = np.hypot(side[:, 0] * (2.6 if slit else 1), side[:, 2] * (.8 if slit else 1)) < np.sin(np.radians(9.5 * size)); m = 1 - ss(a, 25.6, 27.4); t.rgb = mix(t.rgb, col, m); t.fill(0x050304, where=pupil * 1.)
        t.shade(1 - .62 * ss(up, .1, .42)); t.rough[:] = .07
        spark = np.exp(-((side[:, 0] - (-.2)) ** 2 + (side[:, 2] - .2) ** 2) / .0032); t.fill(0xffffff, where=spark * .92)
        if glow: t.light(glow, 1.0, where=m * (1 - pupil))
    f.add(f"eye.{X}", g, paint, uv="smart", density=2.2, kind=(0, 0, 0, 0), ao=False); return g
