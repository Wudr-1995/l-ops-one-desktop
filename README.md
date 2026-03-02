# l-ops-one Desktop

**l-ops (律运) One** - 专业的法律案件管理桌面应用程序，专为律师和法务人员设计。

![应用图标](build-assets/logo.svg)

> 一个专业、高效的法律案件管理解决方案，支持macOS、Windows和Linux平台。

## 功能特性

- 📁 **案件管理**: 创建、编辑、归档案件，支持多种案件类型
- ⏰ **时间轴管理**: 交互式可视化时间轴，跟踪案件关键节点
- 🔔 **智能提醒**: 自动提醒重要截止日期和硬性期限
- 🏷️ **标签分类**: 灵活的案件分类和标签系统
- 🔍 **快速搜索**: 全文搜索案件信息和筛选功能
- 📊 **数据分析**: 案件统计、进度跟踪和报表生成
- 💾 **数据安全**: 本地SQLite数据库，数据完全自主控制
- 🔄 **数据备份**: YAML格式的案件数据导入导出功能
- 📋 **模板系统**: 预设7种常见案件类型模板
- 🎨 **用户体验**: 专为律师工作流程优化的界面设计

## 系统要求

### macOS
- macOS 10.15 (Catalina) 或更高版本
- 支持Intel和Apple Silicon (M1/M2/M3)
- 最低内存要求: 4GB RAM

### Windows
- Windows 10 或更高版本
- 支持x64和x86架构
- 最低内存要求: 4GB RAM

### Linux
- Ubuntu 18.04+ / CentOS 8+ / Fedora 32+
- 支持x64架构
- 最低内存要求: 4GB RAM

## 支持的案件类型模板

1. **民事一审标准流程（普通程序）** - 完整的民事诉讼各阶段管理
2. **刑事辩护标准流程** - 侦查、起诉、审判各阶段跟踪
3. **仲裁案件标准流程** - 商事仲裁完整流程管理
4. **行政争议处理流程** - 行政复议和行政诉讼
5. **劳动争议处理流程** - 劳动仲裁和劳动诉讼
6. **强制执行程序流程** - 执行程序各环节管理
7. **婚姻家事案件流程** - 家事案件专业流程

## 开发环境搭建

### 前置要求
- Node.js 16.0 或更高版本
- npm 或 yarn

### 安装依赖
```bash
cd desktop
npm install
```

### 开发模式运行
```bash
# 启动开发服务器
npm run dev
```

这将同时启动React开发服务器和Electron应用。

### 单独启动组件
```bash
# 只启动React开发服务器
npm run start-react

# 只启动Electron (需要React服务器运行)
npm start
```

## 构建和打包

### macOS应用打包
```bash
# 构建macOS应用
npm run build-mac

# 或使用脚本
./scripts/build-mac.sh
```

生成的文件:
- `dist/律运 One-1.0.0.dmg` - 安装包
- `dist/mac/律运 One.app` - 应用程序

### Windows应用打包
```bash
# 构建Windows应用
npm run build-win

# 或使用脚本 (在Windows上)
scripts\build-win.bat
```

生成的文件:
- `dist/律运 One Setup 1.0.0.exe` - 安装程序
- `dist/win-unpacked/` - 解压版应用

### 所有平台打包
```bash
npm run dist
```

## 项目结构

```
desktop/
├── src/
│   ├── main.js              # Electron主进程
│   ├── preload.js           # 预加载脚本
│   ├── App.js               # React应用入口
│   ├── components/          # React组件
│   ├── services/            # 业务逻辑服务
│   └── database/            # 数据库相关
├── public/                  # 静态资源
├── build/                   # React构建输出
├── dist/                    # Electron打包输出
├── scripts/                 # 构建脚本
└── build-assets/           # 应用图标等资源
```

## 开发指南

### 数据库操作
```javascript
// 在渲染进程中使用数据库
const result = await window.electronAPI.dbQuery('SELECT * FROM cases');
const singleRow = await window.electronAPI.dbGet('SELECT * FROM cases WHERE id = ?', [id]);
await window.electronAPI.dbExec('INSERT INTO cases ...', [params]);
```

### 文件操作
```javascript
// 读取文件
const result = await window.electronAPI.readFile(filePath);

// 写入文件
await window.electronAPI.writeFile(filePath, data);
```

### 系统对话框
```javascript
// 显示消息框
await window.electronAPI.showMessageBox({
  type: 'info',
  title: '提示',
  message: '操作成功',
  buttons: ['确定']
});

// 文件选择对话框
const result = await window.electronAPI.showOpenDialog({
  properties: ['openFile'],
  filters: [{ name: 'JSON文件', extensions: ['json'] }]
});
```

## 调试

### 开发者工具
- macOS: `Cmd + Option + I`
- Windows: `Ctrl + Shift + I`

### 日志查看
- 主进程日志：终端输出
- 渲染进程日志：开发者工具Console

### 数据库位置
- macOS: `~/Library/Application Support/l-ops-one-desktop/l-ops-one.db`
- Windows: `%APPDATA%\l-ops-one-desktop\l-ops-one.db`

## 常见问题

### 1. 应用启动失败
- 检查Node.js版本
- 删除node_modules重新安装依赖
- 检查系统权限设置

### 2. 数据库错误
- 检查用户数据目录权限
- 删除数据库文件重新初始化

### 3. 打包失败
- 确保所有依赖正确安装
- 检查平台特定的构建工具

## 更新日志

### v1.0.0 (2025-07-29)
- 初始版本发布
- 基础案件管理功能
- 时间轴可视化
- macOS和Windows支持

## 许可证

MIT License

## 技术支持

如遇问题，请提交Issue或联系开发团队。