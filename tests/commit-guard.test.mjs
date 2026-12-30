// PURE-PRODUCTION-LEVEL-5
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_SIGNATURE,
  POLICY_FILES,
  REQUIRED_CHECKS,
  parseTrailer,
  sortedUnique,
  validateCommitAttestation,
} from '../scripts/commit-guard.mjs';

const hashes = {
  'AGENT.md': 'a'.repeat(40),
  'ARCHITECTURE.md': 'b'.repeat(40),
};

function message(paths, extra = '') {
  return [
    'Implement an audited feature',
    '',
    'SmallPP-Audit: PASS',
    `SmallPP-Policy-Blob-IDs: AGENT.md=${hashes['AGENT.md']}; ARCHITECTURE.md=${hashes['ARCHITECTURE.md']}`,
    `SmallPP-Audited-Files: ${[...paths].sort().join(' | ')}`,
    `SmallPP-File-Audit: ${[...paths].sort().map((path) => `${path} => Reviewed purpose, policy compliance, dependencies, contract, tests and findings`).join(' | ')}`,
    `SmallPP-Audit-Checks: ${REQUIRED_CHECKS.join(', ')}`,
    'SmallPP-Test-Evidence: node --test — all tests passed',
    extra,
  ].filter(Boolean).join('\n');
}

test('parses exact commit trailers', () => {
  assert.equal(parseTrailer('Subject\n\nSmallPP-Audit: PASS\n', 'SmallPP-Audit'), 'PASS');
});

test('normalizes paths deterministically', () => {
  assert.deepEqual(sortedUnique(['z.ts', 'a.cpp', 'z.ts']), ['a.cpp', 'z.ts']);
});

test('accepts an ordinary audited code commit', () => {
  const paths = ['src/example.cpp', 'tests/example.test.mjs'];
  const result = validateCommitAttestation({ message: message(paths), changedPaths: paths, expectedPolicyHashes: hashes });
  assert.equal(result.ok, true, result.errors.join('\n'));
});

test('rejects a commit with no policy-reading/audit attestation', () => {
  const result = validateCommitAttestation({ message: 'just commit it', changedPaths: ['src/example.cpp'], expectedPolicyHashes: hashes });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.includes('SmallPP-Audit')));
});

test('rejects omitted staged files from audit declaration', () => {
  const result = validateCommitAttestation({ message: message(['src/a.cpp']), changedPaths: ['src/a.cpp', 'src/b.cpp'], expectedPolicyHashes: hashes });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.includes('does not match commit diff')));
});

test('rejects stale policy document blob IDs', () => {
  const changed = message(['src/a.cpp']).replace(hashes['AGENT.md'], 'c'.repeat(40));
  const result = validateCommitAttestation({ message: changed, changedPaths: ['src/a.cpp'], expectedPolicyHashes: hashes });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.includes('policy version mismatch')));
});

test('requires an explicit owner authorization for policy changes', () => {
  const paths = ['AGENT.md'];
  const result = validateCommitAttestation({ message: message(paths), changedPaths: paths, expectedPolicyHashes: hashes });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.includes(OWNER_SIGNATURE)));
});

test('accepts isolated policy changes with explicit signed-instruction trailers', () => {
  const paths = ['AGENT.md'];
  const extra = [
    `Owner-Authorization: ${OWNER_SIGNATURE}`,
    'Owner-Authorization-Scope: AGENT.md',
    'Owner-Signed-Instruction: Signed instruction explicitly authorizing this AGENT.md revision.',
  ].join('\n');
  const result = validateCommitAttestation({ message: message(paths, extra), changedPaths: paths, expectedPolicyHashes: hashes });
  assert.equal(result.ok, true, result.errors.join('\n'));
});

test('rejects policy edits bundled with ordinary feature files', () => {
  const paths = ['AGENT.md', 'src/a.cpp'];
  const extra = [
    `Owner-Authorization: ${OWNER_SIGNATURE}`,
    'Owner-Authorization-Scope: AGENT.md',
    'Owner-Signed-Instruction: Signed instruction explicitly authorizing this AGENT.md revision.',
  ].join('\n');
  const result = validateCommitAttestation({ message: message(paths, extra), changedPaths: paths, expectedPolicyHashes: hashes });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.includes('policy-only commit')));
});

test('the protected policy set is exactly the two governing documents', () => {
  assert.deepEqual(POLICY_FILES, ['AGENT.md', 'ARCHITECTURE.md']);
});
