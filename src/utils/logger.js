// 统一的日志管理工具
// 只在确定的 Node.js/Electron 环境中使用
let isDev = false;

try {
  const electronIsDev = require('electron-is-dev');
  isDev = electronIsDev;
} catch (error) {
  // 如果 electron-is-dev 不可用，使用环境变量
  isDev = process.env.NODE_ENV === 'development';
}

class Logger {
  constructor() {
    this.isDevelopment = isDev;
    this.logLevel = this.isDevelopment ? 'debug' : 'error';
  }

  debug(...args) {
    if (this.isDevelopment && this.logLevel === 'debug') {
      console.log('[DEBUG]', ...args);
    }
  }

  info(...args) {
    if (this.isDevelopment) {
      console.log('[INFO]', ...args);
    }
  }

  warn(...args) {
    if (this.isDevelopment) {
      console.warn('[WARN]', ...args);
    }
  }

  error(...args) {
    // 错误信息始终输出，无论环境如何
    console.error('[ERROR]', ...args);
  }

  // 数据库相关的静默日志
  dbDebug(...args) {
    // 在生产环境中完全静默数据库调试信息
    if (this.isDevelopment && this.logLevel === 'debug') {
      console.log('[DB]', ...args);
    }
  }

  // YAML操作的静默日志
  yamlDebug(...args) {
    // 在生产环境中完全静默YAML操作信息
    if (this.isDevelopment && this.logLevel === 'debug') {
      console.log('[YAML]', ...args);
    }
  }
}

// 导出单例
module.exports = new Logger();