/** True when this browser can create a WebGL2 context (3D view possible). */
export function webglAvailable(): boolean {
  try {
    return !!document.createElement("canvas").getContext("webgl2")
  } catch {
    return false
  }
}
