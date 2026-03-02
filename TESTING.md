# 测试指南

## 运行测试

```bash
# 运行所有测试
npm test

# 监听模式运行（文件变化时自动重跑）
npm run test:watch

# 生成覆盖率报告
npm run test:coverage
```

## 测试文件位置

测试文件位于 `src/__tests__/` 目录，遵循以下命名规范：

- 服务层测试：`*.test.js`（如 `caseService.test.js`）
- 组件测试：`*.test.js`（如 `EventCard.test.js`）

## 已包含的测试

### 服务层测试

1. **caseService.test.js** - 案件服务测试
   - `getCases` - 获取案件列表（支持过滤）
   - `getCaseById` - 根据 ID 获取案件
   - `createCase` - 创建新案件
   - `updateCase` - 更新案件信息
   - `deleteCase` - 删除案件
   - `getCaseStats` - 获取案件统计
   - `generateTimelineFromTemplate` - 根据模板生成时间轴

2. **timelineService.test.js** - 时间轴服务测试
   - `getTimelineNodes` - 获取时间轴节点
   - `createTimelineNode` - 创建新节点
   - `updateTimelineNode` - 更新节点
   - `deleteTimelineNode` - 删除节点
   - `completeNode` - 完成节点
   - `getOverdueNodes` - 获取逾期节点
   - `getUpcomingNodes` - 获取即将到期节点

## 编写新测试

### 基本结构

```javascript
/**
 * YourService 单元测试
 */

const mockDatabaseService = {
  all: jest.fn(),
  get: jest.fn(),
  run: jest.fn(),
  parseJSON: jest.fn((str, fallback) => {
    try {
      return str ? JSON.parse(str) : fallback;
    } catch {
      return fallback;
    }
  })
};

jest.mock('../services/databaseService', () => mockDatabaseService);

const YourService = require('../services/YourService').default;

describe('YourService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('methodName', () => {
    it('应该...', async () => {
      // Arrange
      mockDatabaseService.xxx.mockResolvedValue(mockData);

      // Act
      const result = await YourService.methodName(params);

      // Assert
      expect(result).toEqual(expectedValue);
    });
  });
});
```

### Mock  Electron API

对于依赖 `window.electronAPI` 的代码：

```javascript
const originalElectronAPI = global.window?.electronAPI;
global.window = {
  electronAPI: {
    syncCaseToYaml: jest.fn().mockResolvedValue(true)
  }
};

// ... 测试代码 ...

// 恢复原始状态
if (originalElectronAPI) {
  global.window.electronAPI = originalElectronAPI;
}
```

## 测试覆盖率目标

建议覆盖关键业务逻辑：

- **服务层 (services/)**: 80%+
- **工具函数 (utils/)**: 90%+
- **组件层 (components/)**: 60%+

## 持续集成

测试将在 CI 中自动运行。确保：

1. 所有新代码都有对应的测试
2. 所有测试在提交前通过
3. 覆盖率不显著下降
