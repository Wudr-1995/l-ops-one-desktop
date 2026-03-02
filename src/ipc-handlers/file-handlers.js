// 文件操作相关 IPC 处理
const fs = require('fs');

module.exports = {
  registerHandlers(ipcMain) {
    ipcMain.handle('read-file', async (event, filePath) => {
      try {
        const data = fs.readFileSync(filePath, 'utf8');
        return { success: true, data };
      } catch (error) {
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('write-file', async (event, filePath, data) => {
      try {
        fs.writeFileSync(filePath, data, 'utf8');
        return { success: true };
      } catch (error) {
        return { success: false, error: error.message };
      }
    });
  }
};
