/** One fighter as the game downloads it: a gzip stream holding a JSON header,
 * packed vertex arrays and WebP sheets. scripts/stoop-forge/pack.py writes it.
 * Model space: +X forward, +Y up, +Z to the character's right, in metres. */
export type Triple = [number, number, number]

/** Names in public/arcade/stoop, in the cabinet's order. */
export const STOOP_FILES = ["sonny","tempo","nico","pia","dez","kit","roar","stripes","jet","knox","vega","circuit"]

export interface StoopChain {
  name: string
  parent: string
  chain: string
  a: Triple
  b: Triple
  stiff: number
  drag: number
  radius: number
  heavy: number
  spin?: number
}

export interface StoopHeader {
  id: number
  name: string
  vertices: number
  triangles: number
  low: Triple
  span: number
  hull: number
  /** Triangles seen from one side only, then hair, then cloth with a lining. */
  runs: Triple
  /** The lining's colour, and how many checks it has per metre (0 for plain). */
  lining: [number, number]
  bones: string[]
  joints: Record<string, Triple>
  chains: StoopChain[]
  /** How wide the clothes make each leg, for coats that hang over them. */
  pose: { thigh?: number; shin?: number }
  images: number[]
}

export interface StoopFile {
  header: StoopHeader
  position: Float32Array
  normal: Int16Array
  uv: Uint16Array
  joints: Uint8Array
  weights: Uint8Array
  /** Skin, cloth, hair, glass: how much of each the surface behaves like. */
  kind: Uint8Array
  /** Shade for small pieces that share one patch of the sheet. */
  shade: Uint8Array
  /** Vertices that can be the lowest point of a fallen fighter. */
  hull: Uint32Array
  index: Uint16Array | Uint32Array
  images: Uint8Array[]
}

/** Undo the packing: bytes back to numbers, each stored as the change from the one before. */
export function readStoopFile(raw: ArrayBuffer): StoopFile {
  const view = new DataView(raw)
  const length = view.getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, length))) as StoopHeader
  const bytes = new Uint8Array(raw)
  let at = 4 + length

  function column(count: number, width: number, put: (i: number, value: number) => void) {
    let last = 0
    for (let i = 0; i < count; i++) {
      let z = 0
      for (let b = 0; b < width; b++) z |= bytes[at + b * count + i] << (8 * b)
      last += (z >>> 1) ^ -(z & 1)
      put(i, last)
    }
    at += count * width
  }

  const n = header.vertices
  const position = new Float32Array(n * 3)
  for (let k = 0; k < 3; k++) column(n, 2, (i, v) => { position[i * 3 + k] = header.low[k] + v / 16383 * header.span })
  const fold = new Float32Array(n * 2)
  for (let k = 0; k < 2; k++) column(n, 2, (i, v) => { fold[i * 2 + k] = v / 1023 * 2 - 1 })
  const normal = new Int16Array(n * 3)
  for (let i = 0; i < n; i++) {
    let x = fold[i * 2], y = fold[i * 2 + 1]
    const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(-z, 0)
    x += x >= 0 ? -t : t
    y += y >= 0 ? -t : t
    const s = 32767 / Math.hypot(x, y, z)
    normal[i * 3] = x * s
    normal[i * 3 + 1] = y * s
    normal[i * 3 + 2] = z * s
  }
  const uv = new Uint16Array(n * 2)
  for (let k = 0; k < 2; k++) column(n, 2, (i, v) => { uv[i * 2 + k] = Math.round(v / 8191 * 65535) })
  function quads() {
    const out = new Uint8Array(n * 4)
    for (let k = 0; k < 4; k++) column(n, 1, (i, v) => { out[i * 4 + k] = v })
    return out
  }
  const joints = quads(), weights = quads(), kind = quads()
  const shade = new Uint8Array(n)
  column(n, 1, (i, v) => { shade[i] = v })
  const hull = new Uint32Array(header.hull)
  column(header.hull, 4, (i, v) => { hull[i] = v })
  const corners = header.triangles * 3
  const index = n > 65535 ? new Uint32Array(corners) : new Uint16Array(corners)
  column(corners, 4, (i, v) => { index[i] = v })
  const images = header.images.map(size => {
    const image = bytes.subarray(at, at + size)
    at += size
    return image
  })
  if (at !== raw.byteLength) throw new Error("Fighter file is incomplete")
  return { header, position, normal, uv, joints, weights, kind, shade, hull, index, images }
}

/** Browsers without this keep the illustrated fight. */
export const canUnzip = () => "DecompressionStream" in globalThis

export async function unzip(body: ReadableStream<Uint8Array>): Promise<ArrayBuffer> {
  const { DecompressionStream: Unzip } = globalThis as unknown as {
    DecompressionStream: new (format: "gzip") => ReadableWritablePair<Uint8Array, Uint8Array>
  }
  return new Response(body.pipeThrough(new Unzip("gzip"))).arrayBuffer()
}
