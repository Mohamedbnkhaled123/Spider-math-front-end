import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

export const BASELINABLE_RULES = new Set([
  '@typescript-eslint/no-explicit-any',
  'no-restricted-syntax',
  'no-restricted-imports'
]);

const DEFAULT_TARGETS = ['src'];

export function toRepoRelativePosix(repoRoot, filePath) {
  const canonRoot = canonicalPath(repoRoot);
  const canonFile = canonicalPath(path.resolve(canonRoot, filePath));
  return path.relative(canonRoot, canonFile).replace(/\\/g, '/');
}

export function validateBaselineDocument(parsed, baselinableRules = BASELINABLE_RULES) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Baseline JSON root must be a plain object.');
  }
  if (!parsed.files || typeof parsed.files !== 'object' || Array.isArray(parsed.files)) {
    throw new Error('Baseline JSON must contain a non-null "files" object.');
  }
  const structureErrors = validateBaselineFilesMap(parsed.files, baselinableRules);
  if (structureErrors.length > 0) {
    throw new Error(structureErrors.join('; '));
  }
  return parsed.files;
}

export function validateBaselineFilesMap(filesMap, baselinableRules = BASELINABLE_RULES) {
  const errors = [];
  if (!filesMap || typeof filesMap !== 'object' || Array.isArray(filesMap)) {
    return ['Baseline "files" must be a non-null plain object.'];
  }
  for (const [relPath, ruleMap] of Object.entries(filesMap)) {
    if (!ruleMap || typeof ruleMap !== 'object' || Array.isArray(ruleMap)) {
      errors.push(`Invalid baseline entry for ${relPath}`);
      continue;
    }
    for (const [ruleId, count] of Object.entries(ruleMap)) {
      if (!baselinableRules.has(ruleId)) {
        errors.push(`${relPath}: rule "${ruleId}" is not eligible for baselining.`);
        continue;
      }
      if (!Number.isInteger(count) || count < 0) {
        errors.push(`${relPath}: invalid count "${count}" for "${ruleId}".`);
      }
    }
  }
  return errors;
}

export function readBaselineFile(baselinePath) {
  if (!existsSync(baselinePath)) {
    return {};
  }
  const raw = readFileSync(baselinePath, 'utf8');
  const parsed = JSON.parse(raw);
  return validateBaselineDocument(parsed);
}

export function serializeBaseline(fileRuleCounts) {
  const sortedFiles = {};
  for (const relPath of Object.keys(fileRuleCounts).sort()) {
    const ruleMap = fileRuleCounts[relPath];
    const sortedRules = {};
    for (const ruleId of Object.keys(ruleMap).sort()) {
      const count = ruleMap[ruleId];
      if (Number.isInteger(count) && count > 0) {
        sortedRules[ruleId] = count;
      }
    }
    if (Object.keys(sortedRules).length > 0) {
      sortedFiles[relPath] = sortedRules;
    }
  }
  return `${JSON.stringify(
    {
      version: 1,
      baselinableRules: [...BASELINABLE_RULES].sort(),
      files: sortedFiles
    },
    null,
    2
  )}\n`;
}

export function assertBaselineNotInflated(previousFiles, nextFiles, baselinableRules = BASELINABLE_RULES) {
  const violations = [];
  for (const [relPath, nextRuleMap] of Object.entries(nextFiles || {})) {
    if (!nextRuleMap || typeof nextRuleMap !== 'object' || Array.isArray(nextRuleMap)) {
      violations.push(`Invalid baseline entry for ${relPath}`);
      continue;
    }
    const prevRuleMap = previousFiles?.[relPath] ?? {};
    for (const [ruleId, nextCount] of Object.entries(nextRuleMap)) {
      if (!baselinableRules.has(ruleId)) {
        violations.push(`${relPath}: rule "${ruleId}" is not eligible for baselining.`);
        continue;
      }
      if (!Number.isInteger(nextCount) || nextCount < 0) {
        violations.push(`${relPath}: invalid count "${nextCount}" for "${ruleId}".`);
        continue;
      }
      const prevCount = prevRuleMap[ruleId] ?? 0;
      if (nextCount > prevCount) {
        violations.push(
          `${relPath}: "${ruleId}" baseline inflated from ${prevCount} to ${nextCount}. Only debt reductions are allowed.`
        );
      }
    }
  }
  return violations;
}

