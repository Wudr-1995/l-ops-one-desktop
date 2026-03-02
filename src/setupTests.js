// Jest 测试设置文件
import '@testing-library/jest-dom';

// Mock Electron 的 ipcRenderer
const mockIpcRenderer = {
  invoke: jest.fn(),
  on: jest.fn(),
  removeListener: jest.fn()
};

// Mock window.electronAPI
global.window = global.window || {};
global.window.electronAPI = {
  invoke: mockIpcRenderer.invoke
};

// Mock better-sqlite3 (Node.js 模块，无法在浏览器环境运行)
jest.mock('better-sqlite3', () => {
  return jest.fn().mockImplementation(() => ({
    prepare: jest.fn().mockReturnThis(),
    run: jest.fn(),
    get: jest.fn(),
    all: jest.fn(),
    exec: jest.fn(),
    close: jest.fn(),
    pragma: jest.fn()
  }));
});

// Mock electron
jest.mock('electron', () => ({
  app: {
    getPath: jest.fn().mockReturnValue('/mock/user/data'),
    getVersion: jest.fn().mockReturnValue('1.0.0')
  }
}), { virtual: true });
