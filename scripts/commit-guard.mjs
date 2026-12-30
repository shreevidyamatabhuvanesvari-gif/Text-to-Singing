#!/usr/bin/env node
// PURE-PRODUCTION-LEVEL-5
// Small++ commit gate: policy attestation, staged-file audit and protected-document approval.

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout, argv } from 'node:process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const POLICY_FILES = Object.freeze(['AGENT.md', 'ARCHITECTURE.md']);
export const REQUIRED_CHECKS = Object.freeze([
  'syntax', 'imports', 'dependencies', 'integration', 'unicode', 'security', 'lifecycle', 'scope',
]);
export const OWNER_SIGNATURE = '✍️ Anjali Awasthi';
export const ACK_READ = 'I_READ_AND_AUDITED_BOTH_FILES';
export const ACK_AUDIT = 'I_AUDITED_EVERY_STAGED_FILE';

const LABEL = 'PURE-PRODUCTION-LEVEL-5';
const LABELED_EXTENSIONS = new Set([
  '.c', '.cc', '.cpp', '.h', '.hpp', '.mjs', '.js', '.ts', '.css', '.html', '.sh', '.yml', '.yaml', '.md',
]);
const GENERATED_PATHS = new Set([
  'assets/js/app.js', 'assets/wasm/swar_engine.mjs', 'assets/wasm/swar_engine.wasm',
]);

function git(args, options = {}) {
  const result = spawnSync('git', args, {
    cwd: options.cwd,
    encoding: options.encoding ?? 'utf8',
    input: options.input,
    maxBuffer: 32 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || `git ${args.join(' ')} failed`).trim());
  }
  return result.stdout;
}

function gitBlobId(value) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
  const header = Buffer.from(`blob ${bytes.length}\0`, 'utf8');
  return createHash('sha1').update(Buffer.concat([header, bytes])).digest('hex');
}

function splitNul(value) {
  return value.split('\0').filter(Boolean);
}

export function sortedUnique(values) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, 'en'));
}

export function parseTrailer(message, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = message.match(new RegExp(`^${escaped}:\\s*(.*?)\\s*$`, 'im'));
  return match?.[1] ?? null;
}

function parsePolicyBlobIds(value) {
  if (!value) return null;
  const result = {};
  for (const part of value.split(';')) {
    const match = part.trim().match(/^(AGENT\.md|ARCHITECTURE\.md)=([a-f0-9]{40})$/i);
    if (!match) return null;
    result[match[1]] = match[2].toLowerCase();
  }
  if (Object.keys(result).length !== 2) return null;
  return result;
}

function parseFileList(value) {
  if (!value) return null;
  const paths = value.split('|').map((item) => item.trim()).filter(Boolean);
  if (!paths.length || paths.some((path) => path.startsWith('/') || path.split('/').includes('..'))) return null;
  return sortedUnique(paths);
}

function parseChecks(value) {
  if (!value) return null;
  return sortedUnique(value.split(',').map((item) => item.trim()).filter(Boolean));
}

