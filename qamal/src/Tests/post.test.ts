import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PostChain, type Pass } from '../Rendering/post.ts';

const shared = Object.fromEntries(['uShadowMap', 'uShadowMat', 'uInvVP', 'uCam', 'uSunDir', 'uSunCol', 'uTime'].map((k) => [k, { value: null }]));
const chain = (): PostChain => new PostChain(1200, 460, { ao: true, shafts: true, bloom: true, fxaa: true }, shared, new THREE.Texture());

describe('the last passes over the picture', () => {
  it('keep their programs when the size of the picture changes, for making them anew takes longer than a frame', () => {
    const c = chain(), passes = Object.values((c as unknown as { p: Record<string, Pass> }).p), gone = vi.fn(), old = c.hdr, freed = vi.fn(); for (const p of passes) p.mat.addEventListener('dispose', gone); old.addEventListener('dispose', freed); c.fx.hurt = 0.5; c.grade.exposure = 1.3;
    c.resize(900, 345); expect(gone).not.toHaveBeenCalled(); expect(freed).toHaveBeenCalledTimes(1); expect(Object.values((c as unknown as { p: Record<string, Pass> }).p)).toEqual(passes); expect([c.w, c.h, c.hdr.width, c.hdr.height]).toEqual([900, 345, 900, 345]); expect(c.fx.hurt).toBe(0.5); expect(c.grade.exposure).toBe(1.3);
  });
  it('give everything back in the end', () => { const c = chain(), freed = vi.fn(); c.resize(800, 300); c.hdr.addEventListener('dispose', freed); c.dispose(); expect(freed).toHaveBeenCalledTimes(1); });
});