export function evaluateResults({
  results,
  baselineFiles,
  repoRoot,
  baselinableRules = BASELINABLE_RULES
}) {
  const hardFailures = [];
  const ratchetRegressions = [];
  const debtReductions = [];
  const observedBaselineCounts = {};
  let totalRemainingDebt = 0;

  for (const result of results) {
    const relPath = toRepoRelativePosix(repoRoot, result.filePath);
    const countsByRule = new Map();
    const messagesByRule = new Map();

    for (const msg of result.messages) {
      if (msg.severity !== 2 && !msg.fatal) {
        continue;
      }
      if (!msg.ruleId || msg.fatal || !baselinableRules.has(msg.ruleId)) {
        hardFailures.push({
          file: relPath,
          line: msg.line ?? 0,
          column: msg.column ?? 0,
          ruleId: msg.ruleId ?? 'fatal/parse-error',
          message: msg.message
        });
        continue;
      }
      countsByRule.set(msg.ruleId, (countsByRule.get(msg.ruleId) ?? 0) + 1);
      const list = messagesByRule.get(msg.ruleId) ?? [];
      list.push(msg);
      messagesByRule.set(msg.ruleId, list);
    }

    const baselineForFile = baselineFiles[relPath] ?? {};
    const allRulesForFile = new Set([
      ...Object.keys(baselineForFile),
      ...countsByRule.keys()
    ]);

    for (const ruleId of allRulesForFile) {
      if (!baselinableRules.has(ruleId)) {
        continue;
      }
      const actual = countsByRule.get(ruleId) ?? 0;
      const allowed = baselineForFile[ruleId] ?? 0;
      totalRemainingDebt += actual;

      if (actual > 0) {
        observedBaselineCounts[relPath] ??= {};
        observedBaselineCounts[relPath][ruleId] = actual;
      }

      if (actual > allowed) {
        ratchetRegressions.push({
          file: relPath,
          ruleId,
          allowed,
          actual,
          messages: messagesByRule.get(ruleId) ?? []
        });
      } else if (actual < allowed) {
        debtReductions.push({
          file: relPath,
          ruleId,
          allowed,
          actual
        });
      }
    }
  }

  return {
    hardFailures,
    ratchetRegressions,
    debtReductions,
    observedBaselineCounts,
    totalRemainingDebt
  };
}

export async function runLintRatchetOnTexts({
  repoRoot,
  textEntries,
  baselinePath = path.join(repoRoot, 'eslint-baseline.json'),
  baselineFilesOverride
}) {
  const eslint = new ESLint({
    cwd: repoRoot,
    overrideConfigFile: path.join(repoRoot, 'eslint.config.mjs')
  });

  const results = [];
  for (const entry of textEntries) {
    const absPath = path.resolve(repoRoot, entry.filePath);
    if (await eslint.isPathIgnored(absPath)) {
      continue;
    }
    const lintRes = await eslint.lintText(entry.code, { filePath: absPath });
    results.push(...lintRes);
  }

  const baselineFiles = baselineFilesOverride ?? readBaselineFile(baselinePath);
  const evaluation = evaluateResults({
    results,
    baselineFiles,
    repoRoot
  });

  const ok =
    evaluation.hardFailures.length === 0 &&
    evaluation.ratchetRegressions.length === 0;

  return { ok, mode: 'staged', ...evaluation };
}