export function validateCommitAttestation({ message, changedPaths, expectedPolicyHashes }) {
  const errors = [];
  const actualFiles = sortedUnique(changedPaths);
  const declaredFiles = parseFileList(parseTrailer(message, 'SmallPP-Audited-Files'));
  const policyHashes = parsePolicyBlobIds(parseTrailer(message, 'SmallPP-Policy-Blob-IDs'));
  const audit = parseTrailer(message, 'SmallPP-Audit');
  const checks = parseChecks(parseTrailer(message, 'SmallPP-Audit-Checks'));
  const evidence = parseTrailer(message, 'SmallPP-Test-Evidence');
  const perFileAudit = parseTrailer(message, 'SmallPP-File-Audit');

  if (audit !== 'PASS') errors.push('SmallPP-Audit: PASS trailer is missing.');
  if (!declaredFiles) errors.push('SmallPP-Audited-Files trailer is missing or malformed.');
  else if (JSON.stringify(declaredFiles) !== JSON.stringify(actualFiles)) {
    errors.push(`Audited file list does not match commit diff. Expected: ${actualFiles.join(' | ')}`);
  }
  if (!policyHashes) errors.push('SmallPP-Policy-Blob-IDs trailer must contain Git blob IDs for both policy files.');
  else {
    for (const file of POLICY_FILES) {
      if (policyHashes[file] !== expectedPolicyHashes[file]) {
        errors.push(`${file} policy version mismatch: the audit must reference the exact policy version at the commit parent.`);
      }
    }
  }
  if (!checks || REQUIRED_CHECKS.some((item) => !checks.includes(item))) {
    errors.push(`SmallPP-Audit-Checks must include: ${REQUIRED_CHECKS.join(', ')}.`);
  }
  if (!evidence || evidence.length < 8) {
    errors.push('SmallPP-Test-Evidence must state actual test commands/results or explain why tests were not run.');
  }
  const fileAuditEntries = perFileAudit?.split('|').map((item) => item.trim()).filter(Boolean) ?? [];
  const auditedFileKeys = fileAuditEntries.map((item) => item.split('=>')[0]?.trim()).filter(Boolean);
  const fileAuditNotesValid = fileAuditEntries.length === actualFiles.length &&
    fileAuditEntries.every((item) => {
      const splitAt = item.indexOf('=>');
      return splitAt > 0 && item.slice(splitAt + 2).trim().length >= 12;
    }) &&
    JSON.stringify(sortedUnique(auditedFileKeys)) === JSON.stringify(actualFiles);
  if (!fileAuditNotesValid) {
    errors.push('SmallPP-File-Audit must contain one substantive audit note for every changed path: path => purpose, both-policy compliance, dependencies, contract, tests and findings.');
  }

  const policyChanges = actualFiles.filter((path) => POLICY_FILES.includes(path));
  if (policyChanges.length) {
    if (actualFiles.some((path) => !POLICY_FILES.includes(path))) {
      errors.push('AGENT.md / ARCHITECTURE.md changes must be isolated in a policy-only commit.');
    }
    if (parseTrailer(message, 'Owner-Authorization') !== OWNER_SIGNATURE) {
      errors.push(`Policy-document changes require Owner-Authorization: ${OWNER_SIGNATURE}`);
    }
    const scope = parseTrailer(message, 'Owner-Authorization-Scope');
    const scopeFiles = scope?.split(',').map((item) => item.trim()).filter(Boolean) ?? [];
    if (JSON.stringify(sortedUnique(scopeFiles)) !== JSON.stringify(sortedUnique(policyChanges))) {
      errors.push(`Owner-Authorization-Scope must exactly match: ${sortedUnique(policyChanges).join(', ')}`);
    }
    const instruction = parseTrailer(message, 'Owner-Signed-Instruction');
    if (!instruction || instruction.length < 12) {
      errors.push('Policy-document changes require a specific Owner-Signed-Instruction trailer.');
    }
  }

  return { ok: errors.length === 0, errors, changedPaths: actualFiles, policyChanges };
}

function getHeadPolicyHashes() {
  const hashes = {};
  for (const path of POLICY_FILES) {
    const content = git(['show', `HEAD:${path}`], { encoding: 'buffer' });
    hashes[path] = gitBlobId(content);
  }
  return hashes;
}

function getStagedPaths() {
  return splitNul(git(['diff', '--cached', '--name-only', '--diff-filter=ACMRTD', '-z']));
}

function inspectStagedFiles(paths) {
  const issues = [];
  for (const path of paths) {
    const status = git(['diff', '--cached', '--name-status', '--', path]).trim().split(/\s+/)[0];
    if (status === 'D') continue;
    let content;
    try {
      content = git(['show', `:${path}`], { encoding: 'buffer' });
    } catch (error) {
      issues.push(`${path}: staged content could not be read (${error.message}).`);
      continue;
    }
    if (content.length === 0) issues.push(`${path}: empty files are prohibited; use a real implementation or omit the file.`);
    if (GENERATED_PATHS.has(path)) {
      const generated = git(['diff', '--cached', '--numstat', '--', path]).trim();
      if (!generated) issues.push(`${path}: generated output has no verifiable staged diff.`);
      continue;
    }
    const extension = path.includes('.') ? path.slice(path.lastIndexOf('.')).toLowerCase() : '';
    if (LABELED_EXTENSIONS.has(extension)) {
      const text = content.toString('utf8');
      if (text.includes('\u0000')) continue;
      if (!text.includes(LABEL)) issues.push(`${path}: missing required ${LABEL} quality label.`);
    }
  }
  return issues;
}

async function promptForAcknowledgements() {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error('Interactive pre-commit confirmation is required. Run the commit from a terminal, or install the hook and follow its prompts.');
  }
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const read = await rl.question(`\nAfter reading both policy documents, type exactly ${ACK_READ}: `);
    if (read.trim() !== ACK_READ) throw new Error('Policy-document read confirmation did not match. Commit blocked.');
    const audit = await rl.question(`After auditing every staged file against both documents, type exactly ${ACK_AUDIT}: `);
    if (audit.trim() !== ACK_AUDIT) throw new Error('Per-file audit confirmation did not match. Commit blocked.');
  } finally {
    rl.close();
  }
}

