/* PURE-PRODUCTION-LEVEL-5 */
import test from "node:test";
import assert from "node:assert/strict";
import { matchByPerceptualHash } from "../assets/js/photo-original-matcher.js";

const file = (name) => ({ name });

test("matches a unique close original exactly once", () => {
  const telegram = file("telegram.jpg");
  const original = file("camera.jpg");
  const other = file("other.jpg");
  const result = matchByPerceptualHash(
    [{ file: telegram, hash: 0n }],
    [{ file: original, hash: 1n }, { file: other, hash: (1n << 20n) - 1n }],
    { maxDistance: 3, minMargin: 2 }
  );
  assert.equal(result.get(telegram), original);
});

test("rejects a match that is too distant", () => {
  assert.throws(
    () => matchByPerceptualHash(
      [{ file: file("telegram.jpg"), hash: 0n }],
      [{ file: file("camera.jpg"), hash: (1n << 15n) - 1n }],
      { maxDistance: 10, minMargin: 3 }
    ),
    /No unique perceptual match/
  );
});

test("rejects ambiguous near-ties", () => {
  assert.throws(
    () => matchByPerceptualHash(
      [{ file: file("telegram.jpg"), hash: 0n }],
      [{ file: file("camera-a.jpg"), hash: 1n }, { file: file("camera-b.jpg"), hash: 2n }],
      { maxDistance: 10, minMargin: 3 }
    ),
    /No unique perceptual match/
  );
});

test("does not reuse one camera original for two Telegram copies", () => {
  const a = file("telegram-a.jpg");
  const b = file("telegram-b.jpg");
  const original = file("camera.jpg");
  assert.throws(
    () => matchByPerceptualHash(
      [{ file: a, hash: 0n }, { file: b, hash: 0n }],
      [{ file: original, hash: 0n }],
      { maxDistance: 10, minMargin: 3 }
    ),
    /No unique perceptual match/
  );
});

test("rejects malformed records and thresholds", () => {
  assert.throws(() => matchByPerceptualHash({}, []), TypeError);
  assert.throws(() => matchByPerceptualHash([], [], { maxDistance: -1 }), RangeError);
  assert.throws(
    () => matchByPerceptualHash([{ file: file("bad.jpg"), hash: 1 }], []),
    TypeError
  );
});
