/** Arranges what the cards of the modes show, out of the game itself: people of both sides in a town, seen by a camera of its own. tools/scenes.ts loads it into the page of the game. */
import { B } from '../../src/Input/buttons.ts';
import type { App } from '../../src/Client/app.ts';
import type { Client } from '../../src/Client/client.ts';
import type { Play, Settings } from '../../src/Client/settings.ts';
import type { Fighter } from '../../src/Game/fighter.ts';
import type { Match } from '../../src/Game/match.ts';
import { MASK } from '../../src/Physics/surfaces.ts';
import { forwardVec, v3, type V3 } from '../../src/Physics/vec.ts';
import { newArms } from '../../src/Weapons/arms.ts';
import { weapon } from '../../src/Weapons/defs.ts';

/** Somebody in the picture: 1 the attackers, 2 the defenders. */
export interface Actor { side: 1 | 2; /** How far before the camera, and how far to its right, HU. */ at: readonly [number, number]; /** Which way they face: 0 away from the camera, 90 to its left, 180 towards it. */ turn: number; pitch?: number; duck?: boolean; /** Speed of whoever runs where they look, and a part of their step. */ run?: number; step?: number; w: string }
export interface Scene {
  town: string; /** Feet of the camera, and the way it looks. */ at: readonly [number, number, number, number]; /** Height of the lens over them, its pitch, up being positive, and its angle, degrees. */ lens: readonly [number, number, number]; cast: readonly Actor[]; /** Where the middle of the view comes in the picture, as a share of its width; the words stand on the left of a wide card. */ mid?: number;
  /** The bomb has been planted here. */ bomb?: readonly [number, number]; /** Weapons on the ground: which, where, turned how far. */ lies?: readonly (readonly [string, number, number, number])[]; /** Seen through the eyes of whoever shoots at the targets of the practice with this weapon. */ practice?: string;
}
export const SCENES: Record<Play, Scene> = {
  // the bomb has just been planted, and two of the attackers guard it
  bomb: { town: 'taraz', at: [-566, -520, 64, 353], lens: [16, 1.6, 46], bomb: [66, 19], cast: [{ side: 1, at: [128, -28], turn: 128, w: 'qasqyr' }, { side: 1, at: [220, 80], turn: 222, w: 'tarlan' }] },
  light: { town: 'almaty', at: [1504, 568, 96, 270], lens: [40, 0, 42], cast: [{ side: 2, at: [122, 24], turn: 172, run: 225, step: 0.1, w: 'sunqar' }, { side: 2, at: [172, -40], turn: 176, run: 225, step: 0.55, w: 'saryshaian' }, { side: 2, at: [250, 112], turn: 166, run: 225, step: 0.32, w: 'burkit' }] },
  pairs: { town: 'tortbaq', at: [-100, -56, 0, 174], lens: [46, -4, 42], cast: [{ side: 2, at: [120, -14], turn: 128, w: 'sunqar' }, { side: 2, at: [126, 22], turn: 236, duck: true, w: 'jebe' }] },
  teams: { town: 'otyrar', at: [-304, -1800, 64, 74], lens: [56, -3, 36], cast: [{ side: 1, at: [118, 32], turn: 8, w: 'qasqyr' }, { side: 1, at: [170, -44], turn: -4, duck: true, w: 'ara' }, { side: 2, at: [330, -10], turn: 172, w: 'sunqar' }, { side: 2, at: [390, -52], turn: 178, duck: true, w: 'saryshaian' }] },
  free: { town: 'syganaq', at: [170, 1700, 32, 290], lens: [44, -2, 40], cast: [{ side: 1, at: [108, 14], turn: 196, run: 210, step: 0.12, w: 'ayu' }] },
  race: { town: 'sarai', at: [-350, -1640, 0, 90], lens: [40, -41, 40], cast: [], lies: [['torgai', 36, -20, 150], ['aibalta', 34, 0, 150], ['ara', 40, 20, 150], ['ayu', 52, -26, 150], ['qasqyr', 54, 0, 150], ['sunqar', 56, 26, 150], ['nar', 76, -20, 150], ['jebe', 80, 14, 150]] },
  snipers: { town: 'sarai', at: [-700, -1730, 122, 366], lens: [40, -4, 38], cast: [{ side: 2, at: [92, 12], turn: 118, duck: true, w: 'jebe' }] },
  practice: { town: 'sarai', at: [-40, -1610, 0, 21], lens: [64, -1, 46], mid: 0.66, practice: 'sunqar', cast: [] },
  together: { town: 'taraz', at: [-640, -520, 64, 353], lens: [54, -6, 36], mid: 0.66, cast: [{ side: 1, at: [130, -52], turn: 10, w: 'qasqyr' }, { side: 1, at: [150, -16], turn: -3, duck: true, w: 'nar' }, { side: 1, at: [134, 20], turn: 2, w: 'ayu' }, { side: 1, at: [156, 58], turn: -10, w: 'naizagai' }, { side: 2, at: [420, -4], turn: 180, w: 'sunqar' }, { side: 2, at: [440, 40], turn: 182, w: 'burkit' }] },
};
type Inside = Omit<Client, 'hang'> & { hang(cam: V3): void; step: number };
type Page = Omit<App, 'pick' | 'travel' | 'mode' | 'client' | 'change'> & { client: Client; mode: string; pick(side: number): void; travel(id: string, what: null): Promise<boolean>; change(s: Partial<Settings>): void };