export async function runLintRatchet({
  repoRoot,
  targets = DEFAULT_TARGETS,
  baselinePath = path.join(repoRoot, 'eslint-baseline.json'),
  baselineFilesOverride,
  initBaseline = false,
  ratchetDown = false
}) {
  const isFullRepoScan =
    Array.isArray(targets) &&
    targets.length === DEFAULT_TARGETS.length &&
    targets.every((t, idx) => t === DEFAULT_TARGETS[idx]);

  if ((initBaseline || ratchetDown) && !isFullRepoScan) {
    throw new Error(
      `Refusing ${initBaseline ? '--init-baseline' : '--ratchet-down'} with partial target(s) (${targets.join(', ')}) because it would drop unscanned files from the baseline. Run a full scan without --files.`
    );
  }

  const eslint = new ESLint({
    cwd: repoRoot,
    overrideConfigFile: path.join(repoRoot, 'eslint.config.mjs')
  });

  const results = await eslint.lintFiles(targets);

  if (initBaseline) {
    if (existsSync(baselinePath)) {
      throw new Error(
        `Refusing --init-baseline because ${baselinePath} already exists. Use --ratchet-down to record debt reductions.`
      );
    }
    const evalInit = evaluateResults({
      results,
      baselineFiles: {},
      repoRoot
    });
    if (evalInit.hardFailures.length > 0) {
      return { ok: false, mode: 'init-baseline', ...evalInit };
    }
    writeFileSync(baselinePath, serializeBaseline(evalInit.observedBaselineCounts), 'utf8');
    return { ok: true, mode: 'init-baseline', ...evalInit };
  }

  const baselineFiles = baselineFilesOverride ?? readBaselineFile(baselinePath);
  const evaluation = evaluateResults({
    results,
    baselineFiles,
    repoRoot
  });

  const ok =
    evaluation.hardFailures.length === 0 &&
    evaluation.ratchetRegressions.length === 0;

  if (ratchetDown && ok) {
    const inflationErrors = assertBaselineNotInflated(
      baselineFiles,
      evaluation.observedBaselineCounts
    );
    if (inflationErrors.length > 0) {
      throw new Error(inflationErrors.join('\n'));
    }
    writeFileSync(baselinePath, serializeBaseline(evaluation.observedBaselineCounts), 'utf8');
  }

  return { ok, mode: ratchetDown ? 'ratchet-down' : 'check', ...evaluation };
}

function parseCliArgs(argv) {
  let initBaseline = false;
  let ratchetDown = false;
  const files = [];
  let collectingFiles = false;

  for (const arg of argv) {
    if (arg === '--init-baseline') {
      initBaseline = true;
      collectingFiles = false;
    } else if (arg === '--ratchet-down') {
      ratchetDown = true;
      collectingFiles = false;
    } else if (arg === '--files') {
      collectingFiles = true;
    } else if (collectingFiles) {
      files.push(arg);
    }
  }

  return { initBaseline, ratchetDown, files };
}

function printReport(outcome) {
  for (const failure of outcome.hardFailures) {
    console.error(
      `[HARD ERROR] ${failure.file}:${failure.line}:${failure.column} [${failure.ruleId}] ${failure.message}`
    );
  }

  if (outcome.mode !== 'init-baseline') {
    for (const reg of outcome.ratchetRegressions) {
      console.error(
        `[RATCHET BLOCKED] ${reg.file} [${reg.ruleId}]: found ${reg.actual}, allowed <= ${reg.allowed} (+${reg.actual - reg.allowed} new violation(s))`
      );
      for (const msg of reg.messages.slice(0, 10)) {
        console.error(`  - line ${msg.line}:${msg.column} ${msg.message}`);
      }
    }
  }

  if (outcome.ok) {
    if (outcome.debtReductions.length > 0 && outcome.mode === 'check') {
      console.log(
        `[lint-ratchet] Paid down legacy debt in ${outcome.debtReductions.length} entry(ies). Run "npm run lint:update-baseline" to lock in the lower ceiling.`
      );
    }
    console.log(
      `[lint-ratchet] PASS (${outcome.mode}) — 0 hard errors, 0 new drift regressions. Tracked legacy debt remaining: ${outcome.totalRemainingDebt}.`
    );
  } else {
    console.error(
      `[lint-ratchet] FAIL — ${outcome.hardFailures.length} hard error(s), ${outcome.ratchetRegressions.length} ratchet regression(s).`
    );
  }
}

function canonicalPath(filePath) {
  const resolved = path.resolve(filePath);
  try {
    return realpathSync(resolved);
  } catch {
    return resolved;
  }
}

function isSameFilePath(a, b) {
  const resolvedA = canonicalPath(a);
  const resolvedB = canonicalPath(b);
  return process.platform === 'win32'
    ? resolvedA.toLowerCase() === resolvedB.toLowerCase()
    : resolvedA === resolvedB;
}

const isMain =
  Boolean(process.argv[1]) &&
  isSameFilePath(process.argv[1], fileURLToPath(import.meta.url));

if (isMain) {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '..');
  const { initBaseline, ratchetDown, files } = parseCliArgs(process.argv.slice(2));
  const targets = files.length > 0 ? files : DEFAULT_TARGETS;

  runLintRatchet({ repoRoot, targets, initBaseline, ratchetDown })
    .then((outcome) => {
      printReport(outcome);
      process.exit(outcome.ok ? 0 : 1);
    })
    .catch((err) => {
      console.error(`[lint-ratchet] Fatal error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    });
}
