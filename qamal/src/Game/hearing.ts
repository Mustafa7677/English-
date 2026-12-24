/** How far others hear what somebody does: the same for bots and for the ears of the player. */
import { HEAR, MOVE } from '../Config/index.ts';
import type { GameEvent } from './session.ts';

/** HU; 0 when nobody else hears it. */
export function reachOf(e: GameEvent): number {
  switch (e.type) {
    case 'footstep': return e.loud ? HEAR.run : HEAR.wade;
    case 'jump': case 'ladderstep': return HEAR.run;
    case 'land': return e.speed > MOVE.fallSafeSpeed ? HEAR.fall : HEAR.land;
    case 'splash': return HEAR.land;
    case 'reload': case 'shellStart': case 'dry': return HEAR.load;
    case 'fire': return HEAR.shot;
    case 'strike': return HEAR.blade;
    default: return 0;
  }
}
