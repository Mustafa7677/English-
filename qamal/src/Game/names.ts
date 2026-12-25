/** Names of people: those that bots take, and what a player may write. */
import type { Rng } from '../Engine/random.ts';
import type { Rules } from './match.ts';
import { seatsOf } from './terms.ts';

export const BOT_NAMES = ['Алтай', 'Барыс', 'Ертіс', 'Жорға', 'Көкбөрі', 'Қыран', 'Мерген', 'Найзағай', 'Отырар', 'Сайгүлік', 'Сарыарқа', 'Тұлпар', 'Ұлытау', 'Шапқын', 'Шоқан', 'Тайбурыл'];
/** The bots of a match: those on the side of the player, or everybody where there are no sides, and those on the other one. */
export interface Cast { mates: string[]; rivals: string[] }
/** Who will play, before the town is there. */
export function castOf(rules: Rules, r: Rng): Cast { const { mode, bots } = rules, side = mode === 'bomb' ? seatsOf(rules) : 0, mates = mode === 'bomb' ? side - 1 : mode === 'teams' ? Math.floor(bots / 2) : mode === 'together' ? 0 : bots, rivals = mode === 'bomb' ? side : mode === 'teams' || mode === 'together' ? bots - mates : 0, l = r.shuffle([...BOT_NAMES]); return { mates: l.slice(0, mates), rivals: l.slice(mates, mates + rivals) }; }
/** Most letters of a name. */
export const NAME = 16;
/** One line without gaps at its ends. */
export const tidy = (s: string): string => [...s.replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, NAME).join('').trim();
