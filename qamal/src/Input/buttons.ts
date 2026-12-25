/** Button bits carried by every user command. */
export const B = {
  FWD: 1 << 0, BACK: 1 << 1, LEFT: 1 << 2, RIGHT: 1 << 3,
  JUMP: 1 << 4, DUCK: 1 << 5, WALK: 1 << 6,
  FIRE: 1 << 7, ALT: 1 << 8, RELOAD: 1 << 9, USE: 1 << 10, INSPECT: 1 << 11, DROP: 1 << 12, /** Points at something for the own side. */ MARK: 1 << 13,
} as const;
