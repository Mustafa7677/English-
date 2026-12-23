import { describe, expect, it } from 'vitest';
import { MAP_IDS } from '../Maps/registry.ts';
import { v3 } from '../Physics/vec.ts';
import { CAUSES, STAGES, type SiegeState } from '../Game/siege.ts';
import { pack, unpack, type News, type Person } from '../Net/wire.ts';
import { Timeline } from '../Net/timeline.ts';
import { Rng } from '../Engine/random.ts';

const person = (o: Partial<Person> = {}): Person => ({ id: 1040187392, team: 1, look: 'def', pos: v3(-1234.52, 1034.27, 128.03), vel: v3(-250.4, 133.2, -12), yaw: -123.46, pitch: -12.34, duck: 0.5, ground: true, ladder: false, down: false, safe: true, reload: 'full', weapon: 'saryshaian', hp: 73.4, uses: 1203, stab: false, kills: 12, deaths: 9, life: 10, bot: 14, works: false, sheds: false, wish: false, ...o });
const siege = (o: Partial<SiegeState> = {}): SiegeState => ({ stage: 'ticking', left: 31.25, round: 7, match: 3, wins: [4, 2], flipped: true, turns: 5, lonely: false, winner: 0, cause: null, by: 0, p: v3(-1234.5, 420.1, 64), yaw: -90.5, set: true, site: 'B', ...o });
const news = (o: Partial<News> = {}): News => ({ t: 1234.567, me: 536870912, name: 'Мадина', term: 2, round: 3, people: [person()], hits: [{ n: 7, who: 5, by: 1040187392, w: 'tarlan', group: 'head', damage: 87, dir: v3(0.6, -0.8, 0) }], falls: [{ n: 4, who: 1040187392, by: 9, w: 'bura', head: true, dir: v3(0, 1, 0) }], throws: [{ n: 8, by: 1040187392, w: 'smoke', age: 0.42, pos: v3(-100.1, 20.5, 64), vel: v3(675, -20, 110) }], glass: 5, keeper: { map: 'otyrar', over: true, left: 6.25, winner: -2, rules: { mode: 'teams', bots: 5, level: 2, goal: 40 }, past: [3, 0] }, siege: null, ...o });
const over = (n: News): News | null => unpack(JSON.parse(JSON.stringify(pack(n))));

