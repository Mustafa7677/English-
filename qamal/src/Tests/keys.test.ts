import { describe, expect, it } from 'vitest';
import { B } from '../Input/buttons.ts';
import { Controls } from '../Input/controls.ts';
import { actionOf, ACTIONS, bind, fit, GROUPS, mendKeys, USUAL_KEYS, type Action, type Keys } from '../Input/keys.ts';
import { DEFAULTS, repair } from '../Client/settings.ts';
import { KIND } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { keyName, keyOf, keysOf, setKeys, told } from '../UI/keyNames.ts';
import { setLanguage, TEXT, type TextKey } from '../UI/text.ts';

/** Every key belongs to one action at most, and every action has a key. */
const sound = (k: Keys): void => { const all = ACTIONS.flatMap((a) => k[a]); expect(new Set(all).size, all.join()).toBe(all.length); for (const a of ACTIONS) { expect(k[a].length, a).toBeGreaterThan(0); for (const c of k[a]) expect(fit(c), c).toBe(true); } };

describe('the usual keys', () => {
  it('give every action a key of its own', () => { sound(USUAL_KEYS); });
  it('are those that players of such games know', () => {
    for (const [a, code] of [['fwd', 'KeyW'], ['left', 'KeyA'], ['jump', 'Space'], ['duck', 'KeyC'], ['walk', 'ShiftLeft'], ['fire', 'Mouse0'], ['aim', 'Mouse2'], ['reload', 'KeyR'], ['use', 'KeyE'], ['drop', 'KeyG'], ['last', 'KeyQ'], ['stall', 'KeyB'], ['table', 'Tab'], ['mark', 'KeyZ'], ['words', 'KeyX'], ['all', 'KeyY'], ['own', 'KeyU'], ['hand', 'KeyH']] as const) expect(USUAL_KEYS[a][0], a).toBe(code);
  });
  it('stand on the page in groups, each once', () => { const all = GROUPS.flatMap((g) => g.actions); expect([...all].sort()).toEqual([...ACTIONS].sort()); expect(new Set(all).size).toBe(all.length); });
});

describe('another key', () => {
  it('takes the place of all the old ones', () => { const k = bind(USUAL_KEYS, 'fwd', 'KeyI'); expect(k.fwd).toEqual(['KeyI']); sound(k); expect(actionOf(k, 'KeyW')).toBeNull(); expect(actionOf(k, 'KeyI')).toBe('fwd'); expect(USUAL_KEYS.fwd[0], 'the usual ones stay as they are').toBe('KeyW'); });
  it('that has done something else before changes places with the old one', () => { const k = bind(USUAL_KEYS, 'reload', 'KeyF'); expect(k.reload).toEqual(['KeyF']); expect(k.inspect).toEqual(['KeyR']); sound(k); });
  it('leaves the other action its second key', () => { const k = bind(USUAL_KEYS, 'reload', 'KeyC'); expect(k.reload).toEqual(['KeyC']); expect(k.duck).toEqual(USUAL_KEYS.duck.filter((c) => c !== 'KeyC')); expect(actionOf(k, 'KeyR')).toBeNull(); sound(k); });
  it('may be a button of the mouse', () => { const k = bind(USUAL_KEYS, 'jump', 'Mouse3'); expect(actionOf(k, 'Mouse3')).toBe('jump'); sound(k); });
  it('that does it already changes nothing but that it is the only one', () => { const k = bind(USUAL_KEYS, 'fwd', 'ArrowUp'); expect(k.fwd).toEqual(['ArrowUp']); sound(k); });
  it('is not one that belongs to the browser or to the pause', () => { for (const c of ['Escape', 'MetaLeft', 'MetaRight', 'F5', 'F11', 'F12', 'ContextMenu', 'BrowserBack', '', 'KeyÄ', 'Mouse9', '<b>']) { expect(fit(c), c).toBe(false); expect(bind(USUAL_KEYS, 'jump', c)).toEqual(USUAL_KEYS); } });
  it('leaves everything in order however often one changes them', () => { let k: Keys = USUAL_KEYS; const codes = ACTIONS.flatMap((a) => USUAL_KEYS[a]), all = [...codes, 'KeyI', 'KeyO', 'KeyP', 'Mouse4', 'F2']; for (let i = 0; i < 600; i++) { k = bind(k, ACTIONS[(i * 7) % ACTIONS.length]!, all[(i * 13 + (i >> 3)) % all.length]!); sound(k); } });
});

describe('keys that were kept', () => {
  it('come back as they were', () => { const k = bind(bind(USUAL_KEYS, 'fwd', 'KeyI'), 'reload', 'KeyF'); expect(mendKeys(JSON.parse(JSON.stringify(k)))).toEqual(k); });
  it('are the usual ones if there is nothing or only nonsense', () => { for (const raw of [undefined, null, 7, 'x', [], {}, { fwd: 'KeyI' }, { fwd: [7, null] }, { fwd: [] }, { fwd: ['Escape'] }]) expect(mendKeys(raw), JSON.stringify(raw)).toEqual(USUAL_KEYS); });
  it('never do two things, also when a later game brings new actions', () => { const k = mendKeys({ fwd: ['KeyH'], back: ['KeyH', 'KeyM'], jump: ['KeyZ', 'KeyZ', 'KeyJ', 'KeyK'] }); sound(k); expect(k.fwd).toEqual(['KeyH']); expect(k.back).toEqual(['KeyM']); expect(k.jump).toEqual(['KeyZ', 'KeyJ']); expect(k.hand[0]).not.toBe('KeyH'); expect(k.mark).toEqual(['Mouse1']); });
  it('are part of the settings', () => { expect(DEFAULTS.keys).toEqual(USUAL_KEYS); expect(repair({ keys: { reload: ['KeyT'] } }).keys.reload).toEqual(['KeyT']); expect(repair(null).keys).toEqual(USUAL_KEYS); });
});

