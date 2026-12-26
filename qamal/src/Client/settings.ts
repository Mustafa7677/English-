/** What the player may change, how it is kept between visits, and a first guess for the machine. */
import { LADDER } from '../Game/kit.ts';
import { MODES, type Mode, type Rules } from '../Game/match.ts';
import { tidy } from '../Game/names.ts';
import { TERMS, type Kind } from '../Game/terms.ts';
import { mendLoadout, USUAL, type Loadout } from '../Game/shop.ts';
import { mendKeys, USUAL_KEYS, type Keys } from '../Input/keys.ts';
import { mend, PLAIN, type Layout } from '../Input/layout.ts';
import { MAP_IDS } from '../Maps/registry.ts';
import { isCode } from '../Net/link.ts';
import type { PictureName, QualityName } from '../Rendering/renderer.ts';
import { clamp } from '../Physics/vec.ts';
import { mendCross, USUAL_CROSS, type Cross } from '../UI/crossMath.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';

export type Language = 'kk' | 'ru' | 'en';
/** What one can play alone: a match against bots, with the bomb in one of three kinds, or practice with targets. */
export type Play = Mode | Exclude<Kind, 'match'> | 'practice';
export type Length = 'full' | 'short';
export interface Settings {
  /** Counts the times when the game got something that everybody should see first; older settings then begin with it, once. */ era: number;
  language: Language; quality: QualityName | 'auto'; brightness: number; /** Shows pictures per second. */ rate: boolean;
  sensitivity: number; /** Share of it that is left behind a scope. */ scoped: number; invertY: boolean; cross: Cross; /** The hand that holds the weapon. */ hand: 'right' | 'left'; /** The weapon swings less. */ calm: boolean; /** The small map turns with the view. */ turns: boolean; /** The time of the bomb is shown in digits. */ digits: boolean; /** Which key does what. */ keys: Keys; /** Where the buttons for fingers are. */ pad: Layout;
  /** Loudness 0..1. */ master: number; effects: number; ambience: number; /** The tune of the menu. */ music: number; /** The voice that tells what happens in a round. */ voice: number;
  /** Weapons taken from the rack. */ primary: string; sidearm: string; /** What stands in the stall in rounds with the bomb. */ loadout: Loadout;
  /** The town. */ map: string;
  /** The match that was chosen last: how it is played, how many bots, how strong they are. */ mode: Play; bots: number; level: number; /** The same for the room that was opened last. */ roomMode: Exclude<Play, 'practice'>; roomBots: number; /** Bots take the places in a room that no friend takes. */ roomFill: boolean; /** How many rounds win the competitive match: 13, or 6 when it is short. */ length: Length; /** With the bomb weapons hurt the own side too. */ friendly: boolean; /** How others call the player. */ name: string; /** Kept from the last time somebody signed in, or empty. */ ticket: string;
}
export const DEFAULTS: Readonly<Settings> = { era: 2, language: 'kk', quality: 'auto', brightness: 1, rate: false, sensitivity: 2, scoped: 1, invertY: false, cross: USUAL_CROSS, hand: 'right', calm: false, turns: true, digits: true, keys: USUAL_KEYS, pad: PLAIN, master: 0.8, effects: 1, ambience: 0.7, music: 0.5, voice: 0.8, primary: 'qasqyr', sidearm: 'tulki', loadout: USUAL, map: 'sarai', mode: 'bomb', bots: 6, level: 0, roomMode: 'bomb', roomBots: 4, roomFill: true, length: 'full', friendly: true, name: '', ticket: '' };
/** Lowest and highest value of each number, and which of them are counted. */
export const RANGE = { brightness: [0.6, 1.6], sensitivity: [0.2, 8], scoped: [0.3, 2], master: [0, 1], effects: [0, 1], ambience: [0, 1], music: [0, 1], voice: [0, 1], bots: [1, 9], level: [0, 3], roomBots: [1, 9] } as const;
export const LANGUAGES: Record<Language, string> = { kk: 'Қазақша', ru: 'Русский', en: 'English' };
const WHOLE: readonly string[] = ['bots', 'level', 'roomBots'];
const ROOMY: readonly unknown[] = [...MODES, 'light', 'pairs'] satisfies Settings['roomMode'][];
const QUALITIES: readonly string[] = ['auto', 'low', 'medium', 'high', 'ultra'];