describe('what pages tell each other', () => {
  it('arrives as it was sent, a little rounded', () => {
    const n = news(), m = over(n)!; expect(m).toMatchObject({ me: n.me, name: 'Мадина', term: 2, round: 3, glass: 5, keeper: n.keeper }); expect(m.t).toBeCloseTo(n.t, 2); const p = m.people[0]!, q = n.people[0]!; for (const k of ['x', 'y', 'z'] as const) { expect(Math.abs(p.pos[k] - q.pos[k])).toBeLessThan(0.06); expect(Math.abs(p.vel[k] - q.vel[k])).toBeLessThan(1); }
    expect(Math.abs(p.yaw - q.yaw)).toBeLessThan(0.06); expect(Math.abs(p.pitch - q.pitch)).toBeLessThan(0.06); expect(p.duck).toBeCloseTo(0.5, 1); expect(p).toMatchObject({ id: q.id, team: 1, look: 'def', ground: true, ladder: false, down: false, safe: true, reload: 'full', weapon: 'saryshaian', uses: 1203, stab: false, kills: 12, deaths: 9, life: 10, bot: 14 });
    expect(over(news({ people: [person({ yaw: 200 }), person({ yaw: -540 }), person({ yaw: 179.99 })] }))!.people.map((x) => Math.round(Math.abs(x.yaw)))).toEqual([160, 180, 180]);
    expect(m.hits[0]).toMatchObject({ n: 7, who: 5, by: q.id, w: 'tarlan', group: 'head', damage: 87 }); expect(m.hits[0]!.dir.y).toBeCloseTo(-0.8, 1); expect(m.falls[0]).toMatchObject({ n: 4, who: q.id, by: 9, w: 'bura', head: true }); expect(over(news({ keeper: null }))!.keeper).toBeNull();
    expect(m.throws, 'to the last digit, or it would fly elsewhere').toEqual(n.throws);
  });
  it('tells how things stand with the bomb, and who does what with it', () => {
    for (const s of [siege(), siege({ stage: 'hunt', by: 1040187392, set: false, site: null, left: 99.98, flipped: false, lonely: true }), siege({ stage: 'over', winner: 2, cause: 'defused', site: 'A' }), ...STAGES.map((stage) => siege({ stage })), ...CAUSES.map((cause) => siege({ cause, winner: 1 }))]) expect(over(news({ siege: s }))!.siege).toEqual(s); expect(over(news())!.siege).toBeNull();
    for (const o of [{ works: true }, { sheds: true }, { wish: true }, { works: true, sheds: true, wish: true, team: 2, duck: 1, stab: true }]) expect(over(news({ people: [person(o)] }))!.people[0]).toMatchObject({ works: false, sheds: false, wish: false, team: 1, look: 'def', reload: 'full', ...o });
    const raw = pack(news({ siege: siege() })) as Record<string, unknown>, q = raw.s as number[]; for (let i = 0; i < q.length; i++) for (const v of [null, 'x', NaN, 1e300, -1e300, {}]) expect(unpack({ ...raw, s: q.map((x, k) => (k === i ? v : x)) })!.siege, `${i} ${String(v)}`).toBeNull(); for (const v of [5, 'x', [], {}, q.slice(1)]) expect(unpack({ ...raw, s: v })!.siege).toBeNull();
  });
  it('fits into the 4 KiB that a room carries, even in the middle of the wildest fight', () => {
    const far = v3(-1234.5, -1234.5, -128.5), big = news({ name: 'ғ'.repeat(16), people: Array.from({ length: 10 }, (_, i) => person({ id: 1073741800 + i, pos: far, vel: v3(-250, -250, -900), yaw: -179.9, pitch: -88.8, uses: 9999, kills: 99, deaths: 99, life: 99 })), hits: Array.from({ length: 200 }, (_, i) => ({ n: 100000 + i, who: 1073741800, by: 1073741801, w: 'saryshaian', group: 'chest' as const, damage: 100, dir: v3(-0.58, -0.58, -0.58) })), falls: Array.from({ length: 60 }, (_, i) => ({ n: 100000 + i, who: 1073741800, by: 1073741801, w: 'saryshaian', head: true, dir: v3(-0.58, -0.58, -0.58) })), throws: Array.from({ length: 20 }, (_, i) => ({ n: 100000 + i, by: 1073741800, w: 'smoke', age: 20.55, pos: v3(-1234.5, -1234.5, -128.5), vel: v3(-1675, -1675, -1675) })), siege: siege({ by: 1073741800, round: 23, match: 99, turns: 99, left: 100, yaw: -179.9 }) });
    const text = JSON.stringify(pack(big)); expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(4096); const m = over(big)!; expect(m.people).toHaveLength(10); expect(m.hits.length).toBeGreaterThan(11); expect(m.hits.at(-1)!.n).toBe(100199); expect(m.falls.at(-1)!.n).toBe(100059); expect(m.throws.length).toBeGreaterThan(3); expect(m.throws.at(-1)!.n).toBe(100019);
  });
  it('is thrown away when it is not what this game sends', () => {
    for (const x of [null, undefined, 7, 'hello', [], {}, { v: 1 }, { v: 5, ...(pack(news()) as object), }, { ...(pack(news()) as object), v: 4 }, { ...(pack(news()) as object), v: 9 }, { ...(pack(news()) as object), f: 'x' }, { ...(pack(news()) as object), t: 'now' }]) if (!(x && typeof x === 'object' && (x as { v?: number }).v === 5 && 'f' in x && Array.isArray((x as { f: unknown }).f) && typeof (x as { t?: unknown }).t === 'number')) expect(unpack(x), JSON.stringify(x)).toBeNull();
  });
  it('knows every town, and no keeper of a town that is not there', () => {
    const k = news().keeper!; for (const map of MAP_IDS) expect(over(news({ keeper: { ...k, map } }))!.keeper!.map).toBe(map); const raw = pack(news()) as Record<string, unknown>, q = raw.q as number[]; for (const v of [-1, MAP_IDS.length, 0.4, 'sarai', null]) { const m = unpack({ ...raw, q: q.map((x, i) => (i === q.length - 1 ? v : x)) })!.keeper; if (m) expect(MAP_IDS, String(v)).toContain(m.map); else expect(v).not.toBe(0); }
  });
  it('lets no broken number, foreign weapon or endless name in', () => {
    const raw = pack(news()) as Record<string, unknown>, f = (raw.f as number[][])[0]!; const w = (i: number, v: unknown): News => unpack({ ...raw, f: [f.map((x, k) => (k === i ? v : x))] })!;
    for (let i = 0; i < f.length; i++) for (const v of [null, 'x', {}, [], NaN, Infinity, -1e300, 1e300]) for (const p of w(i, v).people) { for (const n of [p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z, p.yaw, p.pitch, p.duck, p.hp, p.uses, p.kills, p.deaths, p.life]) expect(Number.isFinite(n) && Math.abs(n) < 1e10, `${i} ${JSON.stringify(v)}`).toBe(true); expect(p.weapon.length).toBeGreaterThan(2); }
    expect([...unpack({ ...raw, n: `<b>${'x'.repeat(900)}\u0007\n` })!.name].length).toBeLessThanOrEqual(16); expect(unpack({ ...raw, n: 5 })!.name).toBe(''); expect(unpack({ ...raw, f: Array.from({ length: 900 }, () => f) })!.people.length).toBeLessThanOrEqual(12); expect(unpack({ ...raw, h: [[1, 2, 3, 99, 99, 1e99, 0, 0, 0], 'x', null, [1]] })!.hits).toEqual([]); expect(unpack({ ...raw, w: [[1, 2, 99, 1, 0, 0, 0, 0, 0, 0], [1, 2, 0, 1, 0, 0, 0, 0, 0, 0], [1, 2, 17, -5, 0, 0, 0, 0, 0, 0], [1, 2, 17, 100, 1e9, 0, 0, 0, 0, 0], 'x', null, [1]] })!.throws, 'only grenades can be thrown').toEqual([]); expect(unpack({ ...raw, w: undefined })!.throws).toEqual([]); expect(unpack({ ...raw, q: [1, 2] })!.keeper).toBeNull();
  });
});

