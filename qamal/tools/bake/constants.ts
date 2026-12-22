/** Data shared between the bake tool and its workers. */
import type { EnvDef } from '../../src/Maps/types.ts';

export interface Shared {
  env: EnvDef; sun: { x: number; y: number; z: number };
  nodes: SharedArrayBuffer; tris: SharedArrayBuffer; kind: SharedArrayBuffer; id: SharedArrayBuffer; flags: SharedArrayBuffer; owner: SharedArrayBuffer; alb: SharedArrayBuffer; vid: SharedArrayBuffer; chunk: SharedArrayBuffer;
  /** 16 floats per face: n u v s0 t0 w h d cos sin; then the outline in face space and how far each corner stands off the plane. */
  face: SharedArrayBuffer; rect: SharedArrayBuffer; polyAt: SharedArrayBuffer; poly: SharedArrayBuffer; rise: SharedArrayBuffer; lmW: number; lmH: number;
  /** Corners of the trim, their normals, and the middle of the faces around each: where a corner is covered, light is looked for on the way there. */
  vPos: SharedArrayBuffer; vNor: SharedArrayBuffer; vMid: SharedArrayBuffer; lights: SharedArrayBuffer;
  lmDir: SharedArrayBuffer; lmLamp: SharedArrayBuffer; lmInd: [SharedArrayBuffer, SharedArrayBuffer]; lmGrad: SharedArrayBuffer; lmAo: SharedArrayBuffer; lmOk: SharedArrayBuffer;
  vDir: SharedArrayBuffer; vLamp: SharedArrayBuffer; vInd: [SharedArrayBuffer, SharedArrayBuffer]; vOk: SharedArrayBuffer;
  pAt: SharedArrayBuffer; pSh: SharedArrayBuffer;
  gAt: SharedArrayBuffer; gSh: SharedArrayBuffer; gOk: SharedArrayBuffer;
  cAt: SharedArrayBuffer; cBits: SharedArrayBuffer; cStride: number;
  counter: SharedArrayBuffer;
}
export type Job = { job: 'settle' } | { job: 'direct' } | { job: 'gather'; src: number; rays: number; final: boolean } | { job: 'props' | 'probes'; src: number; rays: number } | { job: 'pvs'; rays: number };
export const VBLOCK = 1024;