/** Makes valid settings of whatever was stored. */
export function repair(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>, s: Settings = { ...DEFAULTS, cross: mendCross(r.cross), keys: mendKeys(r.keys), pad: mend(r.pad), loadout: mendLoadout(r.loadout) };
  for (const k of Object.keys(RANGE) as (keyof typeof RANGE)[]) { const v = r[k]; if (typeof v === 'number' && Number.isFinite(v)) s[k] = clamp(WHOLE.includes(k) ? Math.round(v) : v, RANGE[k][0], RANGE[k][1]); }
  if (typeof r.language === 'string' && r.language in LANGUAGES) s.language = r.language as Language; if (typeof r.quality === 'string' && QUALITIES.includes(r.quality)) s.quality = r.quality as Settings['quality']; if (r.length === 'full' || r.length === 'short') s.length = r.length; if (r.hand === 'left' || r.hand === 'right') s.hand = r.hand; for (const k of ['invertY', 'rate', 'friendly', 'calm', 'turns', 'digits', 'roomFill'] as const) if (typeof r[k] === 'boolean') s[k] = r[k]; if (r.roomBots === 0) { /* so it was said before there was a switch */ s.roomBots = DEFAULTS.roomBots; if (typeof r.roomFill !== 'boolean') s.roomFill = false; } if (MAP_IDS.includes(r.map as string)) s.map = r.map as string; if (r.era === s.era) { if (r.mode === 'practice' || (ROOMY.includes(r.mode) && r.mode !== 'together')) s.mode = r.mode as Play; if (ROOMY.includes(r.roomMode)) s.roomMode = r.roomMode as Settings['roomMode']; } if (typeof r.name === 'string') s.name = tidy(r.name); if (typeof r.ticket === 'string' && /^[0-9a-f]{64}$/.test(r.ticket)) s.ticket = r.ticket;
  const fits = (id: unknown, slot: number): id is string => typeof id === 'string' && isWeapon(id) && weapon(id).slot === slot; if (fits(r.primary, 1)) s.primary = r.primary; if (fits(r.sidearm, 2)) s.sidearm = r.sidearm; return s;
}

/** Falls that win a round; with the bomb: rounds that win the match; in a race all weapons. */
const GOAL: Record<Mode, number> = { free: 20, teams: 40, together: 40, bomb: 13, race: LADDER.length, snipers: 15 }, SHORT = 6;
/** Which kind of a match with the bomb it is; null without the bomb. */
export const kindFor = (p: Play): Kind | null => (p === 'bomb' ? 'match' : p === 'light' || p === 'pairs' ? p : null);
/** What was chosen when a match has these rules. */
export const playOf = (r: Pick<Rules, 'mode' | 'kind'>): Settings['roomMode'] => r.kind ?? r.mode;
export const goalOf = (p: Exclude<Play, 'practice'>, s: Pick<Settings, 'length'>): number => (p === 'light' || p === 'pairs' ? TERMS[p].goal : p === 'bomb' && s.length === 'short' ? SHORT : GOAL[p]);
/** How a match is played that begins now, alone or in a room; null for practice. With the bomb whoever is missing is a bot, and in a light match nobody hurts the own side. In a room there may be no bots at all, unless they are the enemy. */
export function rulesOf(s: Settings, room: boolean): Rules | null {
  const play = room ? s.roomMode : s.mode; if (play === 'practice') return null; const goal = goalOf(play, s), { level } = s, none = room && !s.roomFill && play !== 'together';
  if (play !== 'bomb' && play !== 'light' && play !== 'pairs') return { mode: play, bots: none ? 0 : room ? s.roomBots : s.bots, level, goal };
  return { mode: 'bomb', ...(play !== 'bomb' && { kind: play }), bots: none ? 0 : TERMS[kindFor(play)!].seats - 1, level, goal, warm: true, ...(s.friendly && play !== 'light' && { friendly: true }) };
}

/** Keeps the settings in the browser. Some pages may not store anything; then they last until the page is closed. */
export class Memory {
  private box: () => Pick<Storage, 'getItem' | 'setItem'>; private key = 'qamal.settings';
  constructor(box: () => Pick<Storage, 'getItem' | 'setItem'>) { this.box = box; }
  load(): Settings { try { return repair(JSON.parse(this.box().getItem(this.key) ?? 'null')); } catch { return repair(null); } }
  save(s: Settings): void { try { this.box().setItem(this.key, JSON.stringify(s)); } catch { /* nothing to be done */ } }
}

/** Remembers the room that one is in as long as the browser's page is there, so that one finds back after it was loaded anew. */
export class Way {
  private box: () => Pick<Storage, 'getItem' | 'setItem'>; private key = 'qamal.room';
  constructor(box: () => Pick<Storage, 'getItem' | 'setItem'>) { this.box = box; }
  /** `mine`: this page has opened the room. */
  keep(code: string, mine: boolean): void { try { this.box().setItem(this.key, code && JSON.stringify([code, mine])); } catch { /* nothing to be done */ } }
  last(): { code: string; mine: boolean } | null { try { const [code, mine] = JSON.parse(this.box().getItem(this.key) || '[]') as unknown[]; return typeof code === 'string' && isCode(code) ? { code, mine: mine === true } : null; } catch { return null; } }
}

export interface Machine { /** Name of the graphics card as far as the browser tells it. */ gpu: string; /** Played with fingers. */ touch: boolean; cores: number }
/** Picture quality to begin with. Fewer pixels are drawn later if it was too much. */
export function guessQuality(m: Machine): QualityName {
  if (/swiftshader|llvmpipe|software|basic render/i.test(m.gpu)) return 'low'; if (m.touch) return 'low';
  return m.cores >= 6 && /nvidia|geforce|quadro|radeon (rx|pro)|apple|\barc\b/i.test(m.gpu) ? 'high' : 'medium';
}
const STAIRS: readonly PictureName[] = ['low', 'light', 'lightest'];
/** What is drawn instead of `q` once the game has died with it, `ease` steps lighter: first the simplest that one may choose, then what is below that. */
export const eased = (q: PictureName, ease: number): PictureName => (ease ? STAIRS[Math.min(STAIRS.length - 1, STAIRS.indexOf(q) + ease)]! : q);
