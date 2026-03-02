const { contextBridge, ipcRenderer } = require('electron');

// 暴露安全的API给渲染进程
contextBridge.exposeInMainWorld('electronAPI', {
  // 应用信息
  getAppVersion: () => ipcRenderer.invoke('app-version'),
  
  // 对话框
  showMessageBox: (options) => ipcRenderer.invoke('show-message-box', options),
  showSaveDialog: (options) => ipcRenderer.invoke('show-save-dialog', options),
  showOpenDialog: (options) => ipcRenderer.invoke('show-open-dialog', options),
  
  // 数据库操作
  dbQuery: (sql, params) => ipcRenderer.invoke('db-query', sql, params),
  dbGet: (sql, params) => ipcRenderer.invoke('db-get', sql, params),
  dbExec: (sql, params) => ipcRenderer.invoke('db-exec', sql, params),
  dbInit: () => ipcRenderer.invoke('db-init'),
  
  // 文件操作
  readFile: (filePath) => ipcRenderer.invoke('read-file', filePath),
  writeFile: (filePath, data) => ipcRenderer.invoke('write-file', filePath, data),
  
  // YAML模板配置操作
  loadYamlTemplates: () => ipcRenderer.invoke('load-yaml-templates'),
  exportTemplatesYaml: (templates, outputPath, metadata) => ipcRenderer.invoke('export-templates-yaml', templates, outputPath, metadata),
  importYamlTemplates: (filePath) => ipcRenderer.invoke('import-yaml-templates', filePath),
  getTemplateFileInfo: () => ipcRenderer.invoke('get-template-file-info'),
  backupTemplateConfig: (backupDir) => ipcRenderer.invoke('backup-template-config', backupDir),
  openTemplateEditor: () => ipcRenderer.invoke('open-template-editor'),
  reloadTemplatesFromYaml: () => ipcRenderer.invoke('reload-templates-from-yaml'),
  
  // 🔧 新增：案件时间轴YAML操作
  exportCaseYaml: (caseId, outputPath) => ipcRenderer.invoke('export-case-yaml', caseId, outputPath),
  importCaseYaml: (yamlFilePath, overwriteExisting) => ipcRenderer.invoke('import-case-yaml', yamlFilePath, overwriteExisting),
  syncCaseToYaml: (caseId) => ipcRenderer.invoke('sync-case-to-yaml', caseId),
  syncYamlToCase: (caseId) => ipcRenderer.invoke('sync-yaml-to-case', caseId),
  caseYamlExists: (caseId) => ipcRenderer.invoke('case-yaml-exists', caseId),
  deleteCaseYaml: (caseId) => ipcRenderer.invoke('delete-case-yaml', caseId),
  getAllCaseYamls: () => ipcRenderer.invoke('get-all-case-yamls'),
  
  // 🔧 新增：批量案件YAML操作
  exportCasesBatch: (caseIds, outputPath) => ipcRenderer.invoke('export-cases-batch', caseIds, outputPath),
  exportAllCases: (outputPath) => ipcRenderer.invoke('export-all-cases', outputPath),
  precheckYamlConflicts: (yamlFilePath) => ipcRenderer.invoke('precheck-yaml-conflicts', yamlFilePath),
  importCasesBatch: (yamlFilePath, overwriteExisting) => ipcRenderer.invoke('import-cases-batch', yamlFilePath, overwriteExisting),
  deleteAllCases: () => ipcRenderer.invoke('delete-all-cases'),
  
  // 菜单事件监听
  onMenuNewCase: (callback) => ipcRenderer.on('menu-new-case', callback),
  onMenuImportData: (callback) => ipcRenderer.on('menu-import-data', callback),
  onMenuExportData: (callback) => ipcRenderer.on('menu-export-data', callback),
  
  // 移除监听器
  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel),
  
  // 系统信息
  platform: process.platform,
  
  // 通知
  showNotification: (title, body) => {
    if (Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  },
  
  // 请求通知权限
  requestNotificationPermission: async () => {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      return permission;
    }
    return 'denied';
  }
});

// 平台特定的API
contextBridge.exposeInMainWorld('platform', {
  isMac: process.platform === 'darwin',
  isWindows: process.platform === 'win32',
  isLinux: process.platform === 'linux'
});

// 开发环境API
if (process.env.NODE_ENV === 'development') {
  contextBridge.exposeInMainWorld('devAPI', {
    openDevTools: () => ipcRenderer.send('open-dev-tools'),
    reload: () => ipcRenderer.send('reload-app')
  });
}