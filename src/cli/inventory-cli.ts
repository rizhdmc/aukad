import { parseArgs } from 'node:util';
import { buildManifest, loadRules, runInventory } from '../core/inventory/index.ts';

const HELP = `Usage: node src/cli/inventory-cli.ts [options]

Scan Markdown files in the root directory and generate content-manifest.json.

Options:
  --root <dir>       Override content root directory
  --config <path>    Rules config path (default: config/content-rules.json)
  --output <path>    Manifest output path (default: from config)
  --strict           Exit with code 1 when any file fails to parse
  --dry-run          Print summary without writing the manifest
  --help, -h         Show this help
`;

interface CliOptions {
  root?: string;
  config: string;
  output?: string;
  strict: boolean;
  dryRun: boolean;
  help: boolean;
}

export function parseCliArgs(argv: string[]): CliOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      root: { type: 'string' },
      config: { type: 'string', default: 'config/content-rules.json' },
      output: { type: 'string' },
      strict: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowPositionals: false,
  });
  return {
    root: values.root,
    config: values.config ?? 'config/content-rules.json',
    output: values.output,
    strict: values.strict ?? false,
    dryRun: values['dry-run'] ?? false,
    help: values.help ?? false,
  };
}

export function main(argv: string[] = process.argv.slice(2)): number {
  let options: CliOptions;
  try {
    options = parseCliArgs(argv);
  } catch (error) {
    process.stderr.write(`Invalid arguments: ${(error as Error).message}\n${HELP}`);
    return 2;
  }

  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }

  try {
    const rules = loadRules(options.config);
    const strict = options.strict || rules.strict;
    if (options.dryRun) {
      const manifest = buildManifest(rules, { rootDir: options.root });
      process.stdout.write(formatSummary(manifest, 'dry-run') + '\n');
      return strict && manifest.errors.length > 0 ? 1 : 0;
    }

    const manifest = runInventory({
      configPath: options.config,
      rootDir: options.root,
      outputPath: options.output,
    });
    process.stdout.write(formatSummary(manifest, options.output ?? rules.outputPath) + '\n');
    return strict && manifest.errors.length > 0 ? 1 : 0;
  } catch (error) {
    process.stderr.write(`Inventory failed: ${(error as Error).message}\n`);
    return 1;
  }
}

function formatSummary(manifest: { stats: { totalFiles: number; parsed: number; skipped: number; warningCount: number } }, target: string): string {
  const s = manifest.stats;
  return `Inventory: ${s.totalFiles} files, ${s.parsed} parsed, ${s.skipped} skipped, ${s.warningCount} warnings -> ${target}`;
}

if (process.argv[1] && process.argv[1].endsWith('inventory-cli.ts')) {
  process.exitCode = main();
}
