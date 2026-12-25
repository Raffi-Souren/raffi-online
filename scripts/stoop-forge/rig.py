"""The arcade skeleton: a flat set of bones, each placed on its own by the game."""
import numpy as np
from human import weights

SIDES = ("L", "R")
BONES = ["pelvis", "waist", "chest", "neck", "head"] + [f"{b}.{s}" for s in SIDES for b in
         ("shoulder", "arm", "elbow", "fore", "hand", "thigh", "knee", "shin", "foot", "toe")]
INDEX = {b: i for i, b in enumerate(BONES)}


def bone_for(n):
    side = n[-1] if n[-2:] in (".L", ".R") else ""
    k = n[:-2] if side else n
    def s(b): return [(f"{b}.{side}", 1)]
    if k in ("root", "pelvis", "spine05"): return [("pelvis", 1)]
    if k == "spine04": return [("pelvis", .35), ("waist", .65)]
    if k == "spine03": return [("waist", .65), ("chest", .35)]
    if k in ("spine02", "spine01", "breast"): return [("chest", 1)]
    if k in ("neck01", "neck02", "neck03"): return [("neck", 1)]
    if k in ("clavicle", "shoulder01"): return s("shoulder")
    if k in ("upperarm01", "upperarm02"): return s("arm")
    if k in ("lowerarm01", "lowerarm02"): return s("fore")
    if k in ("upperleg01", "upperleg02"): return s("thigh")
    if k in ("lowerleg01", "lowerleg02"): return s("shin")
    if k == "foot": return s("foot")
    if k.startswith("toe"): return s("toe")
    if k == "wrist" or k.startswith(("finger", "metacarpal")): return s("hand")
    return [("head", 1)]


def skin():
    """Per-vertex weights for the whole source mesh, with soft hinge bones at
    the elbow and knee so a deep bend keeps its volume."""
    names, w = weights("default")
    out = np.zeros((len(w), len(BONES)))
    for j, n in enumerate(names):
        for b, k in bone_for(n): out[:, INDEX[b]] += w[:, j] * k
    out /= np.maximum(out.sum(1, keepdims=True), 1e-9)
    for s in SIDES:
        for a, hinge, b in (("arm", "elbow", "fore"), ("thigh", "knee", "shin")):
            A, H, B = (INDEX[f"{x}.{s}"] for x in (a, hinge, b))
            m = 2 * np.minimum(out[:, A], out[:, B])
            out[:, H] = m * .8; out[:, A] -= m * .4; out[:, B] -= m * .4
    return out
