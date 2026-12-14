// Writes public/build-info.json for the Workspace footer's build details.
// Values that the build does not know stay null; nothing is guessed.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out =
  process.env.ERP4US_UI_BUILD_INFO_OUT ??
  join(root, 'public', 'build-info.json');
const { version } = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
);

const git = (...args) => {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
};

const sha = /^[0-9a-f]{40}$/.test(process.env.ERP4US_UI_GIT_SHA ?? '')
  ? process.env.ERP4US_UI_GIT_SHA
  : git('rev-parse', 'HEAD');
const builtAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(
  process.env.ERP4US_UI_BUILT_AT ?? '',
)
  ? process.env.ERP4US_UI_BUILT_AT
  : null;
// A local checkout may contain uncommitted changes; an injected SHA comes from a clean CI checkout.
const dirty = process.env.ERP4US_UI_GIT_SHA
  ? false
  : sha
    ? git('status', '--porcelain') !== ''
    : null;

const info = {
  component: 'erp4us-ui',
  version,
  git_sha: /^[0-9a-f]{40}$/.test(sha ?? '') ? sha : null,
  git_dirty: dirty,
  built_at: builtAt,
};
writeFileSync(out, `${JSON.stringify(info, null, 2)}\n`);
console.log(
  `build-info: ${info.version} ${info.git_sha?.slice(0, 12) ?? 'unknown'}${dirty ? ' (local changes)' : ''}`,
);
