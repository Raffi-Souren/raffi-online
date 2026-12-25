"""A CC0 MakeHuman/MPFB body mixed with numpy: no add-on, no scene state.

Everything returned is in Blender space and metres: +Z up, facing -Y, the
character's left on +X.
"""
import gzip, json, os
from functools import lru_cache
import numpy as np

DATA = os.environ.get("MPFB_DATA", os.path.join(os.path.dirname(__file__), "..", "src/mpfb/src/mpfb/data"))


def to_blender(v):
    """MakeHuman is Y up and faces +Z, in decimetres."""
    v = np.asarray(v, float)
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1) * .1


@lru_cache(None)
def base():
    verts, uvs, faces, fuv, group = [], [], [], [], []
    name = "body"
    names = []
    for line in open(f"{DATA}/3dobjs/base.obj"):
        if line.startswith("v "): verts.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("vt "): uvs.append([float(x) for x in line.split()[1:3]])
        elif line.startswith("g "): name = line.split()[1]
        elif line.startswith("f "):
            p = [q.split("/") for q in line.split()[1:]]
            faces.append([int(q[0]) - 1 for q in p]); fuv.append([int(q[1]) - 1 for q in p]); names.append(name)
    return dict(verts=np.array(verts), uvs=np.array(uvs), faces=faces, fuv=fuv, names=np.array(names))


@lru_cache(None)
def target(name):
    path = f"{DATA}/targets/{name}.target.gz"
    idx, d = [], []
    with gzip.open(path, "rt") as f:
        for line in f:
            if line[0] == "#": continue
            p = line.split()
            if len(p) == 4: idx.append(int(p[0])); d.append([float(x) for x in p[1:]])
    return np.array(idx, int), np.array(d, float).reshape(-1, 3)


def split(value, low, mid, high):
    if value > .5: return [(high, (value - .5) * 2), (mid, 1 - (value - .5) * 2)]
    return [(low, (.5 - value) * 2), (mid, 1 - (.5 - value) * 2)]


def macro(gender=1, muscle=.8, weight=.5, height=.5, ideal=.7, race=(0, 0, 1), age="young"):
    """gender 1 male, 0 female. race = african, asian, caucasian mix."""
    mix = {}
    def add(name, w):
        if w > 1e-4: mix[name] = mix.get(name, 0) + w
    for g, gw in (("male", gender), ("female", 1 - gender)):
        for r, rw in zip(("african", "asian", "caucasian"), race):
            add(f"macrodetails/{r}-{g}-{age}", gw * rw / sum(race))
        for m, mw in split(muscle, "minmuscle", "averagemuscle", "maxmuscle"):
            for k, kw in split(weight, "minweight", "averageweight", "maxweight"):
                w = gw * mw * kw
                add(f"macrodetails/universal-{g}-{age}-{m}-{k}", w)
                if height > .5: add(f"macrodetails/height/{g}-{age}-{m}-{k}-maxheight", w * (height - .5) * 2)
                if height < .5: add(f"macrodetails/height/{g}-{age}-{m}-{k}-minheight", w * (.5 - height) * 2)
                if ideal > .5: add(f"macrodetails/proportions/{g}-{age}-{m}-{k}-idealproportions", w * (ideal - .5) * 2)
                if ideal < .5: add(f"macrodetails/proportions/{g}-{age}-{m}-{k}-uncommonproportions", w * (.5 - ideal) * 2)
    return mix


@lru_cache(None)
def weights(rig="default"):
    d = json.load(open(f"{DATA}/rigs/standard/weights.{rig}.json"))["weights"]
    names = sorted(d)
    w = np.zeros((19158, len(names)))
    for j, n in enumerate(names):
        for i, v in d[n]: w[i, j] = v
    return names, w


class Human:
    def __init__(self, details=(), **mac):
        b = base()
        v = b["verts"].copy()
        for name, w in macro(**mac).items():
            i, d = target(name); v[i] += d * w
        for name, w in dict(details).items():
            sides = [name.replace("*", s) for s in "lr"] if "*" in name else [name]
            for n in sides:
                i, d = target(n); v[i] += d * w
        self.v = to_blender(v)
        self.faces, self.names, self.uvs, self.fuv = b["faces"], b["names"], b["uvs"], b["fuv"]
        self.ground()

    def ground(self):
        body = np.unique([i for f, n in zip(self.faces, self.names) if n == "body" for i in f])
        self.v[:, 2] -= self.v[body, 2].min()
        self.body_ids = body

    def joint(self, name):
        """Centre of one of the source mesh's joint cubes."""
        ids = np.unique([i for f, n in zip(self.faces, self.names) if n == f"joint-{name}" for i in f])
        return self.v[ids].mean(0)

    @property
    def height(self): return self.v[self.body_ids, 2].max()
