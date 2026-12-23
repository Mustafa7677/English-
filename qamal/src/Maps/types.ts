import type { MeshKit, RGB } from '../Models/meshKit.ts';
import type { Brush } from '../Physics/brush.ts';
import type { V3 } from '../Physics/vec.ts';
import type { Arch } from './arch.ts';

export const TEAM = { NONE: 0, ATT: 1, DEF: 2, SPEC: 3 } as const;
export type TeamId = 0 | 1 | 2 | 3;

export type Text3 = { kk: string; ru: string; en: string };

/** Planar convex polygon of architecture. Receives baked light through its own lightmap rectangle. */
export interface Face {
  p: V3[];
  n: V3; u: V3; v: V3;
  /** Per vertex: distance in HU to exposed left, right, bottom and top edges (1e4 = not exposed). */
  edge: number[];
  /** Per vertex: height above the surface this face stands on (1e4 = none). */
  contact: number[];
  mat: string; mat2: string; wear: number; tint: RGB;
  uvRot: number; uvScale: number;
  /** Plane-space bounds covered by the lightmap rectangle. */
  s0: number; t0: number; w: number; h: number;
  lm: { x: number; y: number; w: number; h: number } | null;
  lmScale: number;
  object: number;
}

export interface LightDef {
  pos: V3; color: RGB; /** Radiant intensity scale. */ power: number; radius: number;
  /** Optional cone. */
  dir?: V3; cone?: number;
  flicker?: number;
}

export interface PropPlacement {
  type: string; pos: V3; yaw: number; pitch: number; roll: number; scale: number; tint: RGB; variant: number; object: number;
}

export interface GlassPane { corners: [V3, V3, V3, V3]; n: V3; brush: number; tint: RGB; breakable: boolean }
export interface WaterDef { x0: number; y0: number; x1: number; y1: number; z: number; depth: number; flow: [number, number]; tint: RGB; /** A round pool that touches the sides of this square. */ round?: boolean }
/** Water that runs over the rim of a bowl. */
export interface Spring { /** Middle of the bowl at the height of its rim. */ p: V3; /** Radius of the rim. */ r: number; /** Height of the water that it falls into. */ low: number }
export interface DecalDef { kind: string; pos: V3; n: V3; up: V3; w: number; h: number; tint: RGB; alpha: number }
export interface SoundEmitter { pos: V3; sound: string; radius: number; gain: number }
export interface Spawn { team: TeamId; pos: V3; yaw: number }
export interface Zone { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
export interface Site extends Zone { id: 'A' | 'B' }
export interface BuyZone extends Zone { team: TeamId }
export interface Callout extends Zone { name: Text3 }
/** Sound reflections of a region: how long the tail is and how much of it is heard. */
export interface ReverbZone extends Zone { kind: 'hall' | 'room' | 'tunnel' }

/** One entry of the exported object database: everything about an architectural object in one place. */
export interface MapObject {
  id: string; kind: string;
  position: [number, number, number]; rotation: [number, number, number]; dimensions: [number, number, number];
  material: string; surface: string;
  brushes: number; faces: number;
  castShadow: boolean; receiveShadow: boolean; static: boolean; visible: boolean; lod: number;
}

export interface EnvDef {
  /** Sun azimuth in degrees counter-clockwise from +X, elevation above the horizon. */
  sunAz: number; sunEl: number; sunColor: RGB; sunPower: number;
  zenith: RGB; horizon: RGB; ground: RGB; skyPower: number;
  cloud: number; cloudColor: RGB;
  fogColor: RGB; fogDensity: number; fogHeight: number; dust: number;
  exposure: number; saturation: number; warmth: number; contrast: number;
  skyline: 'dunes' | 'mountains' | 'forest' | 'industrial' | 'river' | 'alps'; skylineTint: RGB;
  ambience: string; birds: number; wind: number;
}

export interface MapMeta {
  id: string; name: Text3; blurb: Text3; theme: string; env: EnvDef; modes: string[];
}

/** A hollow in the front of a wall that a door, a window or shutters close. The solid of the wall goes straight across it. */
export interface Recess {
  /** Its lower corner in the front of the wall, on the left for somebody who looks at it. */ o: V3; /** Along the wall. */ u: V3; /** Out of the wall. */ n: V3; w: number; h: number; arch: Arch | undefined; /** Height of the arch above its straight sides. */ rise: number;
  /** Its bottom, HU behind the front of the wall. */ depth: number; /** Where what closes it is seen; negative if it hangs before the wall. */ stop: number; /** What that is made of. */ mat: string; /** What its sides are made of. */ side: string;
}

export interface MapData {
  meta: MapMeta;
  faces: Face[];
  /** Static trim geometry, split into spatial chunks. */
  details: { key: string; kit: MeshKit }[];
  brushes: Brush[];
  props: PropPlacement[];
  lights: LightDef[];
  glass: GlassPane[];
  waters: WaterDef[];
  springs: Spring[];
  decals: DecalDef[];
  emitters: SoundEmitter[];
  reverbs: ReverbZone[];
  spawns: Spawn[];
  sites: Site[];
  buyZones: BuyZone[];
  callouts: Callout[];
  objects: MapObject[];
  recesses: Recess[];
  bounds: Zone;
}
