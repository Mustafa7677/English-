/** Programs that the graphics card makes while the page goes on. */
import * as THREE from 'three';

const CAM = new THREE.Camera();
/** Cards that called their programs unready until time was up and then drew with them at once (ms). What they say is not true, or they only begin when somebody insists; nobody asks them again. */
const UNTRUE = new WeakSet<object>(), AT_ONCE = 1000;
/**
 * Waits for the programs of these materials, but not longer than `limit` ms, and gives back the ones that are ready. `tell` hears how many that are.
 * Whoever draws with a program that is not ready holds up the whole page until it is, however long that takes.
 */
export async function made(r: Pick<THREE.WebGLRenderer, 'compileAsync'>, ms: readonly THREE.Material[], limit: number, tell: (n: number) => void = () => {}): Promise<Set<THREE.Material>> {
  if (UNTRUE.has(r)) return new Set(ms); const ok = new Set<THREE.Material>(), all = Promise.all(ms.map(async (m) => { await r.compileAsync(new THREE.Mesh(undefined, m), CAM); ok.add(m); tell(ok.size); }));
  let bell: ReturnType<typeof setTimeout> | undefined; try { await Promise.race([all, new Promise((up) => { bell = setTimeout(up, limit); })]); } finally { clearTimeout(bell); } return new Set(ok);
}
/**
 * Goes through `n` jobs in their turn, each of which draws with programs of its own, while the card already makes the programs of the next `ahead` ones: it can work on several at once, which one after another it never does.
 * A card that is late by `limit` ms once is not waited for again, nor is one that cannot be asked; the drawing then waits by itself.
 */
export async function inTurn(r: Pick<THREE.WebGLRenderer, 'compileAsync' | 'extensions'>, n: number, make: (i: number) => readonly THREE.Material[], paint: (ms: readonly THREE.Material[], i: number) => void | Promise<void>, ahead: number, limit: number): Promise<void> {
  const jobs: { ms: readonly THREE.Material[]; ready: Promise<Set<THREE.Material>> | null }[] = []; let patient = r.extensions.has('KHR_parallel_shader_compile') && !UNTRUE.has(r);
  for (let i = 0, next = 0; i < n; i++) {
    while (next < n && next <= i + (patient ? ahead : 0)) { const ms = make(next++); jobs.push({ ms, ready: patient ? made(r, ms, limit) : null }); }
    const { ms, ready } = jobs.shift()!, late = patient && !!ready && (await ready).size < ms.length, from = performance.now(); if (late) patient = false;
    await paint(ms, i); if (late && performance.now() - from < AT_ONCE) UNTRUE.add(r);
  }
}
