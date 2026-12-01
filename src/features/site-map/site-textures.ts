import { seededRandom } from "./site-sections"

/**
 * Procedural noise tiles (grass, asphalt, gravel), generated once per
 * session. The flat plan uses them as data URLs; the 3D scene wraps the same
 * canvases in repeating textures.
 */

type Rgba = [number, number, number, number]

function tile(
  n: number,
  fn: (x: number, y: number) => Rgba
): HTMLCanvasElement {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = n
  const ctx = canvas.getContext("2d")
  if (ctx) {
    const img = ctx.createImageData(n, n)
    for (let i = 0; i < n * n; i++) img.data.set(fn(i % n, (i / n) | 0), i * 4)
    ctx.putImageData(img, 0, 0)
  }
  return canvas
}

export interface NoiseTiles {
  grass: HTMLCanvasElement
  asphalt: HTMLCanvasElement
  gravel: HTMLCanvasElement
}

let tiles: NoiseTiles | null = null
let urls: Record<keyof NoiseTiles, string> | null = null

/** Translucent overlays: they modulate a base colour underneath. */
export function getNoiseTiles(): NoiseTiles {
  if (tiles) return tiles
  const rnd = seededRandom(7)
  tiles = {
    grass: tile(128, (x, y) => {
      const s = Math.sin(x * 0.21 + y * 0.05) * Math.cos(y * 0.17 - x * 0.04)
      return rnd() < 0.55
        ? [18, 40, 8, (rnd() * 90 + (s > 0.3 ? 40 : 0)) | 0]
        : [225, 240, 170, (rnd() * 60) | 0]
    }),
    asphalt: tile(64, () =>
      rnd() < 0.5
        ? [0, 0, 0, (rnd() * 45) | 0]
        : [255, 255, 255, (rnd() * 30) | 0]
    ),
    gravel: tile(64, () =>
      rnd() < 0.5
        ? [90, 80, 60, (rnd() * 70) | 0]
        : [255, 252, 240, (rnd() * 60) | 0]
    ),
  }
  return tiles
}

export function getNoiseUrls(): Record<keyof NoiseTiles, string> {
  if (urls) return urls
  const t = getNoiseTiles()
  urls = {
    grass: t.grass.toDataURL(),
    asphalt: t.asphalt.toDataURL(),
    gravel: t.gravel.toDataURL(),
  }
  return urls
}

/**
 * Opaque tiles for 3D materials: the noise composited over a base colour,
 * so lighting and shadows act on a real surface colour.
 */
export function solidTile(
  kind: keyof NoiseTiles,
  base: string
): HTMLCanvasElement {
  const src = getNoiseTiles()[kind]
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = src.width
  const ctx = canvas.getContext("2d")
  if (ctx) {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, src.width, src.height)
    ctx.drawImage(src, 0, 0)
  }
  return canvas
}
