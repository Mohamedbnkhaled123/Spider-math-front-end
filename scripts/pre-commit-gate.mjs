import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertBaselineNotInflated,
  runLintRatchet,
  runLintRatchetOnTexts,
  validateBaselineDocument
} from './lint-ratchet.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

const PROTECTED_GOVERNANCE_FILES = new Set([
  'eslint.config.mjs',
  'eslint-baseline.json',
  '.husky/pre-commit',
  'scripts/lint-ratchet.mjs',
  'scripts/pre-commit-gate.mjs'
]);

function runGit(args) {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function getStagedFilesByFilter(filter) {
  const out = runGit(['diff', '--cached', '--name-only', `--diff-filter=${filter}`]).trim();
  if (!out) return [];
  return out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function readGitObjectOrNull(objectSpec) {
  try {
    return runGit(['show', objectSpec]);
  } catch {
    return null;
  }
}

function parseStrictBaselineFromGitObject(objectSpec) {
  const raw = readGitObjectOrNull(objectSpec);
  if (raw === null) {
    return { exists: false, files: null, error: null };
  }
  try {
    const parsed = JSON.parse(raw);
    const files = validateBaselineDocument(parsed);
    return { exists: true, files, error: null };
  } catch (err) {
    return {
      exists: true,
      files: null,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

function printFailures(outcome) {
  for (const failure of outcome.hardFailures) {
    console.error(
      `[HARD ERROR] ${failure.file}:${failure.line}:${failure.column} [${failure.ruleId}] ${failure.message}`
    );
  }
  for (const reg of outcome.ratchetRegressions) {
    console.error(
      `[RATCHET BLOCKED] ${reg.file} [${reg.ruleId}]: found ${reg.actual}, allowed <= ${reg.allowed}`
    );
    for (const msg of reg.messages.slice(0, 10)) {
      console.error(`  - line ${msg.line}:${msg.column} ${msg.message}`);
    }
  }
}

function runTsc(tsconfigName) {
  const tscBin = path.join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');
  if (!existsSync(tscBin)) {
    console.error('[pre-commit-gate] TypeScript compiler not found at node_modules/typescript/bin/tsc');
    process.exit(1);
  }
  console.log(`[pre-commit-gate] Running TypeScript type-check (tsc -p ${tsconfigName} --noEmit)...`);
  const result = spawnSync(process.execPath, [tscBin, '-p', tsconfigName, '--noEmit'], {
    cwd: repoRoot,
    stdio: 'inherit'
  });
  if (result.status !== 0) {
    console.error(`[pre-commit-gate] TypeScript type-check failed for ${tsconfigName}.`);
    process.exit(result.status ?? 1);
  }
}

async function main() {
  const deletedStagedFiles = getStagedFilesByFilter('D');
  const deletedGovernance = deletedStagedFiles.filter((f) => PROTECTED_GOVERNANCE_FILES.has(f));
  if (deletedGovernance.length > 0) {
    console.error(
      `[pre-commit-gate] Blocked: cannot delete governance file(s): ${deletedGovernance.join(', ')}`
    );
    process.exit(1);
  }

  const stagedFiles = getStagedFilesByFilter('ACMR');
  if (stagedFiles.length === 0) {
    console.log('[pre-commit-gate] No staged files to check.');
    return;
  }

  let effectiveBaselineOverride;
  const headBaselineResult = parseStrictBaselineFromGitObject('HEAD:eslint-baseline.json');

  // 1. Protect eslint-baseline.json against manual inflation, corruption, or unstaged working-tree tampering
  if (stagedFiles.includes('eslint-baseline.json')) {
    const stagedBaselineResult = parseStrictBaselineFromGitObject(':eslint-baseline.json');
    if (!stagedBaselineResult.exists || stagedBaselineResult.error) {
      console.error(
        `[pre-commit-gate] Blocked: staged eslint-baseline.json is invalid (${stagedBaselineResult.error ?? 'missing object'}).`
      );
      process.exit(1);
    }
    effectiveBaselineOverride = stagedBaselineResult.files;

    if (headBaselineResult.exists && headBaselineResult.files !== null) {
      const inflationErrors = assertBaselineNotInflated(
        headBaselineResult.files,
        stagedBaselineResult.files
      );
      if (inflationErrors.length > 0) {
        console.error('[pre-commit-gate] Blocked: eslint-baseline.json cannot be inflated:');
        for (const err of inflationErrors) {
          console.error(`  - ${err}`);
        }
        process.exit(1);
      }
    }
  } else if (headBaselineResult.exists) {
    if (headBaselineResult.error) {
      console.error(
        `[pre-commit-gate] Blocked: HEAD eslint-baseline.json is invalid (${headBaselineResult.error}).`
      );
      process.exit(1);
    }
    // Always enforce committed HEAD baseline when eslint-baseline.json is not staged
    // so unstaged working-tree edits to eslint-baseline.json cannot bypass the ratchet.
    effectiveBaselineOverride = headBaselineResult.files;
  }

  // 2. Run ESLint governance ratchet on staged TS/HTML files (exact staged index blobs)
  const configTouched = stagedFiles.includes('eslint.config.mjs');
  const stagedLintableFiles = stagedFiles.filter(
    (f) => (f.startsWith('src/') && f.endsWith('.ts')) || (f.startsWith('src/app/') && f.endsWith('.html'))
  );

  if (configTouched) {
    console.log('[pre-commit-gate] eslint.config.mjs staged — verifying full src/ against ratchet...');
    const outcome = await runLintRatchet({
      repoRoot,
      targets: ['src'],
      baselineFilesOverride: effectiveBaselineOverride
    });
    if (!outcome.ok) {
      printFailures(outcome);
      process.exit(1);
    }
    console.log('[pre-commit-gate] Full ESLint governance gate passed.');
  }

  if (stagedLintableFiles.length > 0) {
    console.log(`[pre-commit-gate] Linting ${stagedLintableFiles.length} staged frontend file(s)...`);
    const textEntries = stagedLintableFiles.map((filePath) => ({
      filePath,
      code: runGit(['show', `:${filePath}`])
    }));
    const outcome = await runLintRatchetOnTexts({
      repoRoot,
      textEntries,
      baselineFilesOverride: effectiveBaselineOverride
    });
    if (!outcome.ok) {
      printFailures(outcome);
      process.exit(1);
    }
    console.log('[pre-commit-gate] ESLint governance gate passed.');
  }

  // 3. Run TypeScript type-checks when frontend TypeScript files are staged
  const stagedAppTs = stagedFiles.some(
    (f) => f.startsWith('src/') && f.endsWith('.ts') && !f.endsWith('.spec.ts')
  );
  const stagedSpecTs = stagedFiles.some(
    (f) => f.startsWith('src/') && f.endsWith('.spec.ts')
  );

  if (stagedAppTs) {
    runTsc('tsconfig.app.json');
  }
  if (stagedSpecTs) {
    runTsc('tsconfig.spec.json');
  }

  console.log('[pre-commit-gate] All pre-commit gates passed.');
}

main().catch((err) => {
  console.error(`[pre-commit-gate] Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
