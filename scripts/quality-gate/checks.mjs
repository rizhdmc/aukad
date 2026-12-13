import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';

/** Check syntax of every TypeScript source via native Node stripping. */
export function checkSyntax(rootDir) {
  const files = walk(rootDir, 'src', /\.ts$/);
  const failures = [];
  for (const file of files) {
    try {
      execFileSync(process.execPath, ['--check', file], { cwd: rootDir, encoding: 'utf8', stdio: 'pipe' });
    } catch (error) {
      failures.push({ file: relative(rootDir, file), message: String(error.stderr ?? error.message).trim() });
    }
  }
  return { ok: failures.length === 0, filesChecked: files.length, failures };
}

/** Validate all JSON configuration files in config/. */
export function checkConfigs(rootDir) {
  const files = walk(rootDir, 'config', /\.json$/);
  const failures = [];
  for (const file of files) {
    try {
      JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      failures.push({ file: relative(rootDir, file), message: (error).message });
    }
  }
  return { ok: failures.length === 0, filesChecked: files.length, failures };
}

/** Verify required documentation files and README sections exist. */
export function checkDocs(rootDir, docConfig) {
  const failures = [];
  for (const file of docConfig.requiredFiles ?? []) {
    if (!existsSync(join(rootDir, file))) failures.push({ file, message: 'Required documentation file is missing' });
  }
  const readmePath = join(rootDir, 'README.md');
  if (existsSync(readmePath)) {
    const readme = readFileSync(readmePath, 'utf8');
    for (const section of docConfig.requiredReadmeSections ?? []) {
      if (!readme.includes(section)) failures.push({ file: 'README.md', message: `Missing section: ${section}` });
    }
  }
  return { ok: failures.length === 0, failures };
}

/** Ensure no deprecated legacy Markdown files remain in the repository root. */
export function checkRootCleanup(rootDir, cleanupConfig) {
  const allowed = new Set(cleanupConfig.allowedRootMarkdown ?? ['README.md', 'CHANGELOG.md']);
  const entries = readdirSync(rootDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.md'))
    .map((entry) => entry.name);
  const unexpected = entries.filter((name) => !allowed.has(name));
  return {
    ok: unexpected.length === 0,
    unexpected,
    failures: unexpected.map((file) => ({ file, message: 'Deprecated root Markdown file should be removed or archived' })),
  };
}

function walk(rootDir, subDir, pattern) {
  const base = join(rootDir, subDir);
  if (!existsSync(base)) return [];
  const results = [];
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile() && pattern.test(entry.name)) results.push(full);
    }
  };
  visit(base);
  return results.sort();
}
