import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { inTurn, made } from '../Rendering/programs.ts';

/** A graphics card whose programs are ready when the test says so. `tells` = it can be asked whether one is. */
const card = (tells = true) => {
  const open = new Map<THREE.Material, () => void>(), asked: string[] = [];
  return { asked, extensions: { has: (n: string) => tells && n === 'KHR_parallel_shader_compile' }, done: (...names: string[]) => { for (const [m, up] of open) if (names.includes(m.name)) up(); }, compileAsync: (o: THREE.Object3D): Promise<THREE.Object3D> => { const m = (o as THREE.Mesh).material as THREE.Material; asked.push(m.name); return new Promise((up) => { open.set(m, () => up(o)); }); } };
};
const pair = (i: number): THREE.Material[] => ['a', 'b'].map((x) => Object.assign(new THREE.RawShaderMaterial(), { name: `${i}${x}` })), soon = (ms = 5): Promise<void> => new Promise((up) => { setTimeout(up, ms); });
type Card = Parameters<typeof inTurn>[0];

describe('jobs that each need programs of their own', () => {
  it('are painted in their turn, while the card already makes the programs of the next ones', async () => {
    const c = card(), painted: number[] = [], all = inTurn(c as unknown as Card, 7, pair, (ms, i) => { expect(ms.map((m) => m.name)).toEqual([`${i}a`, `${i}b`]); painted.push(i); }, 2, 5000);
    await soon(); expect(painted).toEqual([]); expect(c.asked).toEqual(['0a', '0b', '1a', '1b', '2a', '2b']);
    c.done('1a', '1b', '0a'); await soon(); expect(painted).toEqual([]);
    c.done('0b'); await soon(); expect(painted).toEqual([0, 1]); expect(c.asked.slice(6)).toEqual(['3a', '3b', '4a', '4b']);
    for (let i = 2; i < 7; i++) { c.done(`${i}a`, `${i}b`); await soon(); } await all; expect(painted).toEqual([0, 1, 2, 3, 4, 5, 6]); expect(c.asked.length).toBe(14);
  });
  it('do not wait for ever: a card that is late once is not waited for again', async () => {
    const c = card(), painted: number[] = [], from = performance.now(); await inTurn(c as unknown as Card, 9, pair, (_, i) => { painted.push(i); }, 2, 60);
    expect(painted).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]); expect(performance.now() - from).toBeLessThan(170); expect(c.asked.length).toBe(6);
  });
  it('are simply painted where the card cannot tell whether a program is ready', async () => {
    const c = card(false), painted: number[] = []; await inTurn(c as unknown as Card, 4, pair, async (_, i) => { await soon(1); painted.push(i); }, 2, 5000); expect(painted).toEqual([0, 1, 2, 3]); expect(c.asked).toEqual([]);
  });
  it('show whether a card tells the truth: one that is late and then draws at once is not asked again, one that is really slow is', async () => {
    const lazy = card(), slow = card(), hold = (ms: number): void => { const end = performance.now() + ms; while (performance.now() < end) /* as a page does that waits for a program */; };
    await inTurn(lazy as unknown as Card, 2, pair, () => {}, 0, 30); const [a, b] = pair(5), from = performance.now(); expect(await made(lazy, [a!, b!], 400)).toEqual(new Set([a, b])); expect(performance.now() - from).toBeLessThan(100); expect(lazy.asked).toEqual(['0a', '0b']);
    await inTurn(slow as unknown as Card, 1, pair, () => { hold(1050); }, 0, 30); expect(await made(slow, [a!, b!], 30)).toEqual(new Set()); expect(slow.asked).toEqual(['0a', '0b', '5a', '5b']);
  });
  it('are fine when there are fewer of them than could be made ahead', async () => {
    const c = card(), painted: number[] = [], all = inTurn(c as unknown as Card, 1, pair, (_, i) => { painted.push(i); }, 4, 5000); await soon(); c.done('0a', '0b'); await all; expect(painted).toEqual([0]);
    await inTurn(c as unknown as Card, 0, pair, () => { painted.push(9); }, 4, 5000); expect(painted).toEqual([0]);
  });
});
