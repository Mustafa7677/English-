/** Only in practice: the way that a grenade would take is drawn into the picture, and the way of the last one stays for a while. */
import type { Client } from '../Client/client.ts';
import type { Airborne } from '../Game/airborne.ts';
import type { V3 } from '../Physics/vec.ts';
import type { WeaponDef } from '../Weapons/defs.ts';
import { wayOf, type Launch } from '../Weapons/lob.ts';
import { cutBy, ringAt, strokes } from './arcMath.ts';
import { glass } from './glass.ts';

/** Seconds for which the way of the last throw is seen. */
const STAY = 7;
/** Share of the time that working out the ways may take, and the ring around a place that nothing fills, HU. */
const SHARE = 0.1, MARK = 14;

/** One way: what is seen of it and what is not, the places where it strikes something, and the ring at its end. */
interface Drawn { open: V3[][]; hidden: V3[][]; hops: V3[]; ring: V3[] }
const PATHS = ['under', 'far', 'near', 'ring', 'hops'] as const, NONE: Drawn = { open: [], hidden: [], hops: [], ring: [] };

export class ArcView {
  readonly root: SVGSVGElement; private lines: Record<'plan' | 'flown', Record<(typeof PATHS)[number], SVGPathElement>>; private plan = NONE; private flown = NONE; private from: { w: WeaponDef; from: Launch } | null = null; private left = 0; private next = 0; private air: Airborne | null = null; private last = 0;
  constructor() {
    const box = document.createElement('div'), part = (k: string): string => `<g class="${k}">${PATHS.map((p) => `<path class="${p}"/>`).join('')}</g>`; box.innerHTML = `<svg class="arc" aria-hidden="true">${part('flown')}${part('plan')}</svg>`; this.root = box.firstElementChild as SVGSVGElement;
    const of = (k: string): Record<(typeof PATHS)[number], SVGPathElement> => Object.fromEntries(PATHS.map((p) => [p, this.root.querySelector(`.${k} .${p}`)!])) as never; this.lines = { plan: of('plan'), flown: of('flown') }; this.root.style.display = 'none';
  }
  clear(): void { this.plan = this.flown = NONE; this.from = null; this.left = 0; }

  /** Call once per picture. */
  frame(c: Client, dt: number): void {
    const g = c.practice, { air } = g; if (air !== this.air) { this.air = air; this.last = 0; this.clear(); } const thrown = air.shells.filter((s) => s.n > this.last).at(-1); if (thrown) this.last = thrown.n;
    // the air of the town is the same one in a match, but there nobody is told
    if (c.game !== g) { if (this.from || this.plan !== NONE) this.clear(); this.show(false); return; } if (thrown) { this.from = { w: thrown.w, from: thrown.from }; this.left = STAY; this.next = 0; } this.left = Math.max(0, this.left - dt); if (!this.left) this.from = null;
    const { plan } = g, on = !!plan || !!this.from; this.show(on); if (!on) { this.plan = this.flown = NONE; return; }
    const { cam } = c.first, t = performance.now(); if (t >= this.next || (plan && this.plan === NONE)) { this.plan = plan ? this.work(c, plan) : NONE; this.flown = this.from ? this.work(c, this.from) : NONE; const now = performance.now(); this.next = now + (now - t) / SHARE; } else if (!plan) this.plan = NONE;
    for (const k of ['plan', 'flown'] as const) this.draw(this.lines[k], this[k], cam, c.g.aspect); this.root.style.setProperty('--left', String(Math.min(1, this.left)));
  }
  private show(on: boolean): void { const s = on ? '' : 'none'; if (this.root.style.display !== s) this.root.style.display = s; }
  private work(c: Client, { w, from }: { w: WeaponDef; from: Launch }): Drawn { const { world } = c.practice, { cam } = c.first, d = w.grenade!, way = wayOf(from, world, d), eye = { x: cam.x, y: cam.y, z: cam.z }; return { ...cutBy(way.points, way.points.map((p) => world.visible(eye, p))), hops: way.hops, ring: ringAt(way.end, d.trigger === 'rest' || d.trigger === 'impact' ? d.radius : MARK) }; }
  private draw(l: Record<(typeof PATHS)[number], SVGPathElement>, o: Drawn, cam: Client['first']['cam'], aspect: number): void {
    const { w, h } = glass, way = (all: readonly V3[][]): string => all.flatMap((p) => strokes(cam, aspect, p)).map((s) => `M${s.map(([x, y]) => `${(x * w).toFixed(1)} ${(y * h).toFixed(1)}`).join('L')}`).join(''), line = way(o.open), dot = (p: V3): string => { const s = strokes(cam, aspect, [p, { ...p, z: p.z + 0.01 }])[0]?.[0]; return s ? `M${(s[0] * w).toFixed(1)} ${(s[1] * h).toFixed(1)}h0` : ''; };
    l.under.setAttribute('d', line); l.near.setAttribute('d', line); l.far.setAttribute('d', way(o.hidden)); l.ring.setAttribute('d', way(o.ring.length ? [o.ring] : [])); l.hops.setAttribute('d', o.hops.map(dot).join(''));
  }
}
