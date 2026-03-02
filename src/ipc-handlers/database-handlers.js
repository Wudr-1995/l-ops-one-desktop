// 数据库相关 IPC 处理
const DatabaseService = require('../database/database');

let logger = null;

module.exports = {
  setLogger(log) {
    logger = log;
  },

  registerHandlers(ipcMain) {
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
  }
};
