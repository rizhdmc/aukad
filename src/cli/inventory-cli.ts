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
