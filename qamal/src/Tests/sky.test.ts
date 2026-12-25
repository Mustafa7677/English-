import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { made } from '../Rendering/programs.ts';
import { SKY_FS, SKYLINES, SkyPaint, stepsOf } from '../Rendering/sky.ts';

/** What is left of a program once its #if lines are settled. */
function settle(src: string, defs: Readonly<Record<string, string | number>>): string {
  const on: { now: boolean; was: boolean }[] = [], out: string[] = [], open = (): boolean => on.every((x) => x.now);
  for (const line of src.split('\n')) {
    const m = /^\s*#(ifdef|ifndef|if|elif|else|endif)\b\s*(\w*)(?:\s*==\s*(\d+))?/.exec(line); if (!m) { if (open()) out.push(line); continue; }
    const [, what, name, n] = m, top = on.at(-1), yes = what === 'ifdef' ? name! in defs : what === 'ifndef' ? !(name! in defs) : what === 'else' ? true : Number(defs[name!]) === Number(n);
    if (what === 'endif') on.pop(); else if (what === 'elif' || what === 'else') { top!.now = !top!.was && yes; top!.was ||= yes; } else on.push({ now: yes, was: yes });
  }
  return out.join('\n');
}
/** The block or the statement that begins at `at`, and where it ends. */
function block(t: string, at: number): [string, number] { let i = at; while (/\s/.test(t[i]!)) i++; if (t[i] !== '{') { const e = t.indexOf(';', i) + 1; return [t.slice(i, e), e]; } let deep = 0, e = i; do { if (t[e] === '{') deep++; else if (t[e] === '}') deep--; e++; } while (deep); return [t.slice(i, e), e]; }
/** How many pieces of noise a program works out once every loop and every call is written out, which is what Microsoft's compiler makes of it. */
function pieces(src: string): number {
  const own = new Map<string, string>(); for (const m of src.matchAll(/\b(?:void|int|float|[iu]?vec[234]|Cell|Blk)\s+(\w+)\s*\([^()]*\)\s*(?=\{)/g)) own.set(m[1]!, block(src, m.index + m[0].length)[0]);
  const count = (t: string): number => {
    const seen = /\bfor\s*\(\s*int\s+\w+\s*=\s*(-?\d+)\s*;\s*\w+\s*<\s*(\d+)\s*;[^)]*\)|\b(\w+)\s*\(/g; let sum = 0;
    for (let m = seen.exec(t); m; m = seen.exec(t)) if (m[2]) { const [inside, end] = block(t, seen.lastIndex); sum += (+m[2] - +m[1]!) * count(inside); seen.lastIndex = end; } else sum += m[3] === 'gn' ? 1 : own.has(m[3]!) ? count(own.get(m[3]!)!) : 0;
    return sum;
  };
  return count(own.get('main')!);
}

describe('the sky', () => {
  // Every browser on Windows hands its programs to that compiler. All skylines in one program, 542 pieces, held it up for 279 s, and loading stood still at 82 %; 68 pieces take it 2 s.
  it('is measured rightly: loops and calls count as often as they happen, and what #if leaves out does not', () => { expect(pieces(settle('float f(vec2 p){ float v=0.; for(int i=0;i<3;i++){ v+=gn(p); } return v; }\nvoid main(){\n#if A==1\n o=f(p)+f(p)+gn(p);\n#else\n o=gn(p);\n#endif\n for(int i=0;i<2;i++) o+=gn(p); gn(p); }', { A: 1 }))).toBe(10); });
  it('is painted with programs that a browser on Windows gets ready', () => { for (const k of SKYLINES) for (const s of stepsOf(k)) expect(pieces(settle(SKY_FS, s.defines)), `${k}, ${JSON.stringify(s.defines)}`).toBeLessThanOrEqual(80); });
  it('begins with the air, before which four rows stand, from the farthest to the nearest', () => { for (const k of SKYLINES) { const [air, ...rest] = stepsOf(k); expect(air!.rows).toEqual([null]); expect(rest.flatMap((s) => s.rows)).toEqual([0, 1, 2, 3]); } });
  it('is there for every town', () => { for (const id of MAP_IDS) expect(SKYLINES).toContain(loadMap(id).meta.env.skyline); });
});

describe('programs that are made while the page goes on', () => {
  afterEach(() => { vi.useRealTimers(); });
  /** A graphics card that gets some programs ready only when it is told to. */
  const card = (slow: ReadonlyMap<THREE.Material, Promise<void>>) => ({ compileAsync: (o: THREE.Object3D): Promise<THREE.Object3D> => (slow.get((o as THREE.Mesh).material as THREE.Material) ?? Promise.resolve()).then(() => o) }) as Pick<THREE.WebGLRenderer, 'compileAsync'>;
  const three = (): THREE.Material[] => [0, 1, 2].map(() => new THREE.RawShaderMaterial());

  it('are waited for', async () => { const ms = three(); expect(await made(card(new Map()), ms, 1000)).toEqual(new Set(ms)); });
  it('are not waited for longer than that', async () => {
    vi.useFakeTimers(); const ms = three(), done = vi.fn(); void made(card(new Map([[ms[1]!, new Promise<void>(() => {})]])), ms, 1000).then(done);
    await vi.advanceTimersByTimeAsync(990); expect(done).not.toHaveBeenCalled(); await vi.advanceTimersByTimeAsync(20); expect(done).toHaveBeenCalledWith(new Set([ms[0], ms[2]]));
  });
  it('tell how many are ready', async () => { const ms = three(), told: number[] = []; await made(card(new Map()), ms, 1000, (n) => told.push(n)); expect(told).toEqual([1, 2, 3]); });
});

describe('a sky on a graphics card that does not get everything ready', () => {
  const env = loadMap('almaty').meta.env, of = (p: SkyPaint): (number | null)[] => p.steps.flatMap((s) => [...s.rows]);
  const stuck = (p: SkyPaint, ...at: number[]) => { let free = (): void => {}; const wait = new Promise<void>((r) => { free = r; }), bad = new Set(at.map((i) => p.steps[i]!.m as THREE.Material)); return { free, r: { compileAsync: (o: THREE.Object3D) => (bad.has((o as THREE.Mesh).material as THREE.Material) ? wait : Promise.resolve()).then(() => o) } as Pick<THREE.WebGLRenderer, 'compileAsync'> }; };

  it('has everything when the card is quick', async () => { const p = new SkyPaint(env); expect(await p.ready(stuck(p).r, 50)).toBe(true); expect(of(p)).toEqual([null, 0, 1, 2, 3]); });
  it('goes without a row of the skyline', async () => { const p = new SkyPaint(env); expect(await p.ready(stuck(p, 1).r, 50)).toBe(false); expect(of(p)).toEqual([null, 1, 2, 3]); });
  it('still has plain air when not even the clouds come', async () => { const p = new SkyPaint(env); await p.ready(stuck(p, 0, 1).r, 50); expect(of(p)).toEqual([null, 1, 2, 3]); expect(pieces(settle(SKY_FS, p.steps[0]!.m.defines as Record<string, number>))).toBe(0); });
  it('gives a late program back only when the card has done with it, for before that it would hold up everything', async () => {
    const p = new SkyPaint(env), late = p.steps[1]!.m, gone = vi.fn(), s = stuck(p, 1); late.addEventListener('dispose', gone); await p.ready(s.r, 20); p.dispose(); expect(gone).not.toHaveBeenCalled(); s.free(); await new Promise((r) => setTimeout(r)); expect(gone).toHaveBeenCalledTimes(1);
  });
});