/** Sets the scene in the page of the game and returns its picture, `w` by `h`, drawn `fine` times as large. */
export async function take(app: Page, s: Scene, w: number, h: number, fine: number, most: number): Promise<string> {
  app.mode = 'menu'; app.change({ mode: 'bomb', bots: 9, level: 0, map: s.town }); if (app.client.arena.map.meta.id !== s.town) await app.travel(s.town, null); else if (app.client.game !== app.client.practice) app.client.begin(app.client.practice); const c = app.client as unknown as Inside, [x, y, z, yaw] = s.at, d = forwardVec(0, yaw), right = { x: d.y, y: -d.x };
  const place = (ahead: number, side: number): V3 => { const p = v3(x + d.x * ahead + right.x * side, y + d.y * ahead + right.y * side, z), t = c.arena.world.ray(v3(p.x, p.y, z + 60), v3(p.x, p.y, z - 200), MASK.PLAYER); return v3(p.x, p.y, t.end.z + 0.03); };
  const lens = { x, y, z: z + s.lens[0], yaw, pitch: -s.lens[1], roll: 0, fov: s.lens[2], viewFov: 54 }; document.querySelectorAll<HTMLElement>('.menu, .hud, .loading').forEach((e) => { e.hidden = true; });
  if (!s.practice) {
    app.pick(1); app.mode = 'held'; c.paused = false; const m = c.game as Match, siege = m.siege!; siege.stage = 'hunt'; siege.left = 90; const cast = new Map<Fighter, Actor>(), people = [...m.people]; m.me.safe = 999;
    s.cast.forEach((a, i) => { const f = people[i]!; cast.set(f, a); f.team = a.side; f.look = a.side === 2 ? 'def' : 'att'; f.safe = 999; f.hp = 100; f.yaw = yaw + a.turn; f.pitch = a.pitch ?? 0; Object.assign(f.player.pos, place(...a.at)); Object.assign(f.player.vel, { x: 0, y: 0, z: 0 }); f.arms = newArms([weapon(a.w), weapon('tulki'), weapon('qanjar')]); });
    for (const f of people) if (!cast.has(f)) f.dead = 1e9; siege.bomb.by = null; Object.assign(siege.bomb.p, v3(x, y, z - 900)); c.crowd.clear(); let t = 0; const span = 1.6;
    m.command = (f) => { const a = cast.get(f); return { buttons: a ? (a.duck ? B.DUCK : 0) : 0, pressed: 0, yaw: f.yaw, pitch: f.pitch, select: null }; };
    s.lies?.forEach(([id, ahead, side, turn], i) => { const p = place(ahead, side); m.loot.lay({ id: 900 + i, w: weapon(id), mag: 1, reserve: 1, p, yaw: yaw + turn, from: v3(p.x, p.y, p.z + 10), by: 0, age: 9 } as never); });
    if (s.bomb) { siege.stage = 'fuse' as never; siege.left = 31; Object.assign(siege.bomb, { by: null, p: place(...s.bomb), yaw: yaw + 150, set: true, site: 'A' }); }
    for (; t < span; t += 1 / 64) c.advance(1 / 64);
    for (const [f, a] of cast) if (a.run) { const v = forwardVec(0, f.yaw); Object.assign(f.player.vel, { x: v.x * a.run, y: v.y * a.run, z: 0 }); f.player.gait = a.step ?? 0; }
    c.crowd.tick(); c.crowd.tick();
  } else {
    c.paused = false; c.practice.give(s.practice); Object.assign(c.practice.player.pos, place(0, 0)); Object.assign(c.practice.player.vel, { x: 0, y: 0, z: 0 }); c.controls.yaw = yaw; c.controls.pitch = -s.lens[1]; c.first.reset(); for (let t = 0; t < 2.4; t += 1 / 64) c.advance(1 / 64); Object.assign(lens, c.first.cam, { fov: s.lens[2] });
  }
  const mid = s.mid ?? 0.5, wide = Math.round(w * 2 * Math.max(mid, 1 - mid)); c.g.stretch = 1; c.g.setSize(wide * fine, h * fine); c.step = 0; c.crowd.hidden = null; Object.assign(c.first.cam, lens); c.g.post.fx.flash = 0; c.g.post.cut();
  for (let i = 0; i < 4; i++) { c.crowd.draw(lens as never, 1, i < 3 ? 0.02 : 0.001, wide / h); c.dummies.update(lens as never, 1); c.hang(lens as never); if (s.practice) c.first.draw(); c.g.render(lens as never, 0.4, !!s.practice); }
  const view = document.querySelector<HTMLCanvasElement>('#view')!, small = document.createElement('canvas'); small.width = w; small.height = h; const g = small.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(view, mid < 0.5 ? w - wide : 0, 0, wide, h); let u = ''; for (let q = 0.84; q > 0.4; q -= 0.04) { u = small.toDataURL('image/webp', q); if (u.length * 0.75 < most) break; } return u;
}
