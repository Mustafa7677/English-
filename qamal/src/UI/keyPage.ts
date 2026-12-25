/** The page on which the player chooses what every key does: a click on an action, then its new key or button of the mouse. */
import { actionOf, bind, fit, GROUPS, USUAL_KEYS, type Action, type Keys } from '../Input/keys.ts';
import { weapon } from '../Weapons/defs.ts';
import { button, calm, el } from './dom.ts';
import { keyName } from './keyNames.ts';
import { nameFor, say, type TextKey } from './text.ts';

/** These are called like the grenades they take in hand. */
const KINDS = ['he', 'flash', 'smoke', 'decoy'] as const;
const NAMES: Readonly<Record<Exclude<Action, (typeof KINDS)[number]>, TextKey>> = {
  fwd: 'keyFwd', back: 'keyBack', left: 'keyLeft', right: 'keyRight', jump: 'keyJump', duck: 'keyDuck', walk: 'keySlow', use: 'keyUse', fire: 'keyFire', aim: 'keyAim', reload: 'keyReload', inspect: 'keyInspect', drop: 'layGun', last: 'keyLast', hand: 'keyHand', gun: 'keyGun', pistol: 'keyPistol', blade: 'keyBlade', nade: 'keyNade', burn: 'keyBurn',
  mark: 'keyMark', words: 'keyWords', all: 'keyAll', own: 'keyOwn', ready: 'stallReady', rest: 'takeRest', stall: 'stall', kit: 'stallKit', again: 'stallAgain', table: 'keyTable',
};
/** What an action is called on the page. */
export const actionName = (a: Action): string => ((KINDS as readonly string[]).includes(a) ? nameFor(weapon(a)) : say(NAMES[a as keyof typeof NAMES]));
/** Milliseconds: whoever clicks twice by accident chooses no button of the mouse. */
const TWICE = 400;
/** The actions that have other keys now, apart from `a`. */
export const moved = (was: Keys, now: Keys, a: Action): Action[] => GROUPS.flatMap((g) => g.actions).filter((x) => x !== a && was[x].join() !== now[x].join());

export class KeyPage {
  private now: () => Keys; private change: (k: Keys) => void; private rows = new Map<Action, { root: HTMLButtonElement; caps: HTMLElement }>(); private hint = el('p', 'lead'); /** The action that waits for its key. */ private wait: Action | null = null; private since = 0;
  /** A button of the mouse or a key that was just chosen: what the browser still makes of it belongs to nobody. */ private held = -1; private key = '';
  constructor(now: () => Keys, change: (k: Keys) => void) { this.now = now; this.change = change; this.hint.setAttribute('role', 'status'); }

  open(): Node[] {
    this.stop(); this.rows.clear(); this.hint.textContent = say('keysHint'); const usual = button('row usual', () => { this.listen(null); this.take(USUAL_KEYS, null); }, say('keysUsual')); for (const [type, f] of this.ears) addEventListener(type, f as EventListener, true);
    const box = el('div', 'binds', ...GROUPS.map((g) => el('section', '', el('h3', '', say(g.id)), ...g.actions.map((a) => { const caps = el('span', 'caps'), root = button('bind', () => this.listen(this.wait === a ? null : a), el('span', '', actionName(a)), caps); root.dataset.action = a; this.rows.set(a, { root, caps }); this.paint(a); return root; })))); return [el('div', 'ahead', this.hint, usual), box, el('p', 'soft', say('keysCtrl'))];
  }
  /** The page is left. */
  stop(): void { this.wait = null; for (const [type, f] of this.ears) removeEventListener(type, f as EventListener, true); }

  private paint(a: Action): void { const { root, caps } = this.rows.get(a)!, on = this.wait === a; root.classList.toggle('on', on); caps.replaceChildren(...(on ? [el('em', '', say('keysPress'))] : this.now()[a].map((c) => el('kbd', '', keyName(c))))); }
  private listen(a: Action | null): void { const was = this.wait; this.wait = a; this.since = performance.now(); for (const x of [was, a]) if (x) this.paint(x); this.hint.textContent = a ? say('keysWait', actionName(a)) : say('keysHint'); }
  /** Other keys count from now on; what has changed besides `a` is shown. */
  private take(n: Keys, a: Action | null): void {
    const was = this.now(); this.change(n); for (const x of this.rows.keys()) this.paint(x); const more = a ? moved(was, n, a) : []; if (a) this.hint.textContent = [a, ...more].map((x) => say('keysNow', actionName(x), n[x].map((c) => keyName(c)).join(', '))).join('. ');
    for (const x of more) this.rows.get(x)!.root.animate(calm() ? [{ opacity: 0.4 }, { opacity: 1 }] : [{ background: 'rgba(240, 185, 58, .55)' }, { background: 'rgba(240, 185, 58, 0)' }], { duration: 1600, easing: 'ease-out' });
  }
  private choose(code: string): void { const a = this.wait!, n = this.now(); if (!fit(code)) { this.hint.textContent = say('keysNot', actionName(a)); return; } this.listen(null); if (actionOf(n, code) === a && n[a].length === 1) return; this.take(bind(n, a, code), a); }

  private readonly ears: readonly (readonly [string, (e: never) => void])[] = [
    ['keydown', (e: KeyboardEvent): void => { if (!this.wait) return; this.eat(e); if (e.repeat) return; if (e.code === 'Escape') this.listen(null); else { this.key = e.code; this.choose(e.code); } }],
    ['keyup', (e: KeyboardEvent): void => { if (e.code && e.code === this.key) { this.eat(e); this.key = ''; } }],
    ['pointerdown', (): void => { this.held = -1; }],
    ['mousedown', (e: MouseEvent): void => { if (!this.wait) return; if (!e.button && !this.rows.get(this.wait)!.root.contains(e.target as Node)) { this.listen(null); return; } this.eat(e); this.held = e.button; if (performance.now() - this.since > TWICE) this.choose(`Mouse${e.button}`); }],
    ...(['mouseup', 'click', 'auxclick'] as const).map((t) => [t, (e: MouseEvent): void => { if (e.button === this.held && e.detail !== 0) this.eat(e); }] as const),
    ['contextmenu', (e: MouseEvent): void => e.preventDefault()],
  ];
  private eat(e: Event): void { e.preventDefault(); e.stopImmediatePropagation(); }
}
