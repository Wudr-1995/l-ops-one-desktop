// Jest 测试设置文件
require('@testing-library/jest-dom');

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
