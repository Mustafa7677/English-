/** Moves the first-person arms: every event of the weapon logic starts the motion that belongs to it. */
import { BOMB } from '../Config/index.ts';
import { fromBelow, type ArmsEvent, type ArmsState } from '../Weapons/arms.ts';
import { isGun } from '../Weapons/defs.ts';
import { boltCycleClip, defuseClip, drawClip, heldClip, inspectClip, pinClip, plantClip, pumpClip, reloadClip, shellEnd, shellInsert, shellStart, slashClip, stabClip, throwClip, type Clip } from './clips.ts';
import { twoHands, ViewModel } from './viewmodel.ts';

/** They have a rag to light, not a pin to pull. */
const BOTTLES = ['molotov'];

export class Handling {
  readonly vm = new ViewModel(); private fromEmpty = false; private looking = false;
  on(e: ArmsEvent, s: ArmsState): void {
    const vm = this.vm, w = e.w, looked = this.looking; if (e.type !== 'zoom' && e.type !== 'dry' && e.type !== 'strike' && e.type !== 'toss') this.looking = e.type === 'inspect';
    switch (e.type) {
      case 'draw': { const none = isGun(w) && s.items[s.active]!.mag === 0; vm.setWeapon(w.id, drawClip(w.anim, e.dur, twoHands(w.id))); vm.auto = w.time.cycle === undefined; vm.locked = vm.empty = none; vm.onDone = this.rest; return; }
      case 'fire': if (vm.clip.gun.length > 1) this.rest(0.08); vm.empty = e.last; vm.shot(w.kick, w.interval, e.last); return;
      case 'cycle': this.run(w.anim.reload === 'shells' ? pumpClip(w.id, e.dur) : boltCycleClip(w.id, e.dur), 0.1); return;
      case 'reload': this.run(reloadClip(w.id, w.anim, e.dur, e.empty), 0.12, this.loaded); return;
      case 'shellStart': this.fromEmpty = s.items[s.active]!.mag === 0; this.run(shellStart(e.dur), 0.1, null); return;
      case 'shell': this.run(shellInsert(e.dur), 0.06, null); return;
      case 'shellEnd': this.run(shellEnd(w.id, e.dur, this.fromEmpty), 0.08, this.loaded); return;
      case 'break': this.loaded(0.16); return;
      case 'swing': this.run(e.stab ? stabClip(e.dur) : slashClip(e.dur, e.n), 0.06); return;
      case 'pin': { const b = BOTTLES.includes(w.id); this.run(pinClip(e.dur, b), 0.1, () => vm.play(heldClip(b), 0.1, true)); return; }
      case 'throw': this.run(throwClip(e.dur, fromBelow(e.power)), 0.06, null); return;
      case 'inspect': this.run(inspectClip(w.anim, e.dur), 0.14); return;
      case 'zoom': if (looked && e.level) this.rest(0.12); return;
      default:
    }
  }
  /** The bomb or the tools for it are in the hands, until a weapon is drawn. */
  work(what: 'plant' | 'defuse'): void { const { vm } = this; vm.onDone = null; this.looking = false; if (what === 'plant') vm.setWeapon('resonator', plantClip(BOMB.plant)); else vm.setWeapon('kit', defuseClip(BOMB.defuse)); }
  private run(c: Clip, blend: number, then: ((blend?: number) => void) | null = this.rest): void { this.vm.play(c, blend); this.vm.onDone = then && ((): void => then()); }
  private readonly rest = (blend = 0.16): void => { this.vm.onDone = null; this.vm.idle(blend); };
  private readonly loaded = (blend = 0.16): void => { this.vm.locked = this.vm.empty = false; this.rest(blend); };
}
