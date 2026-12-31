/* PURE-PRODUCTION-LEVEL-5 */
/**
 * Match perceptual hashes only when each source has a unique, sufficiently
 * close candidate and candidates are not reused. This is similarity matching,
 * not cryptographic proof of identity.
 */
export function matchByPerceptualHash(sourceRecords, candidateRecords, options = {}) {
  if (!Array.isArray(sourceRecords) || !Array.isArray(candidateRecords)) {
    throw new TypeError("Source and candidate records must be arrays.");
  }
  const maxDistance = Number.isInteger(options.maxDistance) ? options.maxDistance : 10;
  const minMargin = Number.isInteger(options.minMargin) ? options.minMargin : 3;
  if (maxDistance < 0 || minMargin < 1) throw new RangeError("Invalid match thresholds.");
  const distance = (a, b) => {
    if (typeof a !== "bigint" || typeof b !== "bigint") throw new TypeError("Perceptual hashes must be BigInt values.");
    let bits = a ^ b;
    let count = 0;
    while (bits) { bits &= bits - 1n; count += 1; }
    return count;
  };
  const used = new Set();
  const matches = new Map();
  for (const source of sourceRecords) {
    if (!source || !source.file || typeof source.hash !== "bigint") {
      throw new TypeError("Each source requires a File and BigInt hash.");
    }
    const ranked = candidateRecords
      .filter((candidate) => candidate && candidate.file && !used.has(candidate.file))
      .map((candidate) => ({ candidate, distance: distance(source.hash, candidate.hash) }))
      .sort((a, b) => a.distance - b.distance);
    const best = ranked[0];
    const runnerUp = ranked[1];
    if (!best || best.distance > maxDistance ||
        (runnerUp && runnerUp.distance - best.distance < minMargin)) {
      throw new Error("No unique perceptual match for " + (source.file.name || "selected photo") + ".");
    }
    used.add(best.candidate.file);
    matches.set(source.file, best.candidate.file);
  }
  return matches;
}
