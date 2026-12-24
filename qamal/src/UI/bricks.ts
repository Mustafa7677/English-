/**
 * The name of the game. Builders along the Silk Road wrote names on their walls with glazed bricks laid between the
 * baked ones, so its letters are made of bricks: ҚАМАЛ, "fortress". One sign per brick, top course first.
 */
export const WORD: readonly string[] = [
  '##....###......##......##......##......##............####',
  '##...###......####.....###....###.....####..........#####',
  '##..###......######....####..####....######........###.##',
  '##.###......###..###...##########...###..###......###..##',
  '#####.......##....##...##.####.##...##....##......##...##',
  '#####.......##....##...##..##..##...##....##......##...##',
  '##.###......########...##......##...########......##...##',
  '##..###.....########...##......##...########......##...##',
  '##...###....##....##...##......##...##....##....####...##',
  '##....###...##....##...##......##...##....##....###....##',
  '.......##................................................',
  '.......##................................................',
];
/** The bricks that lie beside each other in one course are one strip. */
export const nameStrips = (): { x: number; y: number; w: number }[] => WORD.flatMap((row, y) => [...row.matchAll(/#+/g)].map((m) => ({ x: m.index, y, w: m[0].length })));
/** The name as a picture that takes the colour of the words around it. */
export function brand(): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', `0 0 ${WORD[0]!.length} ${WORD.length}`); s.setAttribute('fill', 'currentColor'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'ҚАМАЛ'); s.setAttribute('class', 'letters');
  s.innerHTML = `<path d="${nameStrips().map(({ x, y, w }) => `M${x} ${y}h${w}v1.02h${-w}z`).join('')}"/>`; return s;
}
