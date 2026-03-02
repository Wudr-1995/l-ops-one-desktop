const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const path = require('path');
const isDev = require('electron-is-dev');
const { autoUpdater } = require('electron-updater');
const DatabaseService = require('./database/database');

// 安全地加载 logger，避免打包后的路径问题
let logger;
try {
  logger = require('./utils/logger');
} catch (error) {
  logger = {
    info: (...args) => console.log('[INFO]', ...args),
    warn: (...args) => console.warn('[WARN]', ...args),
    error: (...args) => console.error('[ERROR]', ...args)
  };
}

let mainWindow;

// 导入模块化 IPC handlers
const { dialog, database, file, template, caseYaml } = require('./ipc-handlers');

// 创建主窗口
function createWindow() {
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
    show: false,
    icon: path.join(__dirname, '../build-assets/icon.png')
  });

  const startUrl = isDev
    ? 'http://localhost:3000'
    : `file://${path.join(__dirname, '../build/index.html')}`;

  mainWindow.loadURL(startUrl);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  createMenu();
}

// 创建应用菜单
function createMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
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

    {
      label: '文件',
      submenu: [
        {
          label: '新建案件',
          accelerator: 'CmdOrCtrl+N',
          click: () => mainWindow.webContents.send('menu-new-case')
        },
        { type: 'separator' },
        {
          label: '导入数据',
          click: async () => {
            const result = await dialog.lib.showOpenDialog(mainWindow, {
              properties: ['openFile'],
              filters: [
                { name: 'JSON 文件', extensions: ['json'] },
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
            const result = await dialog.lib.showSaveDialog(mainWindow, {
              defaultPath: 'l-ops-one-backup.json',
              filters: [{ name: 'JSON 文件', extensions: ['json'] }]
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

    {
      label: '帮助',
      submenu: [
        {
          label: '关于律运 One',
          click: () => {
            dialog.lib.showMessageBox(mainWindow, {
              type: 'info',
              title: '关于律运 One',
              message: '律运 One',
              detail: `版本：${app.getVersion()}\n专业的法律案件管理应用\n\n© 2025 l-ops team`,
              buttons: ['确定']
            });
          }
        },
        {
          label: '用户手册',
          click: () => shell.openExternal('https://github.com/l-ops/one/wiki')
        },
        {
          label: '反馈问题',
          click: () => shell.openExternal('https://github.com/l-ops/one/issues')
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// 注册所有 IPC handlers
function registerIpcHandlers() {
  // 应用信息
  ipcMain.handle('app-version', () => app.getVersion());

  // 对话框处理
  dialog.setMainWindow(mainWindow);
  dialog.registerHandlers(ipcMain);

  // 数据库处理
  database.setLogger(logger);
  database.registerHandlers(ipcMain);

  // 文件处理
  file.registerHandlers(ipcMain);

  // YAML 模板处理
  template.setLogger(logger);
  template.registerHandlers(ipcMain);

  // 案件 YAML 处理
  caseYaml.setLogger(logger);
  caseYaml.setDatabaseService(DatabaseService);
  caseYaml.registerHandlers(ipcMain);
}

// 应用事件处理
app.whenReady().then(() => {
  try {
    DatabaseService.initialize();
    logger.info('数据库初始化成功');
  } catch (error) {
    logger.error('数据库初始化失败:', error);
  }

  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });

  if (!isDev) {
    autoUpdater.checkForUpdatesAndNotify();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', async () => {
  try {
    await DatabaseService.close();
  } catch (error) {
    logger.error('关闭数据库失败:', error);
  }
});

app.on('web-contents-created', (event, contents) => {
  contents.on('will-navigate', (navigationEvent, navigationUrl) => {
    const parsedUrl = new URL(navigationUrl);
    if (parsedUrl.origin !== 'http://localhost:3000' && !navigationUrl.startsWith('file://')) {
      navigationEvent.preventDefault();
    }
  });
});

app.on('web-contents-created', (event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

if (isDev) {
  require('electron-reload')(__dirname, {
    electron: path.join(__dirname, '..', 'node_modules', '.bin', 'electron'),
    hardResetMethod: 'exit'
  });
}
