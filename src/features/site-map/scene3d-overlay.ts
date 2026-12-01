import * as THREE from "three"
import type { Pt, Rect } from "./site-types"

const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const CORNERS: [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
]

/**
 * Where the screen corners meet the ground (plan coordinates), for the
 * overview inset. Corners above the horizon are pushed out to a far point,
 * and everything is clamped just past the park so the outline stays tidy.
 */
export function groundFootprint(
  camera: THREE.Camera,
  ray: THREE.Raycaster,
  bounds: Rect | null,
  size: number
): Pt[] {
  const far = size * 1.5
  const clampPt = (p: Pt): Pt =>
    bounds
      ? {
          x: THREE.MathUtils.clamp(
            p.x,
            bounds.x - bounds.w * 0.05,
            bounds.x + bounds.w * 1.05
          ),
          y: THREE.MathUtils.clamp(
            p.y,
            bounds.y - bounds.h * 0.05,
            bounds.y + bounds.h * 1.05
          ),
        }
      : p
  return CORNERS.map(([x, y]) => {
    ray.setFromCamera(new THREE.Vector2(x, y), camera)
    const hit = new THREE.Vector3()
    const dir = ray.ray.direction
    if (
      dir.y < -0.02 &&
      ray.ray.intersectPlane(GROUND, hit) &&
      hit.distanceTo(camera.position) < far * 2
    ) {
      return clampPt({ x: hit.x, y: hit.z })
    }
    const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize()
    return clampPt({
      x: camera.position.x + flat.x * far,
      y: camera.position.z + flat.z * far,
    })
  })
}
