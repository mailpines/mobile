import assert from "node:assert/strict";
import { test } from "node:test";
import { BRIGHT_LUX, DARK_AFTER_MS, DIM_LUX, isNight, LIGHT_AFTER_MS, msToChange, readRoom, wrap, type Room } from "../src/theme/auto-rules.ts";

const at = (h: number, m = 0, s = 0) => new Date(2026, 5, 10, h, m, s);
const EVENING = 19 * 60;
const MORNING = 7 * 60;

test("night runs across midnight and switches exactly on time", () => {
  for (const [h, m, night] of [[18, 59, false], [19, 0, true], [23, 59, true], [0, 0, true], [6, 59, true], [7, 0, false], [12, 0, false]] as const)
    assert.equal(isNight(at(h, m), EVENING, MORNING), night, `${h}:${m}`);
});
test("dark hours inside one day work too, and equal times are never dark", () => {
  assert.equal(isNight(at(14), 13 * 60, 15 * 60), true);
  assert.equal(isNight(at(15), 13 * 60, 15 * 60), false);
  assert.equal(isNight(at(9), 9 * 60, 9 * 60), false);
});
test("it wakes up exactly at the next change", () => {
  assert.equal(msToChange(at(18, 59, 30), EVENING, MORNING), 30_000);
  assert.equal(msToChange(at(19), EVENING, MORNING), 12 * 3600_000);
  assert.equal(msToChange(at(23), EVENING, MORNING), 8 * 3600_000);
  for (let h = 0; h < 24; h++) {
    const now = at(h, 17);
    const then = new Date(now.getTime() + msToChange(now, EVENING, MORNING));
    assert.notEqual(isNight(then, EVENING, MORNING), isNight(now, EVENING, MORNING), `from ${h}:17`);
  }
});
test("times stay on the clock", () => {
  assert.deepEqual([wrap(-30), wrap(1440), wrap(1470), wrap(600)], [1410, 0, 30, 600]);
});

/** Feeds readings half a second apart and returns every theme change. */
function walk(start: Room, readings: number[]) {
  let room = start;
  const changes: [number, boolean][] = [];
  readings.forEach((lux, i) => {
    const next = readRoom(room, lux, i * 500);
    if (next.dark !== room.dark) changes.push([i * 500, next.dark]);
    room = next;
  });
  return changes;
}
const lit: Room = { dark: false, since: null, settled: true };
const repeat = (lux: number, n: number) => Array<number>(n).fill(lux);

test("a dark room darkens the app after a few seconds, once", () => {
  assert.deepEqual(walk(lit, repeat(2, 40)), [[DARK_AFTER_MS, true]]);
  assert.deepEqual(walk({ ...lit, dark: true }, repeat(400, 40)), [[LIGHT_AFTER_MS, false]]);
});
test("a hand over the sensor or a passing lamp changes nothing", () => {
  assert.deepEqual(walk(lit, [...repeat(300, 4), ...repeat(0, 8), ...repeat(300, 20)]), []);
  assert.deepEqual(walk({ ...lit, dark: true }, [...repeat(1, 4), ...repeat(500, 4), ...repeat(1, 20)]), []);
});
test("light that hovers between the limits never flickers", () => {
  const wobble = Array.from({ length: 200 }, (_, i) => (i % 2 ? DIM_LUX + 1 : BRIGHT_LUX - 1));
  assert.deepEqual(walk(lit, wobble), []);
  assert.deepEqual(walk({ ...lit, dark: true }, wobble), []);
});
test("the first clear reading counts at once, and nonsense is ignored", () => {
  assert.deepEqual(walk({ dark: false, since: null, settled: false }, [20, NaN, -1, 3]), [[1500, true]]);
  assert.equal(readRoom(lit, NaN, 0), lit);
});
