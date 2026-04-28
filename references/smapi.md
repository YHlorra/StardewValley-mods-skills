# SMAPI — Stardew Modding API

SMAPI is the mod loader for Stardew Valley. It's **not a mod** — it's installed in the game root, not in `Mods/`. Without SMAPI, no mods work.

## Quick Facts

| 项目 | 值 |
|------|-----|
| Nexus | [mods/2400](https://www.nexusmods.com/stardewvalley/mods/2400) |
| GitHub | [Pathoschild/SMAPI](https://github.com/Pathoschild/SMAPI) |
| 文档 | [smapi.io](https://smapi.io) |
| 安装位置 | `<game-root>/` (next to `Stardew Valley.exe`) |
| 当前版本 (本地) | 4.5.2 |
| 框架 | .NET 6 (独立于游戏) |

## 文件布局

游戏根目录下 SMAPI 的关键文件：

```
Stardew Valley/
├── Stardew Valley.exe              # 原版游戏
├── StardewModdingAPI.exe           # SMAPI 启动器 (安装后才有)
├── StardewModdingAPI.dll           # SMAPI 核心
├── StardewModdingAPI.deps.json     # 从 Stardew Valley.deps.json 复制
├── StardewModdingAPI.xml           # 文档
├── StardewModdingAPI.runtimeconfig.json
└── Mods/                           # mod 目录
    └── SMAPI 4.0.8 installer/      # 旧安装器残留 (可删除)
```

## Steam 启动配置

### 设置方法

1. 运行 SMAPI 安装程序 (`install on Windows.bat`)
2. 安装完成后，**复制安装器显示的绿色文字**（自动生成正确路径）
3. Steam → 右键 Stardew Valley → 属性 → 启动选项
4. **粘贴** 到文本框中，替换原有内容

### 启动参数格式

```
"<游戏完整路径>\StardewModdingAPI.exe" %command%
```

**本地环境的正确命令：**
```
"<game-path>\StardewModdingAPI.exe" %command%
```

### 关键规则

- **引号必须** — 路径含空格时必须用双引号包裹
- **`%command%` 必须** — 告诉 Steam 在 SMAPI 初始化后启动实际游戏
- **不要手动输入** — 始终从 SMAPI 安装器复制（路径因系统而异）
- 如果 Steam 库在不同驱动器（如 `D:\`, `E:\`），路径相应改变

### 效果

配置后通过 Steam 启动 Stardew Valley 会：
- 自动加载 SMAPI + 所有 mods
- 保留 Steam 覆盖层 (Shift+Tab)
- 保留成就追踪
- 保留游戏时长统计

## 安装 SMAPI

### 首次安装

1. 从 [Nexus:2400](https://www.nexusmods.com/stardewvalley/mods/2400) 或 [GitHub Releases](https://github.com/Pathoschild/SMAPI/releases) 下载
2. 解压 zip → 运行 `install on Windows.bat`
3. 安装器自动检测游戏路径，复制 SMAPI 文件到游戏根目录
4. 复制安装器显示的绿色 Steam 启动参数 → 粘贴到 Steam 启动选项
5. **删除 Mods 目录下的 `SMAPI X.X.X installer` 文件夹**（安装完成后不再需要）

### 检查是否已安装

```bash
# 检查游戏根目录是否有 SMAPI 启动器
ls "<game-path>/StardewModdingAPI.exe"
ls "<game-path>/StardewModdingAPI.dll"

# 读取版本
powershell -c "(Get-Item '<game-path>/StardewModdingAPI.dll').VersionInfo.ProductVersion"
```

### 读取 SMAPI 日志确认 mod 加载状态

SMAPI 启动日志包含大量有价值信息：

```
[SMAPI] SMAPI 4.5.2 with Stardew Valley 1.6.15 build 24356 on Windows 11
[SMAPI] Mods go here: <game-path>\Mods
[SMAPI] Loaded 17 mods:
...
[SMAPI] You can update 1 mod:
[SMAPI]    UI Info Suite 2 2.3.7: https://github.com/Annosz/UIInfoSuite2/releases (you have 2.3.4)
```

最后一行直接告诉你哪些 mod 有更新可用 — 这是最有用的单行信息。

## 更新 SMAPI

### 通过 stardew-mod-kit（推荐）

```bash
# 检查 SMAPI 状态
node scripts/bin/cli.js setup-smapi --check

# 安装/更新 SMAPI
node scripts/bin/cli.js setup-smapi --path "<game-path>"
```

流程：检测本地版本 → 获取 GitHub 最新 release → 下载 `SMAPI-x.x.x-installer.zip` → 解压 → 运行官方安装器 → 解析 Steam 启动参数输出 → 清理 Mods/ 下旧安装器残留。

安装器自动检测游戏路径并复制 SMAPI 文件到游戏根目录。安装完成后输出 Steam 启动选项供用户配置。

### 手动更新

1. 从 [Nexus:2400](https://www.nexusmods.com/stardewvalley/mods/2400) 或 [GitHub](https://github.com/Pathoschild/SMAPI/releases) 下载最新版
2. 解压 → 运行 `install on Windows.bat`
3. 安装器会检测已有 SMAPI 并覆盖更新
4. **不需要** 重新配置 Steam 启动选项（路径不变）

### 方法 3：通过 stardew-mod-kit（推荐）

```bash
node scripts/bin/cli.js setup-smapi --check   # 检查状态
node scripts/bin/cli.js setup-smapi            # 安装/更新
```

stardew-mod-kit 的 `setup-smapi` 子命令自动完成：版本检查 → GitHub 下载 → 解压 → 运行官方安装器 → 解析 Steam 启动参数 → 清理旧安装器残留。

## stardew-mod-kit 如何利用 SMAPI 信息

### 从 SMAPI 日志初始化路径

SMAPI 启动日志是**最可靠的路径发现源**：

```
[SMAPI] Mods go here: <path>    → MODS_DIR
[SMAPI] SMAPI X.Y.Z with Stardew Valley A.B.C  → SMAPI 版本 + 游戏版本
[SMAPI] Loaded N mods:          → 完整 mod 列表 + 精确版本
[SMAPI] You can update N mods:  → 直接知道哪些 mod 需要更新
```

当用户能提供 SMAPI 日志时，跳过 `scan` 的大部分工作 — 日志已经给出了精确的 mod 名称和版本。

### 解析 "You can update" 行

```
[SMAPI] You can update 1 mod:
[SMAPI]    UI Info Suite 2 2.3.7: https://github.com/Annosz/UIInfoSuite2/releases (you have 2.3.4)
```

格式：`<ModName> <remoteVersion>: <url> (you have <localVersion>)`

直接解析出：mod名 → 远程版本 → 下载URL → 本地版本。比 stardew-mod-kit 的 check 更快，因为 SMAPI 在游戏启动时已经做了版本检查。

## SMAPI 游戏内命令

在 SMAPI 控制台（游戏运行时）可以输入：

| 命令 | 效果 |
|------|------|
| `help` | 列出所有命令 |
| `reload_i18n` | 重新加载翻译文件 |
| `list_items` | 列出游戏中的所有物品 ID |

## 常见问题

### Mods 目录下有两个 SMAPI 文件夹？
- `SMAPI 4.0.8 installer/` — 旧安装器残留，**可以安全删除**
- SMAPI 实际安装在游戏根目录，不在 Mods 里

### Steam 启动后不加载 mods？
- 检查启动选项是否包含正确的完整路径
- 检查引号是否配对
- 检查 `%command%` 是否在引号**外面**

### SMAPI 报 "mods go here" 找不到？
- SMAPI 始终从 `<game-root>/Mods` 加载
- 不能自定义 Mods 目录位置（不像某些其他游戏）
