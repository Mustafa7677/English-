/** What the two sides wear. Their colours lie on opposite sides of the circle, so that one can tell them apart from afar and in the shade. */
import type { RGB } from './meshKit.ts';

export type Look = 'att' | 'def';
/** Coat, sleeves, trousers and boots, gloves and the pads on them. */
export const WEAR: Readonly<Record<Look, Readonly<Record<'coat' | 'sleeve' | 'legs' | 'boot' | 'glove' | 'pad', RGB>>>> = {
  att: { coat: [0.56, 0.08, 0.055], sleeve: [0.95, 0.62, 0.28], legs: [0.5, 0.33, 0.2], boot: [0.42, 0.27, 0.17], glove: [0.55, 0.47, 0.4], pad: [0.42, 0.3, 0.22] },
  def: { coat: [0.13, 0.27, 0.47], sleeve: [0.13, 0.27, 0.47], legs: [0.14, 0.22, 0.38], boot: [0.2, 0.21, 0.22], glove: [0.27, 0.32, 0.38], pad: [0.17, 0.18, 0.19] },
};
