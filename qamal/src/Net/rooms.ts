/** Finds the way into a room: through the page around the game where there is one, otherwise from browser to browser. */
import { claudeLink, type Space } from './claudeLink.ts';
import { newCode, RoomTrouble, type Link } from './link.ts';
import { meshLink } from './meshLink.ts';

interface Around { use(name: string): Promise<unknown> }
const around = (): Around | null => { const c = (window as { claude?: Partial<Around> }).claude; return typeof c?.use === 'function' ? (c as Around) : null; };
/** Seconds until the platform has to have said whether it has rooms. */
const PATIENCE = 20;
/** Is the game at an address that a friend can simply open? */
export const ownAddress = (): boolean => !around() && window.top === window;
/** Is there a page around the game that decides who may open it? */
export const hosted = (): boolean => !!around();

interface Share { readonly action: string; readonly access?: string; readonly open: boolean; readonly disabled?: string }
interface Ui { share(o: { at: HTMLElement; change(s: Share | null): void }): Promise<{ set(p: { open: boolean }): Promise<void> }> }
/** Whether anybody else can open the page yet; null for those who cannot invite anybody. */
export type Guests = 'none' | 'some' | null;
/** Ties a button to the platform's sheet for inviting others to the page. Gives what a press of it has to do, or nothing where there is no platform. */
export function invitation(at: HTMLElement, change: (g: Guests) => void): (() => void) | null {
  const a = around(); if (!a) return null; let now: Share | null = null, sheet: Awaited<ReturnType<Ui['share']>> | null = null;
  a.use('ui').then((ui) => (ui as Ui | null)?.share({ at, change: (s) => { now = s; change(!s || s.disabled || s.action === 'export' || s.action === 'copy' ? null : s.access === 'owner' ? 'none' : 'some'); } })).then((c) => { sheet = c ?? null; }, () => {});
  return () => { sheet?.set({ open: !now?.open }).catch(() => {}); };
}

/** Comes into the room with this code, or opens it (`mine`), under a new code if there is none; gives the way to the others and the code. */
export async function meet(code: string | null, mine: boolean): Promise<{ link: Link; code: string }> {
  const a = around(); if (a) { const space = (await Promise.race([a.use('room'), new Promise<null>((ok) => setTimeout(() => ok(null), PATIENCE * 1000))])) as Space | null; if (!space) throw new RoomTrouble('roomsOff'); const c = code ?? newCode(); return { link: await claudeLink(space, c), code: c }; }
  const { peerPost } = await import('./peerPost.ts'); if (code) return { link: await meshLink(peerPost, code, mine), code };
  for (let i = 0; ; i++) { const c = newCode(); try { return { link: await meshLink(peerPost, c, true), code: c }; } catch (e) { if (i > 3 || !(e instanceof RoomTrouble && e.key === 'codeTaken')) throw e; } }
}
