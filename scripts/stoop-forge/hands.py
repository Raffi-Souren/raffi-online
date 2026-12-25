"""Curl the source mesh's fingers into a fist, a claw or a loose hand."""
import numpy as np
from scipy.optimize import least_squares
from human import weights


def rot(axis, a):
    axis = np.asarray(axis, float) / np.linalg.norm(axis); K = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


unit = lambda a: a / np.linalg.norm(a)
FIST = dict(curl=(72, 100, 60), thumb="wrap", spread=-1)
CLAW = dict(curl=(18, 46, 48), thumb=(0, 10, 18, 30), spread=8)
OPEN = dict(curl=(6, 12, 10), thumb=(0, 0, 4, 8), spread=3)
RELAX = dict(curl=(28, 38, 24), thumb=(0, 10, 10, 14), spread=1)
POINT = dict(curl=(72, 100, 60), thumb="wrap", spread=-1, each={2: (6, 8, 6), 3: (10, 12, 8)})


def pose(h, side, curl=(78, 102, 66), thumb="wrap", spread=0, each=None):
    """side 'l' or 'r'. Degrees for each finger joint; the thumb wraps over the fingers or takes (roll, swing, bend, bend)."""
    names, w = weights("default"); S = side.upper(); v = h.v; J = lambda n: h.joint(f"{side}-{n}"); wrist = J("hand"); at = {f: [J(f"finger-{f}-{i}") for i in range(1, 5)] for f in range(1, 6)}
    out = unit(at[3][0] - wrist); across = at[5][0] - at[2][0]; across = unit(across - out * across.dot(out))
    # Every finger is already a little bent at rest, which gives its own hinge.
    own = {f: np.cross(a[1] - a[0], a[2] - a[1]) + np.cross(a[2] - a[1], a[3] - a[2]) for f, a in at.items() if f > 1}; mean = unit(sum(unit(x) for x in own.values())); hinge = unit(across * np.sign(across.dot(mean)) * .55 + mean * .45); palm = unit(np.cross(hinge, out)); size = np.linalg.norm(at[3][0] - wrist) / .095
    mats = {}; joint = {}
    for f in range(2, 6):
        a = at[f]; R, T = np.eye(3), np.zeros(3); fan = rot(palm, np.radians(spread * (f - 3.5) * (1 if hinge.dot(across) > 0 else -1))); ax = unit(hinge * .8 + unit(own[f]) * .2); joint[f] = [a[0]]; bends = (each or {}).get(f, curl)
        for i in range(3):
            step = rot(ax, np.radians(bends[i])); step = step @ fan if i == 0 else step; c = a[i]; R2 = R @ step; T = R @ c + T - R2 @ c; R = R2; mats[f"finger{f}-{i + 1}.{S}"] = (R, T); joint[f].append(R @ a[i + 1] + T)
    a = at[1]; along = unit(a[2] - a[1]); own1 = np.cross(a[2] - a[1], a[3] - a[2]); bend = unit(own1) if np.linalg.norm(own1) > 1e-7 else unit(np.cross(along, palm))
    def thumb_at(x):
        R = rot(out, x[0]) @ rot(palm, x[1]) @ rot(hinge, x[2]); T = a[0] - R @ a[0]; got = [(R, T)]
        for i, d in ((1, x[3]), (2, x[4])): c = a[i]; R2 = R @ rot(bend, d); T = R @ c + T - R2 @ c; R = R2; got.append((R, T))
        return got
    if isinstance(thumb, str):
        # Lie across the middle bones of the first two fingers, just outside them.
        goal1 = (joint[2][1] + joint[2][2]) / 2 + palm * .0195 * size - across * .004; goal2 = (joint[3][1] * .45 + joint[3][2] * .55) + palm * .0185 * size
        def miss(x):
            m = thumb_at(x); p2 = m[1][0] @ a[2] + m[1][1]; p3 = m[2][0] @ a[3] + m[2][1]; return np.concatenate([(p2 - goal1) * 60, (p3 - goal2) * 60, x * np.array([.10, .10, .10, .06, .06])])
        best = min((least_squares(miss, x0, bounds=([-1.6, -1.6, -1.6, -.25, -.1], [1.6, 1.6, 1.6, 1.1, 1.35])) for x0 in ([0, 0, 0, .3, .4], [.6, 0, 0, .3, .5], [-.6, 0, 0, .3, .5])), key=lambda r: r.cost).x
    else: best = np.radians([thumb[0], 0, thumb[1], thumb[2], thumb[3]])
    for i, m in enumerate(thumb_at(best)): mats[f"finger1-{i + 1}.{S}"] = m
    new = np.zeros_like(v); used = np.zeros(len(v))
    for j, n in enumerate(names):
        if n in mats: R, T = mats[n]; k = w[:, j:j + 1]; new += k * (v @ R.T + T); used += w[:, j]
    h.v = v * (1 - used[:, None]) + new; return dict(wrist=wrist, out=out, across=across, palm=palm, joint=joint, size=size)
