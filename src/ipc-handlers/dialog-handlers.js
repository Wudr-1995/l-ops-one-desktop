// 对话框相关 IPC 处理
const { dialog } = require('electron');

let mainWindow = null;

module.exports = {
  // 导出 dialog 对象供 main.js 直接使用
  lib: dialog,

  setMainWindow(window) {
    mainWindow = window;
  },

  registerHandlers(ipcMain) {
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
  }
};
