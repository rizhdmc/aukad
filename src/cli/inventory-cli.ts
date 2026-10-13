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

