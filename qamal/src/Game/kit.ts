/** What everybody has at the beginning of a life: a main weapon and a sidearm of their choice, the blade, and grenades. */
export const GRENADES: readonly string[] = ['he', 'flash', 'smoke'];
export const kitOf = (primary: string, sidearm: string): string[] => [primary, sidearm, 'qanjar', ...GRENADES];
