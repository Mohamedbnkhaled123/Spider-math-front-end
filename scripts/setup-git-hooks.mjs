import { existsSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

if (
  process.env.CI ||
  process.env.VERCEL ||
  process.env.HUSKY === '0' ||
  !existsSync(path.join(repoRoot, '.git'))
) {
  process.exit(0);
}

const huskyEntry = path.join(repoRoot, 'node_modules', 'husky', 'bin.js');
if (!existsSync(huskyEntry)) {
  process.exit(0);
}

const res = spawnSync(process.execPath, [huskyEntry], {
  cwd: repoRoot,
  stdio: 'inherit'
});

process.exit(res.status ?? 0);
