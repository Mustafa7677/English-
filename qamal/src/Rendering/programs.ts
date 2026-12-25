/** Programs that the graphics card makes while the page goes on. */
import * as THREE from 'three';

const CAM = new THREE.Camera();
/**
 * Waits for the programs of these materials, but not longer than `limit` ms, and gives back the ones that are ready. `tell` hears how many that are.
 * Whoever draws with a program that is not ready holds up the whole page until it is, however long that takes.
 */
export async function made(r: Pick<THREE.WebGLRenderer, 'compileAsync'>, ms: readonly THREE.Material[], limit: number, tell: (n: number) => void = () => {}): Promise<Set<THREE.Material>> {
  const ok = new Set<THREE.Material>(), all = Promise.all(ms.map(async (m) => { await r.compileAsync(new THREE.Mesh(undefined, m), CAM); ok.add(m); tell(ok.size); }));
  let bell: ReturnType<typeof setTimeout> | undefined; try { await Promise.race([all, new Promise((up) => { bell = setTimeout(up, limit); })]); } finally { clearTimeout(bell); } return new Set(ok);
}
