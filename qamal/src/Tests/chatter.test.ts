/** Friends in a room hear what somebody of their side calls out, see at what they point, and can write to each other. */
import { describe, expect, it } from 'vitest';
import { BOMB } from '../Config/index.ts';
import { Match, type Rules } from '../Game/match.ts';
import { LETTERS, Pace, worded } from '../Game/words.ts';
import { loadMap } from '../Maps/registry.ts';
import { dist, v3 } from '../Physics/vec.ts';
import { Page, Room } from './hall.ts';

const RULES: Partial<Rules> = { mode: 'bomb', bots: 0, goal: 4 };
/** Aliya keeps the room and attacks, Bolat stands on her side, Saule on the other one; the round runs. */
function three(rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page; c: Page } {
  const r = new Room(); Object.assign(r.hall, line); const a = r.add('aaa', 'Алия', { ...RULES, ...rules }), b = r.add('bbb', 'Болат'), c = r.add('ccc', 'Сәуле'); a.m.enter(); r.wait(0.6); /* without bots the empty side is filled first */ c.m.side = 2; c.m.enter(); r.wait(0.3); b.m.side = 1; b.m.enter(); r.wait(0.6); expect([a, b, c].map((p) => p.m.me.team)).toEqual([1, 1, 2]);
  r.wait(BOMB.ready + 0.3); expect(b.m.siege!.stage).toBe('hunt'); a.put(-350, -1500, 0.1); b.put(-250, -1500, 0.1); for (const p of [a, b, c]) p.log = []; r.wait(0.3); return { r, a, b, c };
}
const heard = (p: Page): string[] => p.of('radio').map((e) => `${e.who.name} ${e.what}${e.site ? ` ${e.site}` : ''}`), chat = (p: Page): string[] => p.of('chat').map((e) => `${e.who.name}: ${e.text}`);
const down = (p: Page): void => { p.m.hurt(p.m.me, 500, null, 'chest', null, v3(1, 0, 0)); };

describe('words in a room', () => {
  it('reach the other pages once, although a third of all messages gets lost', () => {
    const { r, a, b, c } = three({}, { lost: 0.33, lag: 0.08, jitter: 0.05 }); expect(b.m.call(b.m.me, 'to', 'B')).toBe(true); r.wait(0.9); b.m.call(b.m.me, 'thanks'); r.wait(3); for (const p of [a, b, c]) expect(heard(p), p.m.me.name).toEqual(['Болат to B', 'Болат thanks']); expect(a.of('radio')[0]!.who).toBe(a.who('Болат'));
  });
  it('are not told to somebody who comes in later', () => { const { r, a } = three(); a.m.call(a.m.me, 'yes'); r.wait(0.3); const d = r.add('ddd', 'Дана'); r.wait(3); expect(heard(d)).toEqual([]); });
  it('of bots are heard on all pages', () => { const { r, a, b } = three({ bots: 9 }), f = a.m.all.find((x) => a.m.bot(x) && x.team === 1)!; a.m.utter({ who: f, what: 'seen', site: 'A', n: 3, p: { ...f.player.pos } }); r.wait(0.5); expect(b.of('radio')).toHaveLength(1); expect(b.of('radio')[0]).toMatchObject({ what: 'seen', site: 'A', n: 3 }); expect(b.of('radio')[0]!.who.name).toBe(f.name); });
  it('of a guest move the bots of the room, and their answer comes back', () => {
    const { r, a, b } = three({ bots: 9 }), g = a.who('Болат'), near = a.m.all.filter((f) => a.m.bot(f) && f.team === 1); near.forEach((f, i) => Object.assign(f.player.pos, v3(-250 + i * 40, -1400, 0.1))); r.wait(0.3); expect(b.m.call(b.m.me, 'follow')).toBe(true); r.wait(0.4); const l = a.m.orders.asked(g); expect(l.length).toBeGreaterThan(0); for (const f of l) expect(near).toContain(f); expect(b.m.orders.asked(b.m.me), 'only the page that plays them').toEqual([]); r.wait(1.6); expect(heard(b)).toContain(`${b.of('radio')[1]?.who.name} yes`); expect(l.map((f) => f.name)).toContain(b.of('radio')[1]!.who.name);
  });
});

