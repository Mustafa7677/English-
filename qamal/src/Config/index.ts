import movement from './movement.json' with { type: 'json' };
import physics from './physics.json' with { type: 'json' };
import camera from './camera.json' with { type: 'json' };
import shooting from './shooting.json' with { type: 'json' };
import grenades from './grenades.json' with { type: 'json' };
import bomb from './bomb.json' with { type: 'json' };
import economy from './economy.json' with { type: 'json' };
import hearing from './hearing.json' with { type: 'json' };
import { values } from './params.ts';

export const MOVE = values(movement.params);
export const PHYS = values(physics.params);
export const CAM = values(camera.params);
export const SHOOT = values(shooting.params);
export const LOB = values(grenades.params);
export const BOMB = values(bomb.params);
export const MONEY = values(economy.params);
export const HEAR = values(hearing.params);

export const TICK_RATE = PHYS.tickRate;
export const DT = 1 / TICK_RATE;
export const HU_MM = PHYS.huToMm;
export const huToMm = (hu: number): number => hu * HU_MM;
