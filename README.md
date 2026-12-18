<div align="center">

# BlueTerm

**基于 Rust + Tauri v2 + React 构建的现代化蓝色调服务器连接与运维工具**

[![Rust](https://img.shields.io/badge/Rust-1.89+-000000?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Tauri](https://img.shields.io/badge/Tauri-v2-24C8D8?logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

支持 **SSH / SFTP / 本地终端 / Telnet / RDP / 端口转发 / 实时监控面板 / 密钥库 / 快捷命令**，提供**浅蓝（默认）**与**深海蓝**双主题一键切换。

</div>

---

## 界面预览

### 1. 浅色模式 · 主机分组管理（默认主题）
支持按分组管理服务器、TCP 连通性批量测速、导入 `~/.ssh/config`、右键快捷操作菜单、以及在搜索框直接输入 `ssh user@ip:port` 回车快速连接。

![BlueTerm 浅色主机管理](docs/images/hosts-light.png)

### 2. 深色模式 · 深海蓝主题
标题栏右上角太阳/月亮按钮一键切换浅蓝 / 深海蓝主题，终端配色同步切换。

![BlueTerm 深色主机管理](docs/images/hosts-dark.png)

### 3. 服务器监控面板
独立监控视图，支持每 3s / 5s / 10s 自动采集多台主机 CPU、内存、网络收发实时折线图与磁盘占用。

![BlueTerm 服务器监控面板](docs/images/monitor-light.png)

---

## 核心功能

| 模块 | 功能说明 |
| :--- | :--- |
| **多协议连接** | 支持 **SSH**（密码、keyboard-interactive、本地私钥、密钥库引用）、**Telnet**、**RDP**（唤起 Windows `mstsc.exe`）、**本地终端**（PowerShell / CMD，基于 `portable-pty`） |
| **SFTP 文件管理** | 目录浏览、隐藏文件切换、新建文件/文件夹、重命名、修改权限（`chmod`）、分块上传/下载进度条、2MB 内文本文件在线编辑 |
| **服务器监控面板** | 独立 **监控** 视图，支持每 3s / 5s / 10s 自动采集多台主机 **CPU、内存、网络收发（↓/↑ KB/s）实时折线图** 与 **根分区磁盘占用** |
| **端口转发隧道** | 基于 SSH `direct-tcpip` 的本地端口转发管理，支持启停控制与活跃连接数显示 |
| **主机右键菜单** | 支持连接、复制 `IP:PORT`、复制连接名称、复制连接信息（含密码）、复制密码、编辑、克隆、复制并编辑、添加到监控面板、删除 |
| **密钥库与命令库** | 内置 Ed25519 密钥对生成器与私钥导入；支持快捷命令分类管理并在终端右侧抽屉一键发送 |
| **安全存储** | 本地配置与密码/私钥采用 **AES-256-GCM** 加密存储于 `%APPDATA%\BlueTerm\store.json` |
| **主题切换** | 标题栏右上角太阳/月亮按钮一键切换 **浅蓝（默认）** / **深海蓝**，设置中还提供钴蓝午夜、极光青蓝预设 |

---

## 常用快捷键

- `Ctrl + K`：打开全局快速搜索 / 命令面板（跳转主机、已打开标签或发送快捷命令）
- `Ctrl + F`：在当前终端内搜索输出内容
- **终端右键**：有选中文本时自动复制，无选中文本时自动粘贴
- **主机列表双击 / 右键**：双击直接连接，右键打开快捷操作菜单

---

## 技术架构

- **前端**：React 19 + TypeScript + Zustand + Vite 6 + `@xterm/xterm`（Fit / WebLinks / Search 插件）+ Lucide Icons
- **后端（Rust）**：
  - `russh 0.66`（`ring` 加密后端）+ `russh-sftp 4.0`
  - `portable-pty 0.9`（Windows ConPTY 本地终端）
  - `aes-gcm`（本地敏感凭证加密）
  - `tokio` 异步运行时 + Tauri v2 IPC

---

## 本地开发与打包

### 环境要求
- Rust 1.89+ (`x86_64-pc-windows-msvc`)
- Node.js 20+

### 运行命令

```bash
# 1. 安装前端依赖
npm install

# 2. 启动桌面端开发模式
npm run tauri:dev

# 3. 打包发布安装包
npm run tauri:build
```
