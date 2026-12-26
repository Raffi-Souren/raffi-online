"""One texture sheet per fighter: unwrap, pack, paint, bake."""
import os, time
import bpy
import numpy as np
from numba import njit, prange
from scipy import sparse
from scipy.ndimage import distance_transform_edt
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from geo import Geo, unit
from kit import simplify


def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
def linear(x): x = np.asarray(x, float); return np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
def hexed(c): return linear(np.array([(c >> 16) & 255, (c >> 8) & 255, c & 255]) / 255)


def ss_(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Texels:
    """What a painter sees: where each texel sits, and the sheets to fill in."""
    def __init__(s, p, n, a, ao, size, low):
        s.p, s.n, s.a, s.ao, s.size, s.low = p, n, a, ao, size, low; k = len(p); s.count = k
        s.rgb = np.full((k, 3), .5); s.rough = np.full(k, .6); s.metal = np.zeros(k); s.h = np.zeros(k); s.glow = np.zeros((k, 3)); s.up = np.ones(k)

    def fill(s, color, rough=None, metal=None, where=None):
        c = hexed(color) if isinstance(color, (int, np.integer)) else np.asarray(color, float); w = np.ones(s.count) if where is None else np.clip(np.asarray(where, float), 0, 1)
        s.rgb += (c - s.rgb) * w[:, None]
        if rough is not None: s.rough += (rough - s.rough) * w
        if metal is not None: s.metal += (metal - s.metal) * w
        return s

    def shade(s, k, where=None):
        k = np.broadcast_to(np.asarray(k, float), (s.count,)); w = 1 if where is None else np.clip(where, 0, 1); s.rgb *= (1 + (k - 1) * w)[:, None]; return s

    def light(s, color, power=1., where=None):
        w = np.ones(s.count) if where is None else np.broadcast_to(np.clip(where, 0, 1), (s.count,)); s.glow = np.maximum(s.glow, hexed(color) * power * w[:, None]); return s


def islands(f, uv):
    """Polygons that share an edge with the same texture coordinates."""
    seen, a, b = {}, [], []
    for k, q in enumerate(f):
        for i in range(len(q)):
            j = (i + 1) % len(q); x, y = (q[i], round(uv[k][i][0], 5), round(uv[k][i][1], 5)), (q[j], round(uv[k][j][0], 5), round(uv[k][j][1], 5)); e = (x, y) if x <= y else (y, x)
            if e in seen: a.append(seen[e]); b.append(k)
            else: seen[e] = k
    return connected_components(sparse.coo_matrix((np.ones(len(a)), (a, b)), (len(f), len(f))), directed=False)[1]


def area2(uv): q = np.asarray(uv); x, y = q[:, 0], q[:, 1]; return .5 * (x @ np.roll(y, -1) - y @ np.roll(x, -1))
def area3(p): return .5 * np.linalg.norm(sum(np.cross(p[i] - p[0], p[i + 1] - p[0]) for i in range(1, len(p) - 1)))


def to_mesh(v, f, uv=None, name="tmp"):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(x) for x in v], [], f); m.update()
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    if uv is not None: m.uv_layers.new(name="atlas").data.foreach_set("uv", np.array([c for q in uv for c in q], np.float32).ravel())
    return o


def focus(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o


def smart(g, angle=66):
    o = to_mesh(g.v, g.f, [[(0, 0)] * len(q) for q in g.f]); focus(o); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=np.radians(angle), island_margin=0, area_weight=.2, scale_to_bounds=False); bpy.ops.object.mode_set(mode="OBJECT")
    c = np.empty(sum(map(len, g.f)) * 2, np.float32); o.data.uv_layers[0].data.foreach_get("uv", c); m = o.data; bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(m)
    return regroup(c.reshape(-1, 2).astype(float), g.f)


