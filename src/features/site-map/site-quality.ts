/**
 * How much the 3D map asks of the device. Phones, tablets and low-memory
 * machines get a lighter scene: fewer pixels, smaller shadow maps and
 * simpler trees, with no tree shadows outside the park wall. The layout,
 * buildings and plots are identical, so the park looks the same everywhere.
 */
export interface SceneQuality {
  lite: boolean
  /** Upper bound for the canvas pixel ratio. */
  maxPixelRatio: number
  shadowMapSize: number
  /** Overlapping canopy clumps per tree: [min, max]. */
  canopyClumps: [number, number]
  /** Trees outside the wall cast shadows. */
  outerTreeShadows: boolean
  /** Sky backdrop cube face size. */
  skyFace: number
}

function isLiteDevice(): boolean {
  if (typeof window === "undefined") return false
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false
  // Phone-sized screens; laptops (768 px tall and up) keep full quality.
  const small = Math.min(screen.width, screen.height) < 600
  const nav = navigator as Navigator & { deviceMemory?: number }
  const lowMemory = nav.deviceMemory !== undefined && nav.deviceMemory <= 4
  const fewCores = (navigator.hardwareConcurrency ?? 8) <= 2
  return coarse || small || lowMemory || fewCores
}

export const sceneQuality: SceneQuality = isLiteDevice()
  ? {
      lite: true,
      maxPixelRatio: 1.5,
      shadowMapSize: 1024,
      canopyClumps: [3, 4],
      outerTreeShadows: false,
      skyFace: 128,
    }
  : {
      lite: false,
      maxPixelRatio: 2,
      shadowMapSize: 2048,
      canopyClumps: [5, 7],
      outerTreeShadows: true,
      skyFace: 256,
    }
