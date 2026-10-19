# Changelog

All notable changes to this project are documented here.

## [0.1.0] - 2026-10-21

### Added

- 新增最小工程脚手架：`package.json`、`config/content-rules.json` 与 `src/` / `tests/` 目录。
- 实现 `src/core/inventory/`：文件名解析（年份、栏目、主题、来源）、规则校验、目录扫描、清单构建与 JSON 写入；对缺失年份、越界年份、疑似截断年份给出警告，对非法文件名记录结构化错误。
- 新增 `src/cli/inventory-cli.ts`：`inventory` 命令，支持 `--root`、`--config`、`--output`、`--strict`、`--dry-run`、`--help`。
- 生成基线 `content-manifest.json`（500 个 Markdown 文件，7 条警告）。
- 新增 `tests/parse-filename.test.ts`、`tests/inventory.test.ts`、`tests/cli.test.ts`，共 18 个单元测试。
- 补充 `README.md` 安装/运行说明与首条变更记录。