def relax(g, uv, turns=30):
    """Keep the source's seams but spread the island evenly (minimum stretch)."""
    o = to_mesh(g.v, g.f, uv); m = o.data; edge = {tuple(sorted(e.vertices)): e.index for e in m.edges}; seen = {}
    for k, q in enumerate(g.f):
        for i in range(len(q)):
            a, b = (q[i], i), (q[(i + 1) % len(q)], (i + 1) % len(q)); a, b = (a, b) if a[0] < b[0] else (b, a); c = (tuple(np.round(uv[k][a[1]], 5)), tuple(np.round(uv[k][b[1]], 5))); e = (a[0], b[0])
            if e in seen and seen[e] != c: m.edges[edge[e]].use_seam = True
            seen.setdefault(e, c)
    focus(o); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", iterations=turns, no_flip=True, margin=.01); bpy.ops.object.mode_set(mode="OBJECT")
    c = np.empty(sum(map(len, g.f)) * 2, np.float32); m.uv_layers[0].data.foreach_get("uv", c); bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(m); return regroup(c.reshape(-1, 2).astype(float), g.f)


def charts(g, label, turns=40):
    """Cut wherever the label changes and spread each piece with the least stretch."""
    lab = np.asarray(label); o = to_mesh(g.v, g.f, [[(0, 0)] * len(q) for q in g.f]); m = o.data; edge = {tuple(sorted(e.vertices)): e.index for e in m.edges}; owner = {}
    for k, q in enumerate(g.f):
        for i in range(len(q)): owner.setdefault(tuple(sorted((q[i], q[(i + 1) % len(q)]))), []).append(k)
    for e, ks in owner.items():
        if len(ks) > 1 and len({int(lab[k]) for k in ks}) > 1: m.edges[edge[e]].use_seam = True
    focus(o); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", iterations=turns, no_flip=True, margin=.01); bpy.ops.object.mode_set(mode="OBJECT")
    c = np.empty(sum(map(len, g.f)) * 2, np.float32); m.uv_layers[0].data.foreach_get("uv", c); bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(m); return regroup(c.reshape(-1, 2).astype(float), g.f)


def limbs(g, joint):
    """Front and back of the trunk and of every limb: the seams a tailor would sew."""
    import rig
    I = rig.INDEX; W = g.w; total = lambda *n: W[:, [I[b] for b in n]].sum(1); part = np.stack([total("pelvis", "waist", "chest", "neck", "head", "shoulder.L", "shoulder.R")] + [total(*(f"{b}.{X}" for b in bs)) for X in "LR" for bs in (("arm", "elbow", "fore", "hand"), ("thigh", "knee", "shin", "foot", "toe"))], 1)
    out = np.empty(len(g.f), int); c = np.array([g.v[list(q)].mean(0) for q in g.f]); P = np.array([part[list(q)].mean(0) for q in g.f]); which = P.argmax(1); inn = np.array([g.a["inner"][list(q)].mean() for q in g.f]) > .5 if "inner" in g.a else np.zeros(len(g.f), bool)
    ends = [(joint["pelvis"], joint["neck"], np.array([0, -1., 0]))]
    for X, s in (("L", 1), ("R", -1)): ends += [(joint[f"shoulder.{X}"], joint[f"wrist.{X}"], np.array([0, -1., .25])), (joint[f"hip.{X}"], joint[f"ankle.{X}"], np.array([0, -1., 0]))]
    mid = {1: joint["elbow.L"], 2: joint["knee.L"], 3: joint["elbow.R"], 4: joint["knee.R"]}
    for k in range(5):
        m = which == k; a, b, fr = ends[k]
        if k in mid:
            d1 = seg(c[m], a, mid[k]); d2 = seg(c[m], mid[k], b); off = np.where((np.linalg.norm(d1, axis=1) < np.linalg.norm(d2, axis=1))[:, None], d1, d2)
        else: off = seg(c[m], a, b); off[:, 1] = c[m][:, 1] - np.interp(c[m][:, 2], [joint["pelvis"][2] - .3, joint["pelvis"][2], joint["neck"][2]], [joint["pelvis"][1], joint["pelvis"][1], joint["neck"][1] - .02])
        out[m] = k * 2 + (off @ fr > 0)
    return out + 10 * inn


