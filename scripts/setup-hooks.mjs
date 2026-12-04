/**
 * Point git at the tracked hooks in `scripts/git-hooks`.
 *
 * The commit author tag is a convention across the CloverCloud, CloverTools and
 * Mosaic repositories; without this the hook only exists on the machine that
 * happened to configure it. Run it once after cloning:
 *
 *   npm run setup:hooks
 *
 * Deliberately not a `postinstall`: CI installs dependencies for builds that
 * never commit, and writing repository config from an install step is a
 * surprise that a plain script is not.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/context.mjs';

const HOOKS_DIR = 'scripts/git-hooks';

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

try {
  git(['rev-parse', '--git-dir']);
} catch {
  console.error(`${ROOT} is not a git working tree; nothing to configure.`);
  process.exit(0);
}

const targets = fs.existsSync(path.join(ROOT, HOOKS_DIR))
  ? fs.readdirSync(path.join(ROOT, HOOKS_DIR)).filter((name) => fs.statSync(path.join(ROOT, HOOKS_DIR, name)).isFile())
  : [];
if (!targets.length) {
  console.error(`no hooks found in ${HOOKS_DIR}`);
  process.exit(1);
}

for (const name of targets) {
  const file = path.join(ROOT, HOOKS_DIR, name);
  const mode = fs.statSync(file).mode & 0o777;
  if ((mode & 0o111) === 0) {
    console.error(
      `${HOOKS_DIR}/${name} is not executable (mode ${mode.toString(8)}); run: git update-index --chmod=+x ${HOOKS_DIR}/${name}`,
    );
    process.exit(1);
  }
}

git(['config', 'core.hooksPath', HOOKS_DIR]);
console.log(`core.hooksPath -> ${HOOKS_DIR}`);
for (const name of targets) console.log(`  hook: ${name}`);
