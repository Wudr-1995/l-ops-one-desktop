const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const isDev = require('electron-is-dev');
const { autoUpdater } = require('electron-updater');
const DatabaseService = require('./database/database');

// 安全地加载logger，避免打包后的路径问题
let logger;
try {
  logger = require('./utils/logger');
} catch (error) {
  // 如果无法加载logger，使用fallback
  logger = {
    info: (...args) => console.log('[INFO]', ...args),
    warn: (...args) => console.warn('[WARN]', ...args),
    error: (...args) => console.error('[ERROR]', ...args)
  };
}

// 保持对主窗口的全局引用
let mainWindow;

// 创建主窗口
function createWindow() {
  // 创建浏览器窗口
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 1000,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: !isDev
    },
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    show: false, // 先不显示，等待ready-to-show事件
    icon: path.join(__dirname, '../build-assets/icon.png')
  });

  // 加载应用
  const startUrl = isDev 
    ? 'http://localhost:3000' 
    : `file://${path.join(__dirname, '../build/index.html')}`;
  
  mainWindow.loadURL(startUrl);

  // 窗口准备好后显示
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    
    // 开发模式下打开开发者工具
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });

  // 窗口关闭时的处理
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 处理外部链接
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // 设置菜单
  createMenu();
}

// 创建应用菜单
function createMenu() {
  const isMac = process.platform === 'darwin';
  
  const template = [
    // macOS应用菜单
    ...(isMac ? [{
      label: app.getName(),
      submenu: [
        { label: '关于 律运 One', role: 'about' },
        { type: 'separator' },
        { label: '服务', role: 'services' },
        { type: 'separator' },
        { label: '隐藏 律运 One', accelerator: 'Command+H', role: 'hide' },
        { label: '隐藏其他', accelerator: 'Command+Shift+H', role: 'hideothers' },
        { label: '显示全部', role: 'unhide' },
        { type: 'separator' },
        { label: '退出', accelerator: 'Command+Q', role: 'quit' }
      ]
    }] : []),
    
    // 文件菜单
    {
      label: '文件',
      submenu: [
        {
          label: '新建案件',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            mainWindow.webContents.send('menu-new-case');
          }
        },
        { type: 'separator' },
        {
          label: '导入数据',
          click: async () => {
            const result = await dialog.showOpenDialog(mainWindow, {
              properties: ['openFile'],
              filters: [
                { name: 'JSON文件', extensions: ['json'] },
                { name: '所有文件', extensions: ['*'] }
              ]
            });
            
            if (!result.canceled && result.filePaths.length > 0) {
              mainWindow.webContents.send('menu-import-data', result.filePaths[0]);
            }
          }
        },
        {
          label: '导出数据',
          click: async () => {
            const result = await dialog.showSaveDialog(mainWindow, {
              defaultPath: 'l-ops-one-backup.json',
              filters: [
                { name: 'JSON文件', extensions: ['json'] }
              ]
            });
            
            if (!result.canceled) {
              mainWindow.webContents.send('menu-export-data', result.filePath);
            }
          }
        },
        { type: 'separator' },
        ...(isMac ? [] : [{ label: '退出', accelerator: 'Ctrl+Q', role: 'quit' }])
      ]
    },
    
    // 编辑菜单
    {
      label: '编辑',
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
        { label: '重做', accelerator: 'Shift+CmdOrCtrl+Z', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', accelerator: 'CmdOrCtrl+X', role: 'cut' },
        { label: '复制', accelerator: 'CmdOrCtrl+C', role: 'copy' },
        { label: '粘贴', accelerator: 'CmdOrCtrl+V', role: 'paste' },
        { label: '全选', accelerator: 'CmdOrCtrl+A', role: 'selectall' }
      ]
    },
    
    // 查看菜单
    {
      label: '查看',
      submenu: [
        { label: '重新加载', accelerator: 'CmdOrCtrl+R', role: 'reload' },
        { label: '强制重新加载', accelerator: 'CmdOrCtrl+Shift+R', role: 'forceReload' },
        { label: '开发者工具', accelerator: process.platform === 'darwin' ? 'Alt+Command+I' : 'Ctrl+Shift+I', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: '实际大小', accelerator: 'CmdOrCtrl+0', role: 'resetZoom' },
        { label: '放大', accelerator: 'CmdOrCtrl+Plus', role: 'zoomIn' },
        { label: '缩小', accelerator: 'CmdOrCtrl+-', role: 'zoomOut' },
        { type: 'separator' },
        { label: '全屏', accelerator: process.platform === 'darwin' ? 'Ctrl+Command+F' : 'F11', role: 'togglefullscreen' }
      ]
    },
    
    // 窗口菜单
    {
      label: '窗口',
      submenu: [
        { label: '最小化', accelerator: 'CmdOrCtrl+M', role: 'minimize' },
        { label: '关闭', accelerator: 'CmdOrCtrl+W', role: 'close' },
        ...(isMac ? [
          { type: 'separator' },
          { label: '前置全部窗口', role: 'front' }
        ] : [])
      ]
    },
    
    // 帮助菜单
    {
      label: '帮助',
      submenu: [
        {
          label: '关于律运 One',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: '关于律运 One',
              message: '律运 One',
              detail: `版本: ${app.getVersion()}\n专业的法律案件管理应用\n\n© 2025 l-ops team`,
              buttons: ['确定']
            });
          }
        },
        {
          label: '用户手册',
          click: () => {
            shell.openExternal('https://github.com/l-ops/one/wiki');
          }
        },
        {
          label: '反馈问题',
          click: () => {
            shell.openExternal('https://github.com/l-ops/one/issues');
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// IPC事件处理
ipcMain.handle('app-version', () => {
  return app.getVersion();
});

ipcMain.handle('show-message-box', async (event, options) => {
  const result = await dialog.showMessageBox(mainWindow, options);
  return result;
});

ipcMain.handle('show-save-dialog', async (event, options) => {
  const result = await dialog.showSaveDialog(mainWindow, options);
  return result;
});

ipcMain.handle('show-open-dialog', async (event, options) => {
  const result = await dialog.showOpenDialog(mainWindow, options);
  return result;
});

// 数据库相关IPC处理
ipcMain.handle('db-init', async () => {
  try {
    await DatabaseService.initialize();
    return { success: true };
  } catch (error) {
    logger.error('数据库初始化失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-query', async (event, sql, params) => {
  try {
    const result = await DatabaseService.all(sql, params);
    return { success: true, data: result };
  } catch (error) {
    logger.error('数据库查询失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-get', async (event, sql, params) => {
  try {
    const result = await DatabaseService.get(sql, params);
    return { success: true, data: result };
  } catch (error) {
    logger.error('数据库查询失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-exec', async (event, sql, params) => {
  try {
    const result = await DatabaseService.run(sql, params);
    return { success: true, data: result };
  } catch (error) {
    logger.error('数据库执行失败:', error);
    return { success: false, error: error.message };
  }
});

// 文件操作IPC处理
ipcMain.handle('read-file', async (event, filePath) => {
  try {
    const fs = require('fs');
    const data = fs.readFileSync(filePath, 'utf8');
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('write-file', async (event, filePath, data) => {
  try {
    const fs = require('fs');
    fs.writeFileSync(filePath, data, 'utf8');
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// YAML模板配置相关IPC处理
ipcMain.handle('load-yaml-templates', async () => {
  try {
    const TemplateConfigService = require('./services/templateConfigService');
    const config = TemplateConfigService.loadTemplatesFromYAML();
    return { success: true, data: config };
  } catch (error) {
    logger.error('加载YAML模板失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('export-templates-yaml', async (event, templates, outputPath, metadata) => {
  try {
    const TemplateConfigService = require('./services/templateConfigService');
    TemplateConfigService.exportTemplatesToYAML(templates, outputPath, metadata);
    return { success: true, path: outputPath };
  } catch (error) {
    logger.error('导出YAML模板失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('import-yaml-templates', async (event, filePath) => {
  try {
    const TemplateConfigService = require('./services/templateConfigService');
    const config = TemplateConfigService.loadTemplatesFromYAML(filePath);
    const templates = TemplateConfigService.convertToDbFormat(config);
    return { success: true, data: { config, templates } };
  } catch (error) {
    logger.error('导入YAML模板失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-template-file-info', async () => {
  try {
    const TemplateConfigService = require('./services/templateConfigService');
    const info = TemplateConfigService.getTemplateFileInfo();
    return { success: true, data: info };
  } catch (error) {
    logger.error('获取模板文件信息失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('backup-template-config', async (event, backupDir) => {
  try {
    const TemplateConfigService = require('./services/templateConfigService');
    const backupPath = TemplateConfigService.backupCurrentConfig(backupDir);
    return { success: true, path: backupPath };
  } catch (error) {
    logger.error('备份模板配置失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('open-template-editor', async () => {
  try {
    const TemplateConfigService = require('./services/templateConfigService');
    const templatePath = TemplateConfigService.templateFilePath;
    
    // 使用系统默认编辑器打开YAML文件
    const { shell } = require('electron');
    await shell.openPath(templatePath);
    
    return { success: true, path: templatePath };
  } catch (error) {
    logger.error('打开模板编辑器失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('reload-templates-from-yaml', async () => {
  try {
    // 重新初始化数据库以加载新的模板配置
    await DatabaseService.insertDefaultData();
    return { success: true };
  } catch (error) {
    logger.error('重新加载模板失败:', error);
    return { success: false, error: error.message };
  }
});

// 🔧 新增：案件时间轴YAML相关IPC处理
ipcMain.handle('export-case-yaml', async (event, caseId, outputPath) => {
  try {
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const yamlPath = await CaseTimelineYamlService.exportCaseToYamlFile(caseId, outputPath);
    return { success: true, path: yamlPath };
  } catch (error) {
    logger.error('导出案件YAML失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('import-case-yaml', async (event, yamlFilePath, overwriteExisting) => {
  try {
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const caseId = await CaseTimelineYamlService.importCaseFromYamlFile(yamlFilePath, overwriteExisting);
    return { success: true, caseId };
  } catch (error) {
    logger.error('导入案件YAML失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('sync-case-to-yaml', async (event, caseId) => {
  try {
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const success = await CaseTimelineYamlService.syncDatabaseToYaml(caseId);
    return { success };
  } catch (error) {
    logger.error('同步案件到YAML失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('sync-yaml-to-case', async (event, caseId) => {
  try {
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const success = await CaseTimelineYamlService.syncYamlToDatabase(caseId);
    return { success };
  } catch (error) {
    logger.error('同步YAML到案件失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('case-yaml-exists', async (event, caseId) => {
  try {
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const exists = CaseTimelineYamlService.caseYamlExists(caseId);
    return { success: true, exists };
  } catch (error) {
    logger.error('检查案件YAML文件失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('delete-case-yaml', async (event, caseId) => {
  try {
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const deleted = CaseTimelineYamlService.deleteCaseYaml(caseId);
    return { success: deleted };
  } catch (error) {
    logger.error('删除案件YAML文件失败:', error);
    return { success: false, error: error.message };
  }
});

// 彻底删除所有案件数据
ipcMain.handle('delete-all-cases', async (event) => {
  try {
    logger.info('开始彻底删除所有案件数据...');
    
    // 删除所有时间轴节点
    const deletedNodes = DatabaseService.run('DELETE FROM timeline_nodes');
    logger.info(`删除了 ${deletedNodes.changes} 个时间轴节点`);
    
    // 删除所有案件
    const deletedCases = DatabaseService.run('DELETE FROM cases');
    logger.info(`删除了 ${deletedCases.changes} 个案件记录`);
    
    // 清理所有YAML文件
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const yamlCaseIds = CaseTimelineYamlService.getAllCaseYamlFiles();
    let deletedYamlCount = 0;
    yamlCaseIds.forEach(caseId => {
      try {
        CaseTimelineYamlService.deleteCaseYaml(caseId);
        deletedYamlCount++;
      } catch (error) {
        logger.warn(`删除YAML文件失败 ${caseId}:`, error);
      }
    });
    logger.info(`删除了 ${deletedYamlCount} 个YAML文件`);
    
    return { 
      success: true, 
      data: { 
        deletedCases: deletedCases.changes, 
        deletedNodes: deletedNodes.changes,
        deletedYamlFiles: deletedYamlCount
      } 
    };
  } catch (error) {
    logger.error('彻底删除所有案件失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-all-case-yamls', async () => {
  try {
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const caseIds = CaseTimelineYamlService.getAllCaseYamlFiles();
    return { success: true, data: caseIds };
  } catch (error) {
    logger.error('获取案件YAML文件列表失败:', error);
    return { success: false, error: error.message };
  }
});

// 🔧 新增：批量案件YAML操作
ipcMain.handle('export-cases-batch', async (event, caseIds, outputPath) => {
  try {
    logger.info(`批量导出 ${caseIds.length} 个案件到: ${outputPath}`);
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const result = await CaseTimelineYamlService.exportMultipleCasesToYaml(caseIds, outputPath);
    logger.info('批量导出成功:', result);
    return { success: true, data: result };
  } catch (error) {
    logger.error('批量导出案件失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('export-all-cases', async (event, outputPath) => {
  try {
    logger.info(`导出全部案件到: ${outputPath}`);
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const result = await CaseTimelineYamlService.exportAllCasesToYaml(outputPath);
    logger.info('导出全部案件成功:', result);
    return { success: true, data: result };
  } catch (error) {
    logger.error('导出全部案件失败:', error);
    return { success: false, error: error.message };
  }
});

// 预检查YAML文件冲突
ipcMain.handle('precheck-yaml-conflicts', async (event, yamlFilePath) => {
  try {
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const result = await CaseTimelineYamlService.preCheckYamlConflicts(yamlFilePath);
    return { success: true, data: result };
  } catch (error) {
    logger.error('预检查YAML冲突失败:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('import-cases-batch', async (event, yamlFilePath, overwriteExisting = false) => {
  try {
    logger.info(`批量导入案件从: ${yamlFilePath}, 覆盖现有: ${overwriteExisting}`);
    const CaseTimelineYamlService = require('./services/caseTimelineYamlService');
    const result = await CaseTimelineYamlService.importMultipleCasesFromYaml(yamlFilePath, overwriteExisting);
    logger.info('批量导入完成:', result);
    return { success: true, data: result };
  } catch (error) {
    logger.error('批量导入案件失败:', error);
    return { success: false, error: error.message };
  }
});

// 应用事件处理
app.whenReady().then(() => {
  // 初始化数据库
  try {
    DatabaseService.initialize();
    logger.info('数据库初始化成功');
  } catch (error) {
    logger.error('数据库初始化失败:', error);
    // 即使数据库初始化失败，也允许应用启动
  }

  createWindow();

  // macOS应用激活处理
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });

  // 检查更新 (生产环境)
  if (!isDev) {
    autoUpdater.checkForUpdatesAndNotify();
  }
});

// 所有窗口关闭时退出应用 (除了macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 应用退出前清理
app.on('before-quit', async () => {
  try {
    await DatabaseService.close();
  } catch (error) {
    logger.error('关闭数据库失败:', error);
  }
});

// 阻止导航到外部URL
app.on('web-contents-created', (event, contents) => {
  contents.on('will-navigate', (navigationEvent, navigationUrl) => {
    const parsedUrl = new URL(navigationUrl);
    
    if (parsedUrl.origin !== 'http://localhost:3000' && !navigationUrl.startsWith('file://')) {
      navigationEvent.preventDefault();
    }
  });
});

// 安全设置：阻止新窗口创建
app.on('web-contents-created', (event, contents) => {
  contents.setWindowOpenHandler(() => {
    return { action: 'deny' };
  });
});

// 开发环境热重载
if (isDev) {
  require('electron-reload')(__dirname, {
    electron: path.join(__dirname, '..', 'node_modules', '.bin', 'electron'),
    hardResetMethod: 'exit'
  });
}