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

