export const DAY = 24 * 60;
export const STEP = 30;

const minutes = (d: Date) => d.getHours() * 60 + d.getMinutes();
/** Keeps a time on the clock: 24:30 becomes 00:30. */
export const wrap = (m: number) => ((Math.round(m) % DAY) + DAY) % DAY;

/** Works across midnight. Equal times mean it never gets dark. */
export function isNight(now: Date, from: number, to: number): boolean {
  const m = minutes(now);
  return from <= to ? m >= from && m < to : m >= from || m < to;
}

/**
 * Milliseconds until the theme may change. Built from local clock times, so it
 * stays right on days when the clocks change.
 */
export function msToChange(now: Date, from: number, to: number): number {
  const next = [from, to].map((m) => {
    const at = (days: number) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, Math.floor(m / 60), m % 60).getTime();
    return at(0) > now.getTime() ? at(0) : at(1);
  });
  return Math.max(1000, Math.min(...next) - now.getTime());
}

/** Below this the room counts as dark, about a lamp-lit bedroom. */
export const DIM_LUX = 12;
/** Above this it counts as light, about an ordinary lit room. In between, nothing changes. */
export const BRIGHT_LUX = 45;
/** The room must stay that way for a while: longer for dark, as hands often cover the sensor. */
export const DARK_AFTER_MS = 5000;
export const LIGHT_AFTER_MS = 2500;

export type Room = {
  dark: boolean;
  /** When the room first looked different from the current theme. */
  since: number | null;
  /** The first clear reading counts at once; after that, changes must last. */
  settled: boolean;
};

export function readRoom(room: Room, lux: number, now: number): Room {
  if (!Number.isFinite(lux) || lux < 0) return room;
  const looks = lux < DIM_LUX ? true : lux > BRIGHT_LUX ? false : null;
  if (!room.settled) return looks === null ? room : { dark: looks, since: null, settled: true };
  if (looks === null || looks === room.dark) return room.since === null ? room : { ...room, since: null };
  if (room.since === null) return { ...room, since: now };
  const wait = looks ? DARK_AFTER_MS : LIGHT_AFTER_MS;
  return now - room.since >= wait ? { dark: looks, since: null, settled: true } : room;
}
