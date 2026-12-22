/** Where practice dummies stand. They wait where a defender would, so walking from one to the next teaches the map. */
import type { DummySpot } from './dummies.ts';

export const SPOTS: Record<string, readonly DummySpot[]> = {
  sarai: [
    // the caravan yard: a small shooting range right at the start
    { x: -700, y: -1470, z: 0.03, yaw: -20 },
    { x: -560, y: -1370, z: 0.03, yaw: -90, to: [-64, -1370], speed: 95 },
    { x: 110, y: -1560, z: 0.03, yaw: -175 },
    { x: 60, y: -1790, z: 0.03, yaw: 155 },
    // silk street, long view to its end
    { x: -430, y: -960, z: 11.87, yaw: -90, to: [-274, -960], speed: 70 },
    { x: -350, y: -600, z: 32.03, yaw: -90 },
    // west side and site A
    { x: -1250, y: -1540, z: 0.03, yaw: 0 },
    { x: -1330, y: -230, z: 48.03, yaw: -126 },
    { x: -1480, y: 270, z: 64.03, yaw: -90, to: [-1124, 270], speed: 120 },
    { x: -1600, y: 740, z: 64.03, yaw: -61 },
    { x: -1060, y: 640, z: 64.03, yaw: -135 },
    { x: -940, y: -130, z: 62.03, yaw: 180 },
    // bazaar, steps and gate plaza
    { x: -160, y: -160, z: 46.03, yaw: -118 },
    { x: -555, y: 74, z: 32.03, yaw: -71 },
    { x: 80, y: -380, z: 32.03, yaw: -162 },
    { x: -240, y: 700, z: 96.03, yaw: -90 },
    { x: 60, y: 1060, z: 96.03, yaw: -90, to: [516, 1060], speed: 150 },
    // the way to site B
    { x: 900, y: 920, z: 96.03, yaw: -174 },
    { x: 740, y: 60, z: 0.03, yaw: -119 },
    { x: 620, y: -1600, z: 0.03, yaw: 180 },
    { x: 1100, y: -1150, z: 0.03, yaw: -90 },
    { x: 1240, y: -700, z: 0.03, yaw: -125 },
    { x: 1240, y: 390, z: 0.03, yaw: -90, to: [1556, 390], speed: 130 },
    { x: 1000, y: 40, z: 0.03, yaw: -40 },
  ],
};
