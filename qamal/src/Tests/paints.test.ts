import { describe, expect, it } from 'vitest';
import { TINT_MOST } from '../Rendering/meshBuffers.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { WEAPONS } from '../Weapons/defs.ts';

describe('the colours of the weapons', () => {
  it('are none that the graphics card would cut off: what is stronger loses its hue', () => {
    for (const w of WEAPONS) for (const lod of [0, 1] as const) for (const [name, p] of weaponModel(w.id, lod).parts) {
      let most = 0, mat = ''; for (let i = 0; i < p.kit.tint.length; i++) if (p.kit.tint[i]! > most) { most = p.kit.tint[i]!; mat = p.kit.mats[Math.floor(i / 3)]!; }
      expect(most, `${w.id} ${name} ${mat}`).toBeLessThanOrEqual(TINT_MOST);
    }
  });
});
