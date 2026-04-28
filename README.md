# StardewValley-mods-skills · 星露谷 Mod 更新助手

> Claude Code skill — 用自然语言管理 Stardew Valley mod 的更新与安装。
>
> Claude Code skill for managing Stardew Valley mod updates and installation through natural language.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)
![Platform: Windows | macOS | Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org/)
[![Powered by OpenCLI](https://img.shields.io/badge/powered%20by-OpenCLI-blueviolet)](https://github.com/jackwener/opencli)
[![SMAPI](https://img.shields.io/badge/SMAPI-LGPL%203.0-orange)](https://github.com/Pathoschild/SMAPI)

## 目录 · Table of Contents

- [简介 · Introduction](#简介--introduction)
- [功能 · Features](#功能--features)
- [前置要求 · Prerequisites](#前置要求--prerequisites)
- [安装 · Installation](#安装--installation)
- [使用方法 · Usage](#使用方法--usage)
- [工作流程 · How It Works](#工作流程--how-it-works)
- [参考文档 · References](#参考文档--references)
- [致谢 · Acknowledgments](#致谢--acknowledgments)
- [许可证 · License](#许可证--license)

## 简介 · Introduction

这是一个 **Claude Code skill**，让你直接用中文（或英文）与 Claude 对话来管理 Stardew Valley mod。

> This is a **Claude Code skill** that lets you manage Stardew Valley mods through natural conversation with Claude (in Chinese or English).

**触发短语 / Trigger phrases:**

- `更新星露谷mod` / `检查mod更新` / `update stardew mods`
- `安装星露谷mod` / `install stardew mod`
- `升级SMAPI` / `setup smapi`

Claude 会自动：扫描本地 mod → 检查 Nexus/GitHub 更新 → 下载 → 解压替换 → git 提交。全程对话式交互。

> Claude automatically scans local mods → checks Nexus/GitHub for updates → downloads → extracts → replaces → git commits. All through conversation.

## 功能 · Features

- 🔍 **自动扫描** — 递归发现 Mods 目录下所有 mod，支持 SVE 等嵌套子 mod 结构
- 📋 **版本检查** — 对比本地与 Nexus/GitHub 最新版本
- 📥 **一键更新** — Nexus mod 通过浏览器自动化下载 (4 种 UI 路径自适应)，GitHub mod 通过 API 获取
- 🆕 **安装新 mod** — 只需提供 Nexus mod ID，自动完成下载→解压→放置→git 提交
- ⏪ **Git 回滚** — 基于 git 历史的版本回滚
- 🧩 **SMAPI 管理** — 检测、安装、更新 SMAPI mod 加载器，自动配置 Steam 启动项
- 🌐 **双语交互** — 中文/English 均可触发

## 前置要求 · Prerequisites

使用此 skill 之前，请确保以下环境已就绪：

| 依赖 | 版本 | 用途 |
|------|------|------|
| [Claude Code](https://claude.ai/code) | latest | Skill 运行平台 |
| [OpenCLI](https://github.com/jackwener/opencli) | v1.7.8+ | Nexus 浏览器自动化 |
| [Chrome](https://www.google.com/chrome/) | any | OpenCLI 浏览器引擎 |
| [Node.js](https://nodejs.org/) | v18+ | CLI 运行时 |
| [Git](https://git-scm.com/) | any | 版本管理 & 回滚 |
| [SMAPI](https://smapi.io) | 4.x | Stardew Valley mod 加载器 |

## 安装 · Installation

### 1. 安装此 skill

```bash
git clone https://github.com/<your-org>/StardewValley-mods-skills.git
cp -r StardewValley-mods-skills/ <your-project>/.claude/skills/
```

### 2. 安装依赖

```bash
cd <claude-project>/.claude/skills/StardewValley-mods-skills/scripts
npm install
```

### 3. 配置下载目录

```bash
cp scripts/.env.example scripts/.env
# 编辑 scripts/.env，设置 STARDEW_MOD_KIT_DOWNLOAD_DIR 为你的浏览器下载目录
```

### 4. 环境初始化

在 Claude Code 对话中直接说「更新星露谷mod」，skill 会自动引导完成：

- 游戏路径发现（Steam 注册表 → 常规路径 → 手动输入）
- Mods 目录定位（默认 `<game-path>/Mods`）
- OpenCLI 浏览器连接验证
- Nexus Mods 登录状态检查
- SMAPI 安装状态检查与安装

所有路径动态检测，无硬编码。

## 使用方法 · Usage

在 Claude Code 对话中直接说：

```
# 检查所有 mod 更新
"检查mod更新" / "check mod updates"

# 更新特定 mod
"更新 Lookup Anything" / "update Lookup Anything"

# 安装新 mod
"安装 Nexus:518" / "install Chests Anywhere"

# 管理 SMAPI
"检查SMAPI" / "升级SMAPI" / "setup smapi"

# 回滚 mod
"回滚 UI Info Suite 2" / "rollback UI Info Suite 2"
```

Claude 会自动处理剩余流程。

## 工作流程 · How It Works

```
用户对话触发 → skill 路由 → 初始化 (init.md)
  → 扫描 mods (scanner.js) → 版本检查 (checker.js)
  → 下载 (GitHub API / OpenCLI 浏览器) → 解压替换 (updater.js)
  → git 提交 → 报告结果
```

### Nexus 下载的 4 种 UI 路径

Nexus Mods 新旧 UI 混用，skill 自动检测并适配：

| 路径 | 特征 | 状态 |
|------|------|------|
| A — 旧 UI 弹窗 | Magnific Popup 弹窗 | 完全自动化 |
| B — 直接跳转 | 无弹窗，直接到文件页 | 完全自动化 |
| C — download-modal | Web Component 新 UI | 前2步需手动 |
| D — files tab 列表 | 多文件选择 | 完全自动化 |

详见 [references/nexus-ui-paths.md](references/nexus-ui-paths.md)。

## 参考文档 · References

| 文档 | 内容 |
|------|------|
| [SKILL.md](SKILL.md) | Skill 入口 & 命令速查 |
| [init.md](references/init.md) | 初始化 & 路径发现 |
| [nexus-ui-paths.md](references/nexus-ui-paths.md) | Nexus 4 种 UI 路径详解 |
| [smapi.md](references/smapi.md) | SMAPI 安装/更新/Steam 配置 |
| [manifest-parsing.md](references/manifest-parsing.md) | manifest.json 解析规则 |
| [install-new-mod.md](references/install-new-mod.md) | 从 Nexus ID 安装新 mod |
| [error-recovery.md](references/error-recovery.md) | 已知错误 & 修复方案 |
| [real-mods-reference.md](references/real-mods-reference.md) | 真实 mod 案例对照 |
| [mod-id-lookup.md](references/mod-id-lookup.md) | 260+ mod 的 Nexus ID 速查 |

## 致谢 · Acknowledgments

此 skill 基于以下优秀开源项目构建：

> This skill is built upon the following excellent open-source projects:

| 项目 Project | 作者 Author | 许可证 License | 用途 Role |
|--------------|-------------|----------------|-----------|
| [OpenCLI](https://github.com/jackwener/opencli) | [jackwener](https://github.com/jackwener) | [Apache 2.0](https://github.com/jackwener/opencli/blob/main/LICENSE) | 浏览器自动化引擎，驱动 Nexus Mods 下载流程 |
| [SMAPI](https://github.com/Pathoschild/SMAPI) | [Pathoschild](https://github.com/Pathoschild) | [LGPL 3.0](https://github.com/Pathoschild/SMAPI/blob/develop/LICENSE.txt) | Stardew Valley mod 加载器 |
| [semver](https://github.com/npm/node-semver) | npm Inc. | [ISC](https://github.com/npm/node-semver/blob/main/LICENSE) | 语义化版本号比较 |

特别感谢 **Pathoschild** 创造 SMAPI，让 Stardew Valley mod 生态成为可能，以及 **jackwener** 创造 OpenCLI，让浏览器自动化交互变得简洁优雅。

> Special thanks to **Pathoschild** for creating SMAPI, which makes the Stardew Valley mod ecosystem possible, and to **jackwener** for creating OpenCLI, which makes browser automation clean and elegant.

## 许可证 · License

此 skill 文档和配置基于 [MIT](./LICENSE) 许可证。

Skill 所依赖的第三方项目受其各自许可证保护（SMAPI: LGPL 3.0, OpenCLI: Apache 2.0, semver: ISC）。

> This skill's documentation and configuration are licensed under [MIT](./LICENSE). Third-party dependencies are covered by their respective licenses.
