// 前端数据库服务包装器
// 通过IPC与主进程的数据库服务通信

class DatabaseService {
  
  // 执行SQL查询 (返回多行)
  async all(sql, params = []) {
    try {
      const result = await window.electronAPI.dbQuery(sql, params);
      if (result.success) {
        return result.data;
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('数据库查询失败:', error);
      throw error;
    }
  }
  
  // 执行SQL查询 (返回单行)
  async get(sql, params = []) {
    try {
      const result = await window.electronAPI.dbGet(sql, params);
      if (result.success) {
        return result.data;
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('数据库查询失败:', error);
      throw error;
    }
  }
  
  // 执行SQL语句 (插入、更新、删除)
  async run(sql, params = []) {
    try {
      const result = await window.electronAPI.dbExec(sql, params);
      if (result.success) {
        return result.data;
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('数据库执行失败:', error);
      throw error;
    }
  }
  
  // 解析JSON字段的辅助方法
  parseJSON(jsonString, defaultValue = null) {
    try {
      if (!jsonString || jsonString === 'null') {
        return defaultValue;
      }
      return JSON.parse(jsonString);
    } catch (error) {
      console.warn('JSON解析失败:', jsonString, error);
      return defaultValue;
    }
  }
}

const databaseService = new DatabaseService();
module.exports = databaseService;