async function preCommit() {
  const paths = getStagedPaths();
  if (!paths.length) throw new Error('No staged files found. Stage the exact files you have audited.');

  stdout.write('\n========== BINDING POLICY: AGENT.md ==========\n');
  stdout.write(git(['show', 'HEAD:AGENT.md']));
  stdout.write('\n========== BINDING POLICY: ARCHITECTURE.md ==========\n');
  stdout.write(git(['show', 'HEAD:ARCHITECTURE.md']));
  stdout.write('\n========== FILES IN THIS COMMIT ==========\n');
  for (const path of sortedUnique(paths)) stdout.write(`- ${path}\n`);

  stdout.write('\n========== STAGED DIFF — AUDIT EACH CHANGE ==========\n');
  for (const path of sortedUnique(paths)) {
    stdout.write(`\n----- ${path} -----\n`);
    try { stdout.write(git(['diff', '--cached', '--no-ext-diff', '--', path])); }
    catch (error) { stdout.write(`[diff unavailable: ${error.message}]\n`); }
  }

  const issues = inspectStagedFiles(paths);
  if (issues.length) throw new Error(`Staged-file audit failed:\n${issues.map((item) => `- ${item}`).join('\n')}`);
  await promptForAcknowledgements();
  stdout.write('\nLocal pre-commit checks passed. Commit message must contain the required SmallPP audit trailers.\n');
}

async function commitMsg(messagePath) {
  if (!messagePath) throw new Error('commit-msg hook did not receive the commit message file path.');
  const message = await readFile(messagePath, 'utf8');
  const paths = getStagedPaths();
  const expected = getHeadPolicyHashes();
  for (const path of POLICY_FILES) {
    const staged = spawnSync('git', ['cat-file', '-e', `:${path}`], { stdio: 'ignore' });
    const status = git(['diff', '--cached', '--name-status', '--', path]).trim();
    if (status && staged.status !== 0) throw new Error(`${path} cannot be deleted or renamed by a commit.`);
  }
  const result = validateCommitAttestation({ message, changedPaths: paths, expectedPolicyHashes: expected });
  if (!result.ok) {
    throw new Error(`Commit attestation failed:\n${result.errors.map((item) => `- ${item}`).join('\n')}\n\nSee scripts/commit-guard.mjs for the required commit-message trailer format.`);
  }
}

function commitPaths(commit) {
  return splitNul(git(['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', '-z', commit]));
}

function parentsOf(commit) {
  return git(['rev-list', '--parents', '-n', '1', commit]).trim().split(/\s+/).slice(1);
}

function policyHashesAt(ref) {
  const hashes = {};
  for (const path of POLICY_FILES) {
    const content = git(['show', `${ref}:${path}`], { encoding: 'buffer' });
    hashes[path] = gitBlobId(content);
  }
  return hashes;
}

function readCommitMessage(commit) {
  return git(['show', '-s', '--format=%B', commit]);
}

function commitTreeContains(commit, path) {
  const result = spawnSync('git', ['cat-file', '-e', `${commit}:${path}`], { stdio: 'ignore' });
  return result.status === 0;
}

function ciCheck(base, head) {
  if (!head) throw new Error('CI mode requires HEAD SHA.');
  const commits = (!base || /^0+$/.test(base))
    ? git(['rev-list', '--reverse', head]).trim().split('\n').filter(Boolean)
    : git(['rev-list', '--reverse', `${base}..${head}`]).trim().split('\n').filter(Boolean);
  if (!commits.length) {
    stdout.write('No commits in the requested range.\n');
    return;
  }

  const failures = [];
  for (const commit of commits) {
    const parents = parentsOf(commit);
    if (parents.length > 1) continue; // Merge commits are covered by their constituent commits.
    const parent = parents[0];
    if (!parent) {
      failures.push(`${commit}: root commit has no auditable parent policy version.`);
      continue;
    }
    const changedPaths = commitPaths(commit);
    const message = readCommitMessage(commit);
    const expectedPolicyHashes = policyHashesAt(parent);
    const attestation = validateCommitAttestation({ message, changedPaths, expectedPolicyHashes });
    if (!attestation.ok) failures.push(`${commit}:\n${attestation.errors.map((item) => `  - ${item}`).join('\n')}`);

    const policyChanges = changedPaths.filter((path) => POLICY_FILES.includes(path));
    if (policyChanges.length) {
      const fileIssues = [];
      for (const path of POLICY_FILES) {
        if (!commitTreeContains(commit, path)) fileIssues.push(`${path} may not be deleted or renamed.`);
      }
      for (const path of policyChanges) {
        if (commitTreeContains(commit, path)) {
          const blob = git(['show', `${commit}:${path}`], { encoding: 'buffer' });
          if (!blob.length) fileIssues.push(`${path} is empty.`);
        }
      }
      if (fileIssues.length) failures.push(`${commit}: ${fileIssues.join(' ')}`);
    } else {
      const fileIssues = [];
      for (const path of changedPaths) {
        if (GENERATED_PATHS.has(path)) continue;
        const extension = path.includes('.') ? path.slice(path.lastIndexOf('.')).toLowerCase() : '';
        if (!LABELED_EXTENSIONS.has(extension)) continue;
        let blob;
        try { blob = git(['show', `${commit}:${path}`], { encoding: 'buffer' }); }
        catch { continue; }
        if (!blob.length) fileIssues.push(`${path} is empty.`);
        else if (!blob.toString('utf8').includes('\u0000') && !blob.toString('utf8').includes(LABEL)) {
          fileIssues.push(`${path} lacks ${LABEL}.`);
        }
      }
      if (fileIssues.length) failures.push(`${commit}: ${fileIssues.join(' ')}`);
    }
  }
  if (failures.length) throw new Error(`Small++ commit gate FAILED:\n${failures.join('\n')}`);
  stdout.write(`Small++ commit gate PASSED for ${commits.length} commit(s).\n`);
}