describe('marks in a room', () => {
  it('stand at the same place on the other pages, and go there as well', () => {
    const { r, a, b } = three({}, { lost: 0.2 }); b.yaw = 88; b.pitch = 6; r.wait(0.1); const q = b.m.point(b.m.me)!; expect(q.kind).toBe('place'); r.wait(1); const o = a.m.beacons; expect(o).toHaveLength(1); expect(o[0]).toMatchObject({ who: a.who('Болат'), kind: 'place' }); expect(dist(o[0]!.p, q.p)).toBeLessThan(2); expect(a.of('beacon')).toHaveLength(1); r.wait(8); expect(a.m.beacons).toHaveLength(0); expect(b.m.beacons).toHaveLength(0); expect(a.of('beacon')).toHaveLength(1);
  });
  it('come with the word that says so, and each of them once', () => { const { r, a, b, c } = three(); c.put(-250, -1200, 0.1); r.wait(0.4); b.at(b.who('Сәуле')); r.wait(0.1); expect(b.m.call(b.m.me, 'foe')).toBe(true); r.wait(2); expect(heard(a)).toEqual(['Болат foe']); expect(a.of('beacon')).toHaveLength(1); expect(a.m.beacons[0]).toMatchObject({ kind: 'foe' }); expect(dist(a.m.beacons[0]!.p, a.who('Сәуле').player.pos)).toBeLessThan(80); });
});

describe('writing to each other', () => {
  it('goes to everybody, or to the own side only', () => {
    const { r, a, b, c } = three({}, { lost: 0.33 }); expect(a.m.chats).toBe(true); expect(a.m.write('  Сәлем,\n достар!  ', true)).toBe(true); r.wait(2.5); for (const p of [a, b, c]) expect(chat(p), p.m.me.name).toEqual(['Алия: Сәлем, достар!']); expect(a.m.write('B-ға барайық', false)).toBe(true); r.wait(2.5); for (const p of [a, b]) expect(chat(p)[1], p.m.me.name).toBe('Алия: B-ға барайық'); expect(chat(c)).toHaveLength(1); expect(b.of('chat').map((e) => e.all)).toEqual([true, false]);
  });
  it('lets those who have fallen tell nothing to enemies who still stand', () => {
    const { r, a, b, c } = three({ bots: 9 }); down(b); r.wait(0.5); expect(b.m.write('Ол дүкенде', true)).toBe(true); r.wait(0.6); expect(chat(a)).toHaveLength(1); expect(chat(c)).toHaveLength(0); down(c); r.wait(1); expect(chat(c), 'not even later').toHaveLength(0); b.m.write('Жақсы атыс', true); r.wait(0.6); expect(chat(c), 'but to each other').toEqual(['Болат: Жақсы атыс']);
  });
  it('is short, and not too often', () => {
    const { r, a, b } = three(); for (const x of ['', '   ', '\n\u200b']) expect(a.m.write(x, true)).toBe(false); expect(a.m.write('ғ'.repeat(400), true)).toBe(true); expect(a.m.write('тағы', true)).toBe(false); r.wait(0.5); expect(b.of('chat')[0]!.text).toBe('ғ'.repeat(LETTERS)); let n = 0; for (let i = 0; i < 40; i++) { if (a.m.write(`${i}`, true)) n++; r.wait(0.25); } expect(n).toBeGreaterThan(2); expect(n).toBeLessThan(8); r.wait(0.5); expect(b.of('chat')).toHaveLength(n + 1);
  });
  it('needs somebody who reads it', () => { const r = new Room(), a = r.add('aaa', 'Алия', { ...RULES, bots: 9 }); a.m.enter(); r.wait(1); expect(a.m.chats).toBe(false); expect(a.m.write('Кім бар?', true)).toBe(false); expect(new Match(loadMap('sarai'), ['qasqyr', 'tulki'], { mode: 'teams', bots: 3, level: 1, goal: 40 }).chats).toBe(false); });
  it('goes to everybody where nobody has a side', () => { const r = new Room(), a = r.add('aaa', 'Алия', { mode: 'free', bots: 0 }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); b.m.enter(); r.wait(0.6); expect(a.m.write('Кел мұнда', false)).toBe(true); r.wait(0.6); expect(chat(b)).toEqual(['Алия: Кел мұнда']); expect(b.of('chat')[0]!.all).toBe(true); });
});

describe('a line of text', () => {
  it('is one line without gaps at its ends, and no longer than allowed', () => { expect(worded(' a\t\nb  c ')).toBe('a b c'); expect(worded('\u202eabc\u0000')).toBe('abc'); expect([...worded('😀'.repeat(200))]).toHaveLength(LETTERS); expect(worded('<b>hi</b>')).toBe('<b>hi</b>'); });
  it('keeps a pace', () => { const p = new Pace(1, 3, 10); expect([0, 0.5, 1, 2.1, 3.2, 9.9, 10.1, 11.2].map((t) => p.may(t))).toEqual([true, false, true, true, false, false, true, true]); });
});
