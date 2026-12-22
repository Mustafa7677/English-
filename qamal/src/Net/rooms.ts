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

/** Opens a new room (`code` null) or comes into one; gives the way to the others and the code. */
export async function meet(code: string | null): Promise<{ link: Link; code: string }> {
  const a = around(); if (a) { const space = (await Promise.race([a.use('room'), new Promise<null>((ok) => setTimeout(() => ok(null), PATIENCE * 1000))])) as Space | null; if (!space) throw new RoomTrouble('roomsOff'); const c = code ?? newCode(); return { link: await claudeLink(space, c), code: c }; }
  const { peerPost } = await import('./peerPost.ts'); if (code) return { link: await meshLink(peerPost, code, false), code };
  for (let i = 0; ; i++) { const c = newCode(); try { return { link: await meshLink(peerPost, c, true), code: c }; } catch (e) { if (i > 3 || !(e instanceof RoomTrouble && e.key === 'codeTaken')) throw e; } }
}
