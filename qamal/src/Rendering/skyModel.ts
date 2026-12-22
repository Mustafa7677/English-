/** Clear-sky radiance. The same formula runs in the sky shader and in the light baker, so both agree. */
import type { EnvDef } from '../Maps/types.ts';
import { v3, type V3 } from '../Physics/vec.ts';

export function sunDirection(e: EnvDef): V3 {
  const a = (e.sunAz * Math.PI) / 180, h = (e.sunEl * Math.PI) / 180;
  return v3(Math.cos(a) * Math.cos(h), Math.sin(a) * Math.cos(h), Math.sin(h));
}
/** Radiance arriving from direction (x,y,z), without the sun disc. */
export function skyRadiance(e: EnvDef, sun: V3, x: number, y: number, z: number, out: number[]): void {
  const mu = x * sun.x + y * sun.y + z * sun.z, h = Math.max(0, z);
  const t = Math.pow(1 - h, 3.2), glow = Math.pow(Math.max(0, mu), 6) * 0.45 + Math.pow(Math.max(0, mu), 48) * 0.9, k = e.cloud * 0.55;
  for (let i = 0; i < 3; i++) {
    let c = e.zenith[i]! * (1 - t) + e.horizon[i]! * t;
    c += (e.cloudColor[i]! * 0.85 - c) * k * Math.min(1, h * 3);
    c += e.sunColor[i]! * glow * (0.35 + 0.65 * t);
    if (z < 0) { const g = Math.min(1, -z * 8); c = c * (1 - g) + e.ground[i]! * 0.55 * g; }
    out[i] = c * e.skyPower;
  }
}
export const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith,uHorizon,uGround,uCloudCol,uSkySun; uniform vec4 uSkyP; // power, cloud, skyline kind, seed
vec3 skyBase(vec3 d,vec3 sun){ float mu=dot(d,sun), h=max(0.,d.z), t=pow(1.-h,3.2), g=pow(max(0.,mu),6.)*.45+pow(max(0.,mu),48.)*.9; vec3 c=mix(uZenith,uHorizon,t); c+=uSkySun*g*(.35+.65*t); if(d.z<0.) c=mix(c,uGround*.55,min(1.,-d.z*8.)); return c*uSkyP.x; }
`;
