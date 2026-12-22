import { afterEach, describe, expect, it } from 'vitest';
import { invitation, type Guests } from '../Net/rooms.ts';

const soon = (): Promise<void> => new Promise((r) => setTimeout(r, 2)), button = {} as HTMLElement, page = globalThis as { window?: unknown };
/** The page around the game, which offers `ui` as its contract describes it. */
const around = (ui: unknown): void => { page.window = { claude: { use: async (n: string) => (n === 'ui' ? ui : null) } }; };
const sheet = (first: unknown): { ui: unknown; asked: unknown[]; at: unknown[]; say: (s: unknown) => void } => { const asked: unknown[] = [], at: unknown[] = []; let tell: (s: unknown) => void = () => {}; return { asked, at, say: (s) => tell(s), ui: { share: async (o: { at: unknown; change: (s: unknown) => void }) => { at.push(o.at); tell = o.change; o.change(first); return { set: async (p: unknown) => { asked.push(p); }, release: () => {} }; } } }; };
afterEach(() => { delete page.window; });

describe('inviting a friend to the page', () => {
  it('is for those who may do so, and says whether anybody else can open the page yet', async () => {
    const s = sheet(null), said: Guests[] = []; around(s.ui); invitation(button, (g) => said.push(g)); await soon(); expect(s.at).toEqual([button]); expect(said.at(-1)).toBe(null);
    for (const [state, want] of [[{ action: 'share', access: 'owner', open: false }, 'none'], [{ action: 'share', access: 'users', open: false }, 'some'], [{ action: 'share', open: false }, 'some'], [{ action: 'something new', access: 'org', open: false }, 'some'], [{ action: 'export', access: 'users', open: false }, null], [{ action: 'copy', open: false }, null], [{ action: 'share', access: 'owner', open: false, disabled: 'not now' }, null], [null, null]] as const) { s.say(state); expect(said.at(-1), JSON.stringify(state)).toBe(want); }
  });
  it('opens the sheet of the platform and closes it again', async () => { const s = sheet({ action: 'share', access: 'owner', open: false }); around(s.ui); const press = invitation(button, () => {})!; press(); expect(s.asked, 'too early to ask').toEqual([]); await soon(); press(); expect(s.asked).toEqual([{ open: true }]); s.say({ action: 'share', access: 'users', open: true }); press(); expect(s.asked.at(-1)).toEqual({ open: false }); });
  it('is not there on a page of its own, and harms nothing where the platform fails', async () => {
    page.window = {}; expect(invitation(button, () => {})).toBe(null); const said: Guests[] = []; around(null); invitation(button, (g) => said.push(g))!(); await soon(); expect(said).toEqual([]);
    page.window = { claude: { use: () => Promise.reject(new Error('x')) } }; const press = invitation(button, (g) => said.push(g))!; await soon(); press(); expect(said).toEqual([]);
  });
});