def seg(p, a, b): t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), -.2, 1.2); return p - a - t[:, None] * (b - a)


def swatch(g, size):
    """Lay a piece on a small patch of its material. Neighbours stay joined, so no corner is split."""
    k = 1 / np.asarray(size, float); p = g.v; u = .5 + .47 * np.sin((p[:, 0] + .7 * p[:, 2]) * k[0] * 2.2); v = .5 + .47 * np.sin((p[:, 1] * 1.1 - .6 * p[:, 2] + .4 * p[:, 0]) * k[1] * 2.2 + 1); uv = np.stack([u, v], 1); return [uv[list(q)] for q in g.f]


def regroup(flat, f):
    out, k = [], 0
    for q in f: out.append(flat[k:k + len(q)]); k += len(q)
    return out


def metric(g, uv):
    """Scale every island so a metre of cloth is a metre of texture; keep it un-mirrored."""
    isl = islands(g.f, uv); A3, A2 = np.zeros(isl.max() + 1), np.zeros(isl.max() + 1)
    for k, q in enumerate(g.f): A3[isl[k]] += area3(g.v[list(q)]); A2[isl[k]] += area2(uv[k])
    k = np.sqrt(A3 / np.maximum(np.abs(A2), 1e-12))
    if "inner" in g.a:
        inn = np.zeros(len(A3)); np.add.at(inn, isl, [area3(g.v[list(q)]) * g.a["inner"][list(q)].mean() for q in g.f]); k = k * np.where(inn / np.maximum(A3, 1e-12) > .5, .4, 1)
    return [np.asarray(c) * k[isl[i]] * np.array([1 if A2[isl[i]] >= 0 else -1, 1]) for i, c in enumerate(uv)]


def kept(g):
    """Smooth normals carried over from before the mesh was reduced."""
    n = unit(np.stack([g.a[f"_n{k}"] for k in "xyz"], 1)); return n[[i for q in g.f for i in q]]


def corner_normals(g, sharp):
    o = to_mesh(g.v, g.f); m = o.data; m.polygons.foreach_set("use_smooth", np.ones(len(m.polygons), bool)); m.set_sharp_from_angle(angle=np.radians(sharp))
    n = np.empty(len(m.loops) * 3, np.float32); m.corner_normals.foreach_get("vector", n); bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(m); return n.reshape(-1, 3).astype(float)


def pack(v, f, uv, margin):
    o = to_mesh(v, f, uv); focus(o); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, rotate_method="CARDINAL", scale=True, margin_method="FRACTION", margin=margin, shape_method="CONCAVE"); bpy.ops.object.mode_set(mode="OBJECT")
    c = np.empty(sum(map(len, f)) * 2, np.float32); o.data.uv_layers[0].data.foreach_get("uv", c); m = o.data; bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(m); return regroup(c.reshape(-1, 2).astype(float), f)


