# aukad Content Inventory

零依赖的 Markdown 内容清单脚手架：扫描根目录的全部 Markdown 文件，依据文件名解析年份、栏目、主题与来源，输出 `content-manifest.json`。

## 目录结构

```
.
├── config/content-rules.json       # 命名规则与输入输出配置
├── src/
│   ├── cli/inventory-cli.ts        # CLI 入口
│   └── core/inventory/
│       ├── index.ts                # 模块导出
│       ├── types.ts                # 类型定义
│       ├── parse-filename.ts       # 文件名解析与规则校验
│       └── inventory.ts            # 扫描、清单构建与写入
├── tests/                          # 单元测试（node --test）
├── content-manifest.json           # 生成的清单产物
├── README.md
└── CHANGELOG.md
```

## 环境要求

- Node.js >= 22.18（支持 `--experimental-strip-types` 内建能力 / 原生运行 `.ts`）

无需安装第三方依赖。

## 安装

克隆仓库并进入目录即可（无需 `npm install`）：

```bash
git clone <repository-url>
cd aukad
```

## 运行

```bash
npm run inventory
# 等价于：node src/cli/inventory-cli.ts
```

可用选项：

| 选项 | 说明 |
| --- | --- |
| `--root <dir>` | 覆盖扫描根目录 |
| `--config <path>` | 规则配置文件路径（默认 `config/content-rules.json`） |
| `--output <path>` | 清单输出路径（默认读取配置中的 `outputPath`） |
| `--strict` | 存在无法解析文件时以退出码 1 结束 |
| `--dry-run` | 仅输出统计摘要，不写文件 |
| `--help`, `-h` | 显示帮助 |

示例：

```bash
node src/cli/inventory-cli.ts --dry-run --strict
node src/cli/inventory-cli.ts --root . --output ./content-manifest.json
```

## 文件名约定

默认格式：`<年份><栏目>：<主题>-<来源>.md`（来源分隔符按最后一个 `-` 切分，主题中允许包含 `-`）。

- 年份：4 位数字，范围 `[2000, 2100]`，缺失或越界时记录警告而非丢弃文件
- 栏目、主题、来源：均不能为空
- 分隔符与范围可在 `config/content-rules.json` 中调整

## 清单结构

`content-manifest.json` 包含：

- `version` / `rulesVersion` / `generatedAt` / `rootDir`：元信息
- `items[]`：每个文件的 `file`、`year`、`column`、`topic`、`source`、`warnings`
- `errors[]`：解析失败的文件及错误码（`malformed_filename`、`empty_field`、`invalid_extension`、`empty_filename`）
- `stats`：总数、成功/跳过数、警告数及 `byYear` / `byColumn` / `bySource` 分组统计

## 测试

```bash
npm test
# 等价于：node --test tests/*.test.ts
```
