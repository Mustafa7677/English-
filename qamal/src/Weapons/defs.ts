/** Typed access to the weapon files in src/Config/weapons. One file per weapon; units are listed in units.json. */
import type { AnimStyle } from '../Animation/clips.ts';
import type { Kick } from '../Animation/viewmodel.ts';
import type { TeamId, Text3 } from '../Maps/types.ts';
import aibalta from '../Config/weapons/aibalta.json' with { type: 'json' };
import ara from '../Config/weapons/ara.json' with { type: 'json' };
import ayu from '../Config/weapons/ayu.json' with { type: 'json' };
import bodene from '../Config/weapons/bodene.json' with { type: 'json' };
import borsyq from '../Config/weapons/borsyq.json' with { type: 'json' };
import bura from '../Config/weapons/bura.json' with { type: 'json' };
import burkit from '../Config/weapons/burkit.json' with { type: 'json' };
import dauyl from '../Config/weapons/dauyl.json' with { type: 'json' };
import decoy from '../Config/weapons/decoy.json' with { type: 'json' };
import flash from '../Config/weapons/flash.json' with { type: 'json' };
import he from '../Config/weapons/he.json' with { type: 'json' };
import incendiary from '../Config/weapons/incendiary.json' with { type: 'json' };
import jasyn from '../Config/weapons/jasyn.json' with { type: 'json' };
import jebe from '../Config/weapons/jebe.json' with { type: 'json' };
import kirpi from '../Config/weapons/kirpi.json' with { type: 'json' };
import lashyn from '../Config/weapons/lashyn.json' with { type: 'json' };
import molotov from '../Config/weapons/molotov.json' with { type: 'json' };
import naizagai from '../Config/weapons/naizagai.json' with { type: 'json' };
import nar from '../Config/weapons/nar.json' with { type: 'json' };
import qaban from '../Config/weapons/qaban.json' with { type: 'json' };
import qanjar from '../Config/weapons/qanjar.json' with { type: 'json' };
import qarlygash from '../Config/weapons/qarlygash.json' with { type: 'json' };
import qarsaq from '../Config/weapons/qarsaq.json' with { type: 'json' };
import qasqyr from '../Config/weapons/qasqyr.json' with { type: 'json' };
import qodas from '../Config/weapons/qodas.json' with { type: 'json' };
import resonator from '../Config/weapons/resonator.json' with { type: 'json' };
import saryshaian from '../Config/weapons/saryshaian.json' with { type: 'json' };
import shegirtke from '../Config/weapons/shegirtke.json' with { type: 'json' };
import smoke from '../Config/weapons/smoke.json' with { type: 'json' };
import sunqar from '../Config/weapons/sunqar.json' with { type: 'json' };
import susar from '../Config/weapons/susar.json' with { type: 'json' };
import tarlan from '../Config/weapons/tarlan.json' with { type: 'json' };
import tarpan from '../Config/weapons/tarpan.json' with { type: 'json' };
import torgai from '../Config/weapons/torgai.json' with { type: 'json' };
import tulki from '../Config/weapons/tulki.json' with { type: 'json' };

export type WeaponClass = 'pistol' | 'smg' | 'rifle' | 'sniper' | 'shotgun' | 'lmg' | 'taser' | 'melee' | 'utility' | 'objective';
export const SLOT = { PRIMARY: 1, SIDEARM: 2, MELEE: 3, UTILITY: 4, OBJECTIVE: 5 } as const;
export interface Spread { stand: number; crouch: number; move: number; air: number; land: number; ladder: number; shot: number; max: number; recover: number; scoped?: number; pellet?: number }
export interface GrenadeDef { fuse: number; /** When it goes off: after its time, when it lies still, or on the ground; a lure lies still for its `duration` and fires like a gun. */ trigger: 'time' | 'rest' | 'impact' | 'lure'; radius: number; duration: number; grow: number; fade: number }
export interface MeleeDef { slash: number; slashBack: number; stab: number; stabBack: number; slashInterval: number; stabInterval: number; slashRange: number; stabRange: number }
export interface SoundDef { body: number; size: number; bright: number; tail: number; mech: string; loud: number }
export interface FxDef { flash: number; case: 'pistol' | 'magnum' | 'rifle' | 'long' | 'shell' | 'none'; tracer: number; smoke: number }
export interface WeaponTimes { draw: number; reload: number; reloadEmpty: number; inspect: number; cycle?: number; shellStart?: number; shellEnd?: number; pin?: number; throw?: number; plant?: number }
export interface WeaponDef {
  /** Index in WEAPONS, used on the wire. */ n: number;
  id: string; name: string; title: Text3; type: Text3; info: Text3; class: WeaponClass; slot: 1 | 2 | 3 | 4 | 5; team: TeamId; price: number; max: number; killReward: number;
  mag: number; reserve: number; interval: number; auto: boolean; damage: number; headMul: number; stomachMul: number; legMul: number; armor: number; falloff: number; range: number; penetration: number; pellets: number;
  speed: number; speedScoped: number; zoom: readonly number[]; spread: Spread; recoil: { pattern: readonly (readonly [number, number, number])[]; recover: number; jitter: number };
  melee?: MeleeDef; grenade?: GrenadeDef; time: WeaponTimes; anim: AnimStyle; kick: Kick; sound: SoundDef; fx: FxDef;
}
/** Order matters: it is the id on the wire and in replays. Append only. */
const files = [qanjar, torgai, tulki, susar, aibalta, ara, saryshaian, tarlan, tarpan, qasqyr, sunqar, jebe, naizagai, ayu, bura, smoke, flash, he, molotov, incendiary, decoy, resonator, qarlygash, borsyq, shegirtke, bodene, qarsaq, qaban, kirpi, qodas, nar, burkit, lashyn, dauyl, jasyn];
export const WEAPONS: readonly WeaponDef[] = files.map((f, n) => { const o = f as unknown as Partial<WeaponDef> & { name: string }; return { ...(o as WeaponDef), n, max: o.max ?? 1, title: o.title ?? { kk: o.name, ru: o.name, en: o.name } }; });
const byId = new Map(WEAPONS.map((w) => [w.id, w]));
export function weapon(id: string): WeaponDef { const w = byId.get(id); if (!w) throw new Error(`Unknown weapon "${id}"`); return w; }
export const isWeapon = (id: string): boolean => byId.has(id);
export const isGun = (w: WeaponDef): boolean => w.slot <= 2;
/** Offset of shot number `i` from the aim point: up and left, degrees. Straight lines between the key points of the pattern. */
export function recoilAt(w: WeaponDef, i: number, out: [number, number]): [number, number] {
  const p = w.recoil.pattern, last = p[p.length - 1]!; if (i >= last[0]) { out[0] = last[1]; out[1] = last[2]; return out; }
  let k = 0; while (k < p.length - 2 && p[k + 1]![0] <= i) k++; const a = p[k]!, b = p[Math.min(p.length - 1, k + 1)]!, t = b[0] > a[0] ? Math.max(0, (i - a[0]) / (b[0] - a[0])) : 0, s = t * t * (3 - 2 * t) * 0.35 + t * 0.65;
  out[0] = a[1] + (b[1] - a[1]) * s; out[1] = a[2] + (b[2] - a[2]) * s; return out;
}
