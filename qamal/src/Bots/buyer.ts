/**
 * What bots do with their money in the mode with the bomb. A side agrees on what kind of round it will be and on who gets the
 * long rifle; then everybody buys their own things, one after the other, and whoever has too much helps those who have too little.
 */
import { MONEY } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { planOf, RIFLE, type Plan } from '../Game/economy.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import { basket, pocketsOf, type Ware } from '../Game/shop.ts';
import type { Siege } from '../Game/siege.ts';
import { weapon } from '../Weapons/defs.ts';
import type { Skill } from './brain.ts';

/** What a side has agreed on for one round. */
export interface Purse { key: string; plan: Plan; /** Who may have the long rifle. */ sniper: Fighter | null; /** Who has been given a gun by others. */ readonly given: Set<Fighter> }
const PURSES = new WeakMap<Siege, Purse[]>();
const mainOf = (f: Fighter): string | null => f.arms.items.find((x) => x.w.slot === 1)?.w.id ?? null;
/** A gun that costs so much is worth keeping, and armor above this. */
const WORTH = 1800, GOOD = 60, LONG = 'naizagai';
/** How often a side that could have a long rifle wants one. */
const SNIPER = 0.85;

/** The plan of a side for this round, made with the money that everybody has at its beginning. */
export function purseOf(m: Match, team: number): Purse {
  const s = m.siege!, key = `${s.match} ${s.round}`; let l = PURSES.get(s); if (!l) PURSES.set(s, (l = [])); const old = l[team]; if (old?.key === key) return old;
  const mine = m.all.filter((f) => f.team === team && f.dead <= 0), rng = new Rng(m.rng.int(1, 1e9)), plan = planOf({ side: team, means: mine.map((f) => ({ money: f.money, gun: weaponPrice(mainOf(f)) >= WORTH, vest: f.armor >= GOOD })), losses: s.losses[team - 1]!, first: s.fresh, last: s.final, daring: rng.next() });
  const bots = mine.filter((f) => f.kind === 'bot'), rich = bots.filter((f) => mainOf(f) === LONG || f.money >= weapon(LONG).price + (f.armor >= GOOD ? 0 : MONEY.vest)).sort((a, b) => Number(b === old?.sniper || mainOf(b) === LONG) - Number(a === old?.sniper || mainOf(a) === LONG) || b.money - a.money), taken = mine.some((f) => f.kind !== 'bot' && mainOf(f) === LONG);
  const p: Purse = { key, plan, sniper: (plan === 'full' || plan === 'last') && !taken && rng.chance(SNIPER) ? rich[0] ?? null : null, given: new Set() }; l[team] = p; if (m.decides) s.plans[team - 1] = plan; return p;
}
const weaponPrice = (id: string | null): number => (id ? weapon(id).price : 0);

/** Seconds until somebody has made up their mind, and between two things that they take. */
const FIRST = [0.8, 4.5] as const, NEXT = [0.25, 0.6] as const;
/** With so many seconds left whoever is rich looks after the others; that much money they keep beside it, more when it is for a bot. */
const LATE = 6.5, SPARE = 600, MORE = 2200;

export class Buyer {
  private f: Fighter; private m: Match; private rng: Rng; private key = ''; private list: Ware[] | null = null; private next = 0; private n: number;
  constructor(f: Fighter, m: Match, rng: Rng) { this.f = f; this.m = m; this.rng = rng; this.n = rng.int(0, 99); }
  /** Call in every tick. */
  step(skill: Skill, t: number): void {
    const { m, f } = this, s = m.siege; if (!s || s.stage !== 'ready' || f.dead > 0 || !s.sells(f)) return; const key = `${s.match} ${s.round}`; if (key !== this.key) { this.key = key; this.list = null; this.next = t + this.rng.range(...FIRST); purseOf(m, f.team); } if (t < this.next) return;
    if (!this.list) { const p = purseOf(m, f.team), sure = this.rng.chance(0.55 + 0.45 * skill.wits), plan: Plan = !sure && p.plan === 'eco' ? 'force' : p.plan; if (this.rng.chance(0.3)) this.n = this.rng.int(0, 99); this.list = basket(pocketsOf(f), plan, { sniper: p.sniper === f, n: this.n }); }
    const id = this.list.shift(); if (id) { m.buy(f, id); this.next = t + this.rng.range(...NEXT); return; } this.next = t + 0.5; if (s.left < LATE && s.left > 0.8) this.help();
  }
  /** Buys a gun for somebody who has none and cannot pay for one, people first. */
  private help(): void {
    const { m, f } = this, p = purseOf(m, f.team), id = RIFLE[f.team]!, { price } = weapon(id); if (p.plan === 'eco' || p.plan === 'pistol' || f.money < price + SPARE) return;
    const o = m.all.filter((x) => x !== f && x.team === f.team && x.dead <= 0 && !p.given.has(x) && !mainOf(x) && x.money < price).sort((a, b) => Number(a.kind === 'bot') - Number(b.kind === 'bot') || a.money - b.money)[0]; if (!o || (o.kind === 'bot' && f.money < price + MORE)) return; if (m.gift(f, o, id)) p.given.add(o);
  }
}