describe('the moment that is shown of others', () => {
  /** Somebody runs along x at 250 HU/s and says so 20 times a second; the way takes `lag` s, sometimes `jitter` s longer. */
  const run = (lag: number, jitter: number, sec = 12, lost = 0): { err: number; steps: number[]; delay: number } => {
    const r = new Rng(5), line = new Timeline<{ t: number; x: number }>(), air: { at: number; s: { t: number; x: number } }[] = [], steps: number[] = []; let err = 0, was: number | null = null, delay = 0;
    for (let i = 0; i < sec * 64; i++) { const now = 40 + i / 64, t = i / 64; if (i % 3 === 0 && !r.chance(lost)) air.push({ at: now + lag + r.range(0, jitter), s: { t, x: t * 250 } }); for (const m of air.filter((a) => a.at <= now)) { line.push(m.s, now); air.splice(air.indexOf(m), 1); } const v = line.look(now, 1 / 64); if (!v) continue; const x = v.a.x + (v.b.x - v.a.x) * v.k + 250 * v.ahead; if (was !== null && i > 200) steps.push(x - was); was = x; if (i > 200) { delay = Math.max(delay, t - x / 250); err = Math.max(err, Math.abs(steps.at(-1)! - 250 / 64)); } } return { err, steps, delay };
  };
  it('moves evenly although the messages do not', () => { const { err, delay } = run(0.08, 0.06); expect(err).toBeLessThan(250 / 64 * 0.35); expect(delay).toBeLessThan(0.33); expect(delay).toBeGreaterThan(0.08); });
  it('is not longer behind than it has to be', () => { expect(run(0.03, 0).delay).toBeLessThan(0.13); });
  it('gets over lost messages', () => { const { err } = run(0.05, 0.03, 12, 0.3); expect(err).toBeLessThan(250 / 64 * 0.6); });
  it('takes no old message for a new one, and finds back after a pause of the other page', () => {
    const line = new Timeline<{ t: number; x: number }>(); expect(line.look(1, 1 / 64)).toBeNull(); expect(line.push({ t: 1, x: 1 }, 10)).toBe(true); expect(line.push({ t: 1, x: 5 }, 10.02)).toBe(false); expect(line.push({ t: 0.95, x: 9 }, 10.03)).toBe(false); for (let i = 1; i < 40; i++) { line.push({ t: 1 + i * 0.05, x: 1 + i * 0.05 }, 10 + i * 0.05); line.look(10 + i * 0.05, 0.05); }
    for (let i = 0; i < 60; i++) { line.push({ t: 3 + i * 0.05, x: 3 + i * 0.05 }, 72 + i * 0.05); line.look(72 + i * 0.05, 0.05); } const v = line.look(75, 0.05)!; expect(v.a.x + (v.b.x - v.a.x) * v.k).toBeGreaterThan(5.6); expect(line.push({ t: 0.2, x: 0.2 }, 75.1), 'the page was loaded anew').toBe(true); expect(line.look(75.1, 1 / 64)!.b.x).toBeCloseTo(0.2, 6);
  });
});