describe('controls with other keys', () => {
  it('do what the keys mean now', () => {
    const c = new Controls(); c.keys = bind(bind(USUAL_KEYS, 'fwd', 'KeyI'), 'fire', 'KeyP'); expect(c.down('KeyW')).toBe(false); expect(c.down('KeyI')).toBe(true); expect(c.take().buttons).toBe(B.FWD); c.up('KeyI'); c.down('KeyP'); expect(c.take().pressed).toBe(B.FIRE); c.up('KeyP'); expect(c.take().buttons).toBe(0);
  });
  it('take weapons in hand with other keys', () => { const c = new Controls(), smoke = KIND + weapon('smoke').n; c.keys = bind(bind(USUAL_KEYS, 'pistol', 'KeyT'), 'smoke', 'KeyV'); c.slots = [1, 2, 3, smoke]; c.lastSlot = 3; expect(c.down('KeyT')).toBe(true); expect(c.take().select).toBe(2); expect(c.down('Digit2')).toBe(false); expect(c.take().select).toBeNull(); c.down('KeyV'); expect(c.take().select).toBe(smoke); c.keys = bind(c.keys, 'last', 'CapsLock'); c.down('CapsLock'); expect(c.take().select).toBe(3); });
  it('leave alone what belongs to the display', () => { const c = new Controls(); for (const code of ['Tab', 'KeyB', 'KeyX', 'F3', 'Enter', 'KeyH']) expect(c.down(code), code).toBe(false); expect(c.take()).toEqual({ buttons: 0, pressed: 0, select: null }); });
  it('let go of everything when the keys change', () => { const c = new Controls(); c.down('KeyW'); c.keys = bind(USUAL_KEYS, 'fwd', 'KeyI'); expect(c.take().buttons).toBe(0); });
});

describe('how keys are called', () => {
  it('by what stands on them', () => { setLanguage('kk'); for (const [code, name] of [['KeyW', 'W'], ['Digit4', '4'], ['Numpad4', 'Num 4'], ['F3', 'F3'], ['ArrowUp', '↑'], ['ShiftLeft', 'Shift'], ['ControlLeft', 'Ctrl'], ['Tab', 'Tab'], ['Enter', 'Enter'], ['Space', 'Бос орын'], ['BracketLeft', '['], ['Comma', ','], ['Backquote', '`'], ['NumpadAdd', 'Num +'], ['CapsLock', 'Caps Lock'], ['PageUp', 'Page Up'], ['Mouse3', 'Тінтуір 4']] as const) expect(keyName(code), code).toBe(name); setLanguage('en'); expect(keyName('Space')).toBe('Space'); expect(keyName('Mouse3')).toBe('Mouse 4'); setLanguage('kk'); });
  it('all of them have a name', () => { for (const a of ACTIONS) for (const c of USUAL_KEYS[a]) { expect(keyName(c).length, c).toBeGreaterThan(0); expect(keyName(c), c).not.toMatch(/undefined|Key[A-Z]|Digit/); } });
  it('and hints name those that the player has chosen', () => { const all: Action[] = ['use', 'stall']; expect(all.map(keyOf)).toEqual(['E', 'B']); setKeys(bind(USUAL_KEYS, 'use', 'KeyT')); expect(all.map(keyOf)).toEqual(['T', 'B']); expect(keysOf('duck')).toBe('C, Ctrl'); setKeys(USUAL_KEYS); expect(keyOf('use')).toBe('E'); });
  it('in whole sentences', () => {
    setLanguage('kk'); expect(told('siegeHint')).toBe('B — сатып алу, G — қару тастау, Z — белгі, X — сөздер, Tab — есеп кестесі'); expect(told('takeHint', 'TARLAN')).toBe('E — алу: TARLAN'); expect(told('keyThrow')).toMatch(/^Сол жақ батырма .*, оң жақ батырма /); setKeys(bind(bind(USUAL_KEYS, 'use', 'Space'), 'aim', 'KeyT')); expect(told('plantHint')).toBe('Бомбаны қою үшін бос орын басып тұрыңыз'); expect(told('takeHint', 'TARLAN')).toBe('Бос орын — алу: TARLAN'); expect(told('keyThrow')).toMatch(/^Сол жақ батырма .*, T /); setKeys(USUAL_KEYS);
  });
  it('and no hint forgets one', () => { const hints = (Object.keys(TEXT) as TextKey[]).filter((k) => /Hint$|^keyThrow$/.test(k)); expect(hints.length).toBeGreaterThan(6); for (const l of ['kk', 'ru', 'en'] as const) { setLanguage(l); for (const k of hints) { const s = told(k, 'TARLAN'); expect(s, k).not.toMatch(/\{\d\}|undefined| {2}|^ /); if (TEXT[k][l].includes('{0}')) expect(s, `${l} ${k}`).not.toMatch(/^—|, —/); } } setLanguage('kk'); });
});
