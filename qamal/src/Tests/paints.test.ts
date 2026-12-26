import { describe, expect, it } from 'vitest';
import { TINT_MOST } from '../Rendering/meshBuffers.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { WEAPONS } from '../Weapons/defs.ts';

describe('the colours of the weapons', () => {
  it('are none that the graphics card would cut off: what is stronger loses its hue', () => {
    for (const w of WEAPONS) for (const lod of [0, 1] as const) for (const [name, p] of weaponModel(w.id, lod).parts) {
      let most = 0, mat = ''; for (const c of p.kit.coats) for (const x of c.tint) if (x > most) { most = x; mat = c.mat; }
      expect(most, `${w.id} ${name} ${mat}`).toBeLessThanOrEqual(TINT_MOST);
    }
  });
});