@njit(cache=True)
def raster(uv, N):
    """Triangle and barycentric weights for every texel centre (row 0 at the top)."""
    tri = np.full((N, N), -1, np.int32); bary = np.zeros((N, N, 3), np.float32)
    for k in range(len(uv)):
        x = uv[k, :, 0] * N; y = (1 - uv[k, :, 1]) * N; A = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
        if abs(A) < 1e-9: continue
        for j in range(max(0, int(np.floor(y.min() - .5))), min(N, int(np.ceil(y.max() + .5)))):
            for i in range(max(0, int(np.floor(x.min() - .5))), min(N, int(np.ceil(x.max() + .5)))):
                px, py = i + .5, j + .5; b = ((px - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (py - y[0])) / A; c = ((x[1] - x[0]) * (py - y[0]) - (px - x[0]) * (y[1] - y[0])) / A; a = 1 - b - c; e = -.02
                if a >= e and b >= e and c >= e and (tri[j, i] < 0 or min(a, b, c) > bary[j, i].min()): tri[j, i] = k; bary[j, i, 0], bary[j, i, 1], bary[j, i, 2] = a, b, c
    return tri, bary


def ambient(v, f, uv, N, samples=24, extra=()):
    """Cycles ambient occlusion straight into the sheet."""
    o = to_mesh(v, f, uv, "ao"); img = bpy.data.images.new("ao", N, N, float_buffer=True); m = bpy.data.materials.new("ao"); m.use_nodes = True; t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = img; m.node_tree.nodes.active = t; o.data.materials.append(m)
    o.data.polygons.foreach_set("use_smooth", np.ones(len(f), bool)); hold = [to_mesh(*x, name="occluder") for x in extra]; focus(o); s = bpy.context.scene; w = s.world or bpy.data.worlds.new("w"); s.world = w; w.light_settings.distance = .22
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = False; s.render.bake.margin = 0; s.render.bake.use_clear = True; others = [x for x in s.objects if x is not o and x not in hold and not x.hide_render]
    for x in others: x.hide_render = True
    bpy.ops.object.bake(type="AO")
    for x in others: x.hide_render = False
    a = np.empty(N * N * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(N, N, 4)[::-1, :, 0]
    for x in [o, *hold]: d = x.data; bpy.data.objects.remove(x, do_unlink=True); bpy.data.meshes.remove(d)
    bpy.data.images.remove(img); bpy.data.materials.remove(m); return a


def corner_shade(v, f, rest, samples=24):
    """Ambient occlusion per corner, for pieces that share one patch."""
    o = to_mesh(v, f, None, "vao"); m = o.data; a = m.color_attributes.new("ao", "FLOAT_COLOR", "CORNER"); m.color_attributes.active_color = a; mat = bpy.data.materials.new("vao"); m.materials.append(mat); m.polygons.foreach_set("use_smooth", np.ones(len(f), bool)); hold = to_mesh(*rest, name="occluder"); focus(o); s = bpy.context.scene
    w = s.world or bpy.data.worlds.new("w"); s.world = w; w.light_settings.distance = .16; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; others = [x for x in s.objects if x not in (o, hold) and not x.hide_render]
    for x in others: x.hide_render = True
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    for x in others: x.hide_render = False
    c = np.empty(len(m.loops) * 4, np.float32); a.data.foreach_get("color", c)
    for x in (o, hold): d = x.data; bpy.data.objects.remove(x, do_unlink=True); bpy.data.meshes.remove(d)
    bpy.data.materials.remove(mat); return c.reshape(-1, 4)[:, 0]


def build(fighter, out, N=1024, ss=1, ao=24, margin=.0028, seen=lambda *a: None):
    t0 = time.time(); M = N * ss; W = fighter.width; P = []; tv, tf, tuv, own = [], [], [], []; shares = {}
    for k, part in enumerate(fighter.parts):
        g = simplify(part.geo, part.tris) if part.tris else part.geo.copy()
        if g.w is None: raise ValueError(f"{part.name} is not bound to anything")
        if g.w.shape[1] < W: g.w = np.concatenate([g.w, np.zeros((len(g.v), W - g.w.shape[1]))], 1)
        if part.share:
            uv = swatch(g, part.share[1:]) if part.uv == "swatch" or g.uv is None else [np.asarray(c, float) for c in g.uv]; shares.setdefault(part.share[0], dict(part=part, size=part.share[1:], users=[]))["users"].append(k)
        elif part.uv == "own" and g.uv is not None: uv = [np.asarray(c, float) * part.density for c in g.uv]
        else: uv = [np.asarray(c) * part.density for c in metric(g, relax(g, g.uv) if part.uv == "skin" and g.uv is not None else charts(g, part.uv(g)) if callable(part.uv) else charts(g, limbs(g, fighter.joint)) if part.uv == "limbs" else smart(g))]
        P.append(dict(part=part, g=g, uv=uv, n=kept(g) if "_nx" in g.a else corner_normals(g, part.sharp)))
        if not part.share:
            b = sum(map(len, tv)); tv.append(g.v + k * 5); tf += [tuple(i + b for i in q) for q in g.f]; tuv += uv; own += [k] * len(g.f)
    proxies = {}
    for key, s in shares.items():
        w, l = s["size"]; b = sum(map(len, tv)); proxies[key] = len(tf); tv.append(np.array([(0, 0, 0), (w, 0, 0), (w, l, 0), (0, l, 0)]) - 9); tf.append((b, b + 1, b + 2, b + 3)); tuv.append(np.array([(0, 0), (w, 0), (w, l), (0, l)], float))
    packed = pack(np.concatenate(tv), tf, tuv, margin); k = 0
    for d in P:
        if d["part"].share:
            q = packed[proxies[d["part"].share[0]]]; d["uv"] = [q[0] + c[:, :1] * (q[1] - q[0]) + c[:, 1:2] * (q[3] - q[0]) for c in d["uv"]]
        else: n = len(d["g"].f); d["uv"] = packed[k:k + n]; k += n
    # Corners of every triangle, with a slot for each shared strip.
    V, UV, NN, F, WW, A, part_of = [], [], [], [], [], [], []; base = 0
    for i, d in enumerate(P):
        g = d["g"]; c0 = 0; tri = []
        for q in g.f:
            for j in range(1, len(q) - 1): tri.append((c0, c0 + j, c0 + j + 1))
            c0 += len(q)
        flat = np.array([x for q in g.f for x in q], int); d["corner"] = flat; d["tri"] = np.array(tri, int) + base; V.append(g.v[flat]); UV.append(np.concatenate(d["uv"])); NN.append(d["n"]); WW.append(g.w[flat]); F.append(d["tri"]); part_of.append(np.full(len(tri), i)); base += c0
    V, UV, NN, WW, F, part_of = map(np.concatenate, (V, UV, NN, WW, F, part_of)); texel = np.sqrt(area_ratio(V, UV, F)) / M
    print(f"  {fighter.name}: {len(F)} triangles, {len(P)} parts, {1000 * texel:.2f} mm per texel, unwrapped in {time.time() - t0:.1f}s")
    shared = np.array([bool(d["part"].share) for d in P]); solid = ~shared[part_of]; idx = np.flatnonzero(solid)
    tri, bary = raster(UV[F[idx]], M); hit = tri >= 0; tri[hit] = idx[tri[hit]]
    ink = np.ones((M, M)); t1 = time.time()
    if ao:
        faces = [tuple(x) for x in F[solid]]; used = np.unique(F[solid]); m = -np.ones(len(V), int); m[used] = np.arange(len(used)); L = min(M, 1024); hidden = [(V, [tuple(x) for x in F[~solid]])] if shared.any() else []
        a = ambient(V[used], [tuple(m[list(x)]) for x in faces], [UV[list(x)] for x in faces], L, ao, hidden); a = np.repeat(np.repeat(a, M // L, 0), M // L, 1); ink = a; print(f"  shade baked in {time.time() - t1:.1f}s")
    shade = np.ones(len(V))
    if ao and shared.any():
        ff = F[~solid]; flat = ff.ravel(); shade[flat] = .25 + .75 * np.clip(corner_shade(V[flat], [tuple(range(i, i + 3)) for i in range(0, len(flat), 3)], (V, [tuple(x) for x in F[solid]]), 16), 0, 1)
    sheet = dict(rgb=np.zeros((M, M, 3)), rough=np.full((M, M), .7), metal=np.zeros((M, M)), h=np.zeros((M, M)), glow=np.zeros((M, M, 3)), ao=np.ones((M, M)), n=np.zeros((M, M, 3))); mark = np.full((M, M), -1, np.int32)
    E1, E2 = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]; D1, D2 = UV[F[:, 1]] - UV[F[:, 0]], UV[F[:, 2]] - UV[F[:, 0]]; Gu, Gv = gradients(E1, E2, D1, D2)
    t1 = time.time(); basis_t, basis_b, basis_n = np.zeros((M, M, 3)), np.zeros((M, M, 3)), np.zeros((M, M, 3)); basis_n[..., 2] = 1
    for i, d in enumerate(P):
        if d["part"].share: continue
        y, x = np.nonzero(hit & (part_of[np.maximum(tri, 0)] == i))
        if not len(y): continue
        T = tri[y, x]; b = bary[y, x].astype(float); b = np.clip(b, 0, 1); b /= b.sum(1, keepdims=True); c = F[T]; g = d["g"]; p = np.einsum("ij,ijk->ik", b, V[c]); n = unit(np.einsum("ij,ijk->ik", b, NN[c])); loc = c - d["tri"].min(); lv = d["corner"][loc]
        at = {k: (z[lv] * b).sum(1) for k, z in g.a.items()}; hn, hp = n, p; H = d["part"].high
        if H is not None:
            tree = d.setdefault("tree", cKDTree(H.v)); q, j = tree.query(p, k=6, workers=-1); m = H.normals()[j]; face = np.clip((m * n[:, None]).sum(2), 0, 1) ** 2 + 1e-4; w = face / np.maximum(q, 1e-4) ** 2; w /= w.sum(1, keepdims=True); hn = unit((m * w[..., None]).sum(1)); hp = (H.v[j] * w[..., None]).sum(1); hp = p + hn * ((hp - p) * hn).sum(1, keepdims=True); at.update({k: (z[j] * w).sum(1) for k, z in H.a.items() if k == "clay" or k not in at})
        t = Texels(hp, hn, at, ink[y, x], texel, n); d["part"].paint(t); mark[y, x] = i
        for k, z in (("rgb", t.rgb), ("rough", t.rough), ("metal", t.metal), ("h", t.h), ("glow", t.glow), ("ao", ink[y, x] * t.up if d["part"].ao else t.up), ("n", hn)): sheet[k][y, x] = z
        gu, gv = Gu[T], Gv[T]; basis_n[y, x] = n; Tn = gu - n * (gu * n).sum(1, keepdims=True); Bn = gv - n * (gv * n).sum(1, keepdims=True); basis_t[y, x], basis_b[y, x] = Tn, Bn
    for key, s in shares.items():
        q = packed[proxies[key]]; tr = np.array([[q[0], q[1], q[2]], [q[0], q[2], q[3]]]); st = np.array([[(0, 0), (1, 0), (1, 1)], [(0, 0), (1, 1), (0, 1)]], float); a, b = raster(tr, M); y, x = np.nonzero(a >= 0); c = np.einsum("ij,ijk->ik", b[y, x].astype(float), st[a[y, x]]); k = len(y); w, l = s["size"]
        t = Texels(np.stack([c[:, 0] * w, c[:, 1] * l, 0 * c[:, 0]], 1), np.tile((0, 0, 1.), (k, 1)), dict(around=c[:, 0], t=c[:, 1]), np.ones(k), texel, np.tile((0, 0, 1.), (k, 1))); s["part"].paint(t); mark[y, x] = 1000 + list(shares).index(key)
        for kk, z in (("rgb", t.rgb), ("rough", t.rough), ("metal", t.metal), ("h", t.h), ("glow", t.glow), ("ao", t.up)): sheet[kk][y, x] = z
        sheet["n"][y, x] = (0, 0, 1); basis_n[y, x] = (0, 0, 1); u, v = q[1] - q[0], q[3] - q[0]; g1, g2 = gradients(np.array([[w, 0, 0.]]), np.array([[0, l, 0.]]), u[None], v[None]); basis_t[y, x], basis_b[y, x] = g1[0], g2[0]
    print(f"  painted in {time.time() - t1:.1f}s")
    # Relief: tilt the surface by the height painted on it.
    H = sheet["h"]; dx, dy = np.zeros((M, M)), np.zeros((M, M))
    for ax, dst in ((1, dx), (0, dy)):
        f1, b1 = np.roll(H, -1, ax), np.roll(H, 1, ax); fo, bo = np.roll(mark, -1, ax) == mark, np.roll(mark, 1, ax) == mark; k = fo.astype(float) + bo; dst[:] = np.where(k > 0, (np.where(fo, f1 - H, 0) + np.where(bo, H - b1, 0)) / np.maximum(k, 1), 0)
    grad = basis_t * (dx * M)[..., None] - basis_b * (dy * M)[..., None]; hn = sheet["n"]; nn = unit(hn - (grad - hn * (grad * hn).sum(-1, keepdims=True))); scale = np.maximum(np.maximum((basis_t ** 2).sum(-1), (basis_b ** 2).sum(-1)), 1e-12) ** -.5; T, B = basis_t * scale[..., None], basis_b * scale[..., None]
    tt, tb, bb = (T * T).sum(-1), (T * B).sum(-1), (B * B).sum(-1); rt, rb, z = (nn * T).sum(-1), (nn * B).sum(-1), (nn * basis_n).sum(-1); det = np.maximum(tt * bb - tb * tb, 1e-9); sound = ss_(det / np.maximum(tt * bb, 1e-9), .25, .6) * ss_(np.minimum(tt, bb) / np.maximum(np.maximum(tt, bb), 1e-9), .08, .25); X, Y = (np.clip(k * sound, -1.6, 1.6) for k in ((rt * bb - rb * tb) / det, (rb * tt - rt * tb) / det))
    nm = unit(np.stack([X, Y, np.maximum(z, .05)], -1)); nm[mark < 0] = (0, 0, 1)
    rgb = sheet["rgb"] * (.72 + .28 * sheet["ao"])[..., None]; full = [rgb, np.stack([sheet["ao"], sheet["rough"], sheet["metal"]], -1), nm, sheet["glow"]]; far = distance_transform_edt(mark < 0, return_distances=False, return_indices=True); full = [x[far[0], far[1]] for x in full]
    if ss > 1: full = [x.reshape(N, ss, N, ss, 3).mean((1, 3)) for x in full]
    full[2] = unit(full[2]); used = (mark >= 0).mean(); os.makedirs(out, exist_ok=True); from PIL import Image
    for name, x in (("color", srgb(full[0])), ("orm", np.clip(full[1], 0, 1)), ("normal", full[2] * .5 + .5), ("glow", srgb(full[3]))): Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)).save(f"{out}/{name}.png")
    kind = np.concatenate([np.tile(np.asarray(d["part"].kind, float), (len(d["corner"]), 1)) for d in P]); np.savez_compressed(f"{out}/mesh.npz", v=V, uv=UV, n=NN, w=WW, f=F, part=part_of, kind=kind, names=np.array([d["part"].name for d in P]), shade=shade, side=np.array([0 if not d["part"].double else 1 if d["part"].kind[2] > .5 or d["part"].double == "both" else 2 for d in P])[part_of])
    import json, rig
    json.dump(dict(id=fighter.id, name=fighter.name, bones=rig.BONES, joints={k: list(map(float, x)) for k, x in fighter.joint.items()}, chains=[{k: (list(map(float, x)) if isinstance(x, np.ndarray) else x) for k, x in b.items()} for b in fighter.bones], sole=getattr(fighter, "sole", 0), pose=getattr(fighter, "pose", {}), lining=getattr(fighter, "lining", [0x222222, 0]), tall=getattr(fighter, "tall", 2.0)), open(f"{out}/rig.json", "w"))
    for i, d in enumerate(P):
        if len(d["tri"]) > 900: print(f"    {d['part'].name}: {len(d['tri'])}")
    print(f"  {fighter.name} done in {time.time() - t0:.1f}s, sheet {100 * used:.0f}% used"); return dict(tris=len(F), used=used, texel=texel)


def area_ratio(V, UV, F):
    a3 = .5 * np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1).sum(); a, b = UV[F[:, 1]] - UV[F[:, 0]], UV[F[:, 2]] - UV[F[:, 0]]; return a3 / (.5 * np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum())


def gradients(E1, E2, D1, D2):
    """How fast each texture axis runs, as vectors along the surface."""
    n = np.cross(E1, E2); a = np.maximum((n * n).sum(1, keepdims=True), 1e-20); g1, g2 = np.cross(E2, n) / a, np.cross(n, E1) / a
    return g1 * D1[:, :1] + g2 * D2[:, :1], g1 * D1[:, 1:] + g2 * D2[:, 1:]