function printTemplate() {
  const paths = sortedUnique(getStagedPaths());
  if (!paths.length) throw new Error('Stage the exact files first; no staged paths were found.');
  const hashes = getHeadPolicyHashes();
  stdout.write('Copy these trailers into the commit message, then replace every per-file placeholder with the real audit result:\n\n');
  stdout.write('SmallPP-Audit: PASS\n');
  stdout.write(`SmallPP-Policy-Blob-IDs: AGENT.md=${hashes['AGENT.md']}; ARCHITECTURE.md=${hashes['ARCHITECTURE.md']}\n`);
  stdout.write(`SmallPP-Audited-Files: ${paths.join(' | ')}\n`);
  stdout.write(`SmallPP-File-Audit: ${paths.map((path) => `${path} => <specific audit findings: purpose, both-policy compliance, dependencies, contract, tests, risks>`).join(' | ')}\n`);
  stdout.write(`SmallPP-Audit-Checks: ${REQUIRED_CHECKS.join(', ')}\n`);
  stdout.write('SmallPP-Test-Evidence: <actual command and result, or NOT RUN with a specific reason>\n');
  if (paths.some((path) => POLICY_FILES.includes(path))) {
    stdout.write(`Owner-Authorization: ${OWNER_SIGNATURE}\n`);
    stdout.write(`Owner-Authorization-Scope: ${paths.filter((path) => POLICY_FILES.includes(path)).join(', ')}\n`);
    stdout.write('Owner-Signed-Instruction: <specific signed instruction authorizing these exact policy changes>\n');
  }
}

function usage() {
  stdout.write(`Small++ Commit Guard\n\nCommands:\n  node scripts/commit-guard.mjs install\n  node scripts/commit-guard.mjs pre-commit\n  node scripts/commit-guard.mjs commit-msg <message-file>\n  node scripts/commit-guard.mjs template\n  node scripts/commit-guard.mjs ci <base-sha> <head-sha>\n\nRequired commit-message trailers:\n  SmallPP-Audit: PASS\n  SmallPP-Policy-Blob-IDs: AGENT.md=<40-hex>; ARCHITECTURE.md=<40-hex>\n  SmallPP-Audited-Files: path/one | path/two\n  SmallPP-File-Audit: path => specific per-file audit findings\n  SmallPP-Audit-Checks: syntax, imports, dependencies, integration, unicode, security, lifecycle, scope\n  SmallPP-Test-Evidence: <actual commands/results or reason tests were not run>\n\nPolicy-only changes additionally require:\n  Owner-Authorization: ${OWNER_SIGNATURE}\n  Owner-Authorization-Scope: AGENT.md, ARCHITECTURE.md\n  Owner-Signed-Instruction: <specific signed instruction summary>\n`);
}

async function main() {
  const command = argv[2];
  if (!command || command === 'help') return usage();
  if (command === 'install') {
    git(['config', 'core.hooksPath', '.githooks']);
    stdout.write('Installed repository hooks: core.hooksPath=.githooks\n');
    stdout.write('This is a local configuration; every fresh clone must run this command once.\n');
    return;
  }
  if (command === 'pre-commit') return preCommit();
  if (command === 'commit-msg') return commitMsg(argv[3]);
  if (command === 'template') return printTemplate();
  if (command === 'ci') return ciCheck(argv[3], argv[4]);
  throw new Error(`Unknown command: ${command}`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main().catch((error) => {
    console.error(`\nCOMMIT BLOCKED: ${error.message}\n`);
    process.exitCode = 1;
  });
}
