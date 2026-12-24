import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ArmRig, POLE, SHOULDER } from '../Animation/arms.ts';
import { boltCycleClip, drawClip, idleClip, inspectClip, pumpClip, reloadClip, type Clip } from '../Animation/clips.ts';
import { ViewModel } from '../Animation/viewmodel.ts';
import type { N3 } from '../Animation/xf.ts';
import { FOREARM, longSleeve, SLEEVE } from '../Models/hand.ts';
import { skinFromFile, unpackModel } from '../Models/modelFile.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';

/** The picture of the arms: 54 degrees high. */
const TALL = Math.tan((27 * Math.PI) / 180), SIDES = ['r', 'l'] as const, STEP = 1 / 30;
const GUNS = ['qasqyr', 'sunqar', 'tarlan', 'tarpan', 'naizagai', 'jebe', 'ayu', 'bura', 'ara', 'saryshaian', 'torgai', 'tulki', 'susar', 'aibalta', 'qarlygash', 'borsyq', 'shegirtke', 'bodene', 'qarsaq', 'qaban', 'kirpi', 'qodas', 'nar', 'burkit', 'lashyn', 'dauyl'].map(weapon);
const rigs = { r: new ArmRig('r'), l: new ArmRig('l') };

/** Plays a clip from the resting pose and calls back with both arms solved. */
function play(id: string, c: Clip, look: (t: number) => void): void {
  const still = { yaw: 0, pitch: 0, vf: 0, vl: 0, vz: 0, phase: 0, stride: 0, grounded: true, crouch: 0, scope: 0, dt: STEP }, vm = new ViewModel();
  vm.offset = [1, 0, 0]; vm.setWeapon(id, idleClip(true)); for (let i = 0; i < 15; i++) vm.update(still); vm.play(c);
  for (let t = STEP; t < c.dur; t += STEP) { vm.update(still); for (const s of SIDES) rigs[s].solve(SHOULDER[s], vm.hands[s].xf, vm.hands[s].pose, POLE[s]); look(t / c.dur); }
}
const sleeveEnd = (s: 'r' | 'l'): number[] => rigs[s].bones[1]!.point(FOREARM - SLEEVE, 0, 0);
/** Distance between the line of sight and a bone from a to b. */
function apart(d: N3, a: N3, b: N3): number {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, dot = (p: N3, q: N3): number => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], ud = dot(u, d), den = dot(u, u) - ud * ud, s = den > 1e-9 ? Math.max(0, Math.min(1, (ud * dot(a, d) - dot(a, u)) / den)) : 0;
  const p: N3 = [a[0] + u[0] * s, a[1] + u[1] * s, a[2] + u[2] * s], k = Math.max(0, dot(p, d)); return Math.hypot(p[0] - d[0] * k, p[1] - d[1] * k, p[2] - d[2] * k);
}
const RAYS: N3[] = Array.from({ length: 24 * 14 }, (_, i) => { const y = (1 - ((i % 24) + 0.5) / 12) * TALL * (16 / 9), z = (1 - (Math.floor(i / 24) + 0.5) / 7) * TALL, l = Math.hypot(1, y, z); return [1 / l, y / l, z / l]; });
/** Share of a wide picture that lies behind sleeves, palms and fingers. */
function hidden(): number {
  const bones: [N3, N3, number][] = SIDES.flatMap((s) => { const B = rigs[s].bones, at = (i: number, x = 0): N3 => B[i]!.point(x, 0, 0) as unknown as N3; return [[sleeveEnd(s) as unknown as N3, at(2), 1.75], [at(2), at(2, 3.4), 1.4], ...[3, 6, 9, 12, 15].map((f) => [at(f), at(f + 2, 0.8), 0.45] as [N3, N3, number])] as [N3, N3, number][]; });
  return RAYS.filter((d) => bones.some(([a, b, r]) => apart(d, a, b) < r)).length / RAYS.length;
}
const most = (id: string, c: Clip): number => { let m = 0; play(id, c, () => { m = Math.max(m, hidden()); }); return m; };
const cycleOf = (w: WeaponDef): Clip | null => (!w.time.cycle ? null : w.class === 'shotgun' ? pumpClip(w.id, w.time.cycle) : boltCycleClip(w.id, w.time.cycle));
const reloads = (w: WeaponDef): Clip[] => (w.anim.reload === 'shells' ? [] : [reloadClip(w.id, w.anim, w.time.reload, false), reloadClip(w.id, w.anim, w.time.reloadEmpty, true)]);

describe('arms in the picture', () => {
  it('never show where the sleeve ends, even on a very wide screen', () => {
    for (const w of GUNS) for (const c of [drawClip(w.anim, w.time.draw), ...reloads(w), cycleOf(w), inspectClip(w.anim, w.time.inspect)]) {
      if (!c) continue;
      play(w.id, c, (t) => { for (const s of SIDES) { const [f, l, u] = sleeveEnd(s) as [number, number, number], r = 1.9, seen = f > 0.5 && Math.abs(l) - r < f * TALL * (21 / 9) && Math.abs(u) - r < f * TALL; expect(seen, `${w.id}, ${s}, ${t.toFixed(2)} of ${c.dur} s`).toBe(false); } });
    }
  });

  it('leave the view open while the bolt is worked after a shot', () => {
    for (const w of GUNS) { const c = cycleOf(w); if (c) expect(most(w.id, c), w.id).toBeLessThan(0.17); }
  });

  it('hide less than a quarter of the view during a reload', () => {
    for (const w of GUNS) for (const c of reloads(w)) expect(most(w.id, c), w.id).toBeLessThan(0.25);
  });
});

describe('sleeves of the arms file', () => {
  it('go on as far as the animation counts on, with the pattern at the same scale, and leave the hands alone', () => {
    for (const team of ['att', 'def']) {
      const f = unpackModel(gunzipSync(readFileSync(new URL(`../../public/models/arms-${team}.bin`, import.meta.url))));
      for (const s of SIDES) {
        const was = skinFromFile(f.meta[s] as never, f.arrays, s), d = skinFromFile(f.meta[s] as never, f.arrays, s); longSleeve(d); let back = 0;
        for (let i = 0; i < d.pos.length; i += 3) {
          const x = d.pos[i]!, x0 = was.pos[i]!, u = d.uv[(i / 3) * 2]!, u0 = was.uv[(i / 3) * 2]!; back = Math.min(back, x); expect(d.pos[i + 1]).toBe(was.pos[i + 1]); expect(d.pos[i + 2]).toBe(was.pos[i + 2]);
          if (x0 > -10.9) { expect(x).toBe(x0); expect(u).toBe(u0); } else { expect(x).toBeLessThanOrEqual(x0 + 1e-4); expect(u / x).toBeCloseTo(u0 / x0, 4); }
        }
        expect(back, `${team} ${s}`).toBeCloseTo(-SLEEVE, 0);
      }
    }
  });
});
