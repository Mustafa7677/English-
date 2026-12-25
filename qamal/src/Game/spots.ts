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
  otyrar: [
    // the yard and the mouth of the lane, all in sight of the start
    { x: -520, y: -1600, z: 64.03, yaw: -60 },
    { x: -230, y: -1360, z: 64.03, yaw: -90, to: [-70, -1360], speed: 85 },
    { x: 180, y: -1660, z: 64.03, yaw: 190 },
    { x: 40, y: -1860, z: 64.03, yaw: 150 },
    // the lane, its gate and the way above it
    { x: -230, y: -640, z: -63.97, yaw: -90, to: [60, -640], speed: 110 },
    { x: -120, y: -60, z: -63.97, yaw: -90 },
    { x: -150, y: 520, z: -63.97, yaw: -90 },
    { x: 80, y: 120, z: 0.03, yaw: -90 },
    { x: 280, y: 340, z: 0.03, yaw: 180 },
    // site A and the ramp behind it
    { x: 820, y: 440, z: 96.03, yaw: -160 },
    { x: 620, y: 700, z: 96.03, yaw: -90, to: [900, 700], speed: 120 },
    { x: 1000, y: 1010, z: 96.03, yaw: -140 },
    { x: 1290, y: 960, z: 96.03, yaw: -90 },
    // the long street, the excavation and the old channel
    { x: 1204, y: 380, z: 0.03, yaw: -90, to: [1328, 380], speed: 90 },
    { x: 1300, y: -300, z: 0.03, yaw: -110 },
    { x: 1290, y: -1120, z: -119.97, yaw: 120 },
    { x: 1000, y: -700, z: 0.03, yaw: -90 },
    { x: 880, y: -1132, z: -119.97, yaw: 0 },
    // the defenders' square and site B
    { x: 60, y: 1260, z: 0.03, yaw: -120 },
    { x: -1120, y: 660, z: 0.03, yaw: -50 },
    { x: -1300, y: 300, z: 0.03, yaw: -90, to: [-1060, 300], speed: 130 },
    { x: -1260, y: 880, z: 40.03, yaw: -60 },
    // through the bath-house
    { x: -1180, y: -820, z: 64.03, yaw: -60 },
    { x: -1180, y: -400, z: 64.03, yaw: -90 },
    { x: -1000, y: -1200, z: 64.03, yaw: -60 },
  ],
  taraz: [
    // the yard and the gate, in sight of the start
    { x: 1590, y: 300, z: 0.03, yaw: 200 },
    { x: 1290, y: 130, z: 0.03, yaw: 0 },
    { x: 1640, y: -260, z: 0.03, yaw: 60 },
    { x: 1536, y: -220, z: 0.03, yaw: 0, to: [1536, -60], speed: 100 },
    { x: 1130, y: 100, z: 0.03, yaw: 0 },
    { x: 960, y: -10, z: 0.03, yaw: 90, to: [960, 190], speed: 110 },
    // the lane in the middle, the window that looks down it and the stairs beside
    { x: 300, y: 60, z: -47.97, yaw: 0 },
    { x: -230, y: 30, z: -47.97, yaw: 90, to: [-230, 160], speed: 90 },
    { x: -660, y: 100, z: 64.03, yaw: 0 },
    { x: -350, y: -350, z: 64.03, yaw: 90 },
    { x: -690, y: -320, z: 64.03, yaw: 10 },
    // the street and the ramp to site A
    { x: 1460, y: -600, z: 0.03, yaw: 60 },
    { x: 1320, y: -640, z: 0.03, yaw: 90, to: [1320, -500], speed: 90 },
    { x: 540, y: -560, z: 64.03, yaw: 0 },
    // site A, the palace and its balcony
    { x: -230, y: -780, z: 64.03, yaw: 30 },
    { x: 120, y: -600, z: 64.03, yaw: 0, to: [400, -600], speed: 120 },
    { x: -620, y: -940, z: 64.03, yaw: 20 },
    { x: 760, y: -1110, z: 192.03, yaw: 30 },
    { x: 570, y: -940, z: 192.03, yaw: 0 },
    // where the defenders come from
    { x: -900, y: -900, z: 64.03, yaw: 0 },
    { x: -1300, y: -600, z: 64.03, yaw: 0 },
    { x: -1310, y: -60, z: 64.03, yaw: -90 },
    { x: -1290, y: 480, z: 0.03, yaw: -90 },
    { x: -1080, y: 560, z: 0.03, yaw: 0 },
    // site B and the ways to it
    { x: -560, y: 560, z: 0.03, yaw: 0 },
    { x: -790, y: 980, z: 0.03, yaw: -30 },
    { x: -300, y: 1000, z: 0.03, yaw: -90, to: [-170, 1000], speed: 90 },
    { x: -350, y: 350, z: 0.03, yaw: -90 },
    { x: 460, y: 770, z: 96.03, yaw: 0 },
    { x: 1120, y: 780, z: 0.03, yaw: 0 },
    { x: 1680, y: 600, z: 0.03, yaw: -90 },
  ],
  tortbaq: [
    // the yard before the gate, in sight of the start
    { x: -360, y: -440, z: 0.03, yaw: -22 },
    { x: 150, y: -450, z: 0.03, yaw: -90, to: [320, -450], speed: 90 },
    { x: 440, y: -540, z: 0.03, yaw: -165 },
    { x: 480, y: -380, z: 0.03, yaw: -139 },
    // the walks between the gardens
    { x: 62, y: -260, z: 0.03, yaw: -76 },
    { x: -62, y: 170, z: 0.03, yaw: -90 },
    { x: -440, y: -60, z: 0.03, yaw: -90, to: [-440, 170], speed: 120 },
    { x: 230, y: 68, z: 0.03, yaw: 180, to: [380, 68], speed: 80 },
    { x: 410, y: 360, z: 0.03, yaw: -90 },
    // the gallery in the west
    { x: -640, y: -180, z: 64.03, yaw: -60 },
    { x: -640, y: 130, z: 64.03, yaw: -90, to: [-640, 330], speed: 110 },
    { x: -716, y: 20, z: 64.03, yaw: 0 },
    // the gallery in the east
    { x: 640, y: -150, z: 64.03, yaw: -120 },
    { x: 610, y: 210, z: 64.03, yaw: 180 },
    { x: 690, y: 350, z: 64.03, yaw: -90 },
    // before the palace
    { x: -60, y: 690, z: 0.03, yaw: -90, to: [190, 690], speed: 140 },
    { x: -330, y: 600, z: 0.03, yaw: -80 },
    { x: 330, y: 470, z: 0.03, yaw: -90 },
    { x: 650, y: 660, z: 0.03, yaw: -130 },
    { x: -650, y: 660, z: 0.03, yaw: -50 },
  ],
  syganaq: [
    // the halt of the caravans and the road to the east, in sight of the start
    { x: 360, y: -1540, z: 0.03, yaw: -14 },
    { x: 256, y: -1440, z: 0.03, yaw: -22 },
    { x: 700, y: -1500, z: 0.03, yaw: -90, to: [420, -1500], speed: 95 },
    { x: 1120, y: -1510, z: 0.03, yaw: 180 },
    // the lane of the tanners
    { x: 1400, y: -1180, z: 0.03, yaw: -100 },
    { x: 1290, y: -860, z: 0.03, yaw: -90, to: [1430, -860], speed: 90 },
    { x: 1180, y: -540, z: 0.03, yaw: -20 },
    { x: 1040, y: -120, z: 0.03, yaw: -80 },
    // the caravanserai and its tower
    { x: 1050, y: 470, z: 0.03, yaw: -90 },
    { x: 860, y: 620, z: 0.03, yaw: -60 },
    { x: 1356, y: 700, z: 112.03, yaw: 195 },
    // the weavers
    { x: 560, y: 400, z: 0.03, yaw: -120 },
    { x: 300, y: 176, z: 0.03, yaw: 180 },
    // up the bazaar
    { x: -80, y: -830, z: 0.03, yaw: -90, to: [80, -830], speed: 80 },
    { x: 0, y: -240, z: 0.03, yaw: -90 },
    { x: 60, y: 500, z: 32.03, yaw: -110 },
    // the cistern
    { x: -540, y: 180, z: -127.97, yaw: 10 },
    { x: -600, y: 420, z: -127.97, yaw: -60 },
    // the road to the west and the smiths
    { x: -760, y: -1140, z: 0.03, yaw: 0 },
    { x: -1380, y: -920, z: 0.03, yaw: 10 },
    { x: -1312, y: 140, z: 32.03, yaw: -90 },
    // the madrasa and its window
    { x: -1320, y: 640, z: 32.03, yaw: -90, to: [-1060, 640], speed: 130 },
    { x: -1460, y: 440, z: 32.03, yaw: -30 },
    { x: -1690, y: 670, z: 144.03, yaw: 0 },
    // the street of the Horde
    { x: -700, y: 1200, z: 32.03, yaw: 0 },
    { x: 240, y: 980, z: 32.03, yaw: -90 },
  ],
  almaty: [
    // the yard of the post station, in sight of the start
    { x: -1470, y: -190, z: 0.03, yaw: 165 },
    { x: -1610, y: -352, z: 0.03, yaw: 100, to: [-1440, -352], speed: 90 },
    { x: -1560, y: 190, z: 0.03, yaw: -140 },
    // the crossroads, the small court, the alley
    { x: -1230, y: 190, z: 0.03, yaw: 190 },
    { x: -930, y: 70, z: 0.03, yaw: 180 },
    { x: -1000, y: -300, z: 0.03, yaw: 150 },
    { x: -690, y: -470, z: 0.03, yaw: 180, to: [-430, -470], speed: 95 },
    // the long street up to the trade gate
    { x: -420, y: 50, z: 48.03, yaw: 180 },
    { x: 170, y: 70, z: 48.03, yaw: 180 },
    // the lane under the apple trees and the orchard
    { x: -850, y: 640, z: 40.03, yaw: -90 },
    { x: -780, y: 930, z: 40.03, yaw: -70 },
    // the square of the fountain with the porch of the museum
    { x: -130, y: 770, z: 96.03, yaw: -170 },
    { x: 70, y: 1012, z: 96.03, yaw: -90, to: [390, 1012], speed: 140 },
    { x: 546, y: 850, z: 96.03, yaw: 180 },
    { x: 200, y: 1240, z: 128.03, yaw: -90 },
    // the bazaar, the street behind the arch, the head of the long street
    { x: 650, y: 536, z: 96.03, yaw: 180 },
    { x: 890, y: 700, z: 96.03, yaw: -90 },
    { x: 860, y: 40, z: 48.03, yaw: 180 },
    // the yard of the defenders, site A with its pit and the library
    { x: 1520, y: 330, z: 96.03, yaw: 180 },
    { x: 1150, y: -420, z: 64.03, yaw: 130 },
    { x: 760, y: -760, z: 64.03, yaw: 60, to: [1010, -760], speed: 130 },
    { x: 760, y: -1000, z: 0.03, yaw: 80 },
    { x: 1450, y: -350, z: 64.03, yaw: 180 },
    // the flats: the window above the street and the balcony
    { x: 270, y: -160, z: 176.03, yaw: 90 },
    { x: 690, y: -500, z: 176.03, yaw: 0 },
  ],
};
