/** What the page of the weapons shows, worked out apart from the page so that it can be tested. */
import { OWN, SHELVES, storeFor, waresFor, type Loadout, type Own, type Ware } from '../Game/shop.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';

/** Whose stall is on the page: that of a side, or 0 for what is taken along where nothing is bought. */
export type View = number;
export interface Board { /** What stands in the stall. */ shelves: { id: Own; wares: readonly Ware[] }[]; /** What waits, and on which shelf it could stand. */ store: { id: Own; ware: Ware }[] }

const own = (id: string): id is Own => (OWN as readonly string[]).includes(id), all = (id: Own): readonly Ware[] => SHELVES.find((s) => s.id === id)!.wares;
export const boardOf = (l: Loadout, team: number): Board => ({ shelves: waresFor(team, l).flatMap((s) => (own(s.id) ? [{ id: s.id, wares: s.wares }] : [])), store: storeFor(team, l).flatMap((s) => s.wares.map((ware) => ({ id: s.id, ware }))) });
/** The shelf to which a gun belongs; null for what has a place of its own. */
export const shelfOf = (id: Ware): Own | null => OWN.find((s) => all(s).includes(id)) ?? null;
/** With what something can change places. Two things that both wait in the storeroom have none. */
export function partners(l: Loadout, team: number, id: Ware): Ware[] { const shelf = shelfOf(id), b = boardOf(l, team), stall = b.shelves.find((s) => s.id === shelf)?.wares ?? []; return [...stall.filter((x) => x !== id), ...(stall.includes(id) ? b.store.filter((x) => x.id === shelf).map((x) => x.ware) : [])]; }
/** Every gun for the modes in which nothing is bought, in the order of the shelves. */
export const RACK: Readonly<Record<'primary' | 'sidearm', readonly Ware[]>> = { primary: [...all('mid'), ...all('rifles')], sidearm: all('pistols') };
/** Which of the two people behind the page holds what is looked at: 0 the attacker, 1 the defender. */
export const frontOf = (view: View, shown: Ware): number => (view === ATTACK ? 0 : view === DEFEND || RACK.sidearm.includes(shown) ? 1 : 0);
/** What the two people behind the page hold, first the attacker: what is looked at, or what the player takes along. */
export const heldBy = (view: View, shown: Ware, s: { primary: Ware; sidearm: Ware }): [Ware, Ware] => (view === ATTACK ? [shown, 'sunqar'] : view === DEFEND ? ['qasqyr', shown] : [s.primary, s.sidearm]);
