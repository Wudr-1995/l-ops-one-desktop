/**
 * TimelineService 单元测试
 */

// 由于 TimelineService 依赖 Electron 环境，我们需要 mock 相关模块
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

// Mock DatabaseService
jest.mock('../services/databaseService', () => mockDatabaseService);

// 现在可以安全导入 TimelineService
const TimelineService = require('../services/timelineService').default;

describe('TimelineService', () => {
  beforeEach(() => {
    // 清空所有 mock 调用记录
    jest.clearAllMocks();
  });

  describe('getTimelineNodes', () => {
    it('应该获取并解析时间轴节点', async () => {
      const mockCaseId = 'case_123';
      const mockNodes = [
        {
          id: 'node_1',
          case_id: mockCaseId,
          name: '测试节点 1',
          description: '描述 1',
          due_date: '2025-12-01T00:00:00.000Z',
          is_hard_deadline: 1,
          status: 'pending',
          reminder_settings: '{"enabled":true,"days_before":3}',
          created_at: '2025-01-01T00:00:00.000Z',
          updated_at: '2025-01-01T00:00:00.000Z'
        }
      ];

      mockDatabaseService.all.mockResolvedValue(mockNodes);

      const result = await TimelineService.getTimelineNodes(mockCaseId);

      expect(mockDatabaseService.all).toHaveBeenCalledWith(
        'SELECT * FROM timeline_nodes WHERE case_id = ? ORDER BY due_date ASC',
        [mockCaseId]
      );
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('测试节点 1');
      expect(result[0].is_hard_deadline).toBe(true);
    });

    it('应该在出错时抛出异常', async () => {
      const mockCaseId = 'case_123';
      const mockError = new Error('数据库错误');
      mockDatabaseService.all.mockRejectedValue(mockError);

      await expect(TimelineService.getTimelineNodes(mockCaseId))
        .rejects.toThrow('数据库错误');
    });
  });

  describe('createTimelineNode', () => {
    it('应该创建新的时间轴节点', async () => {
      const mockNodeData = {
        case_id: 'case_123',
        name: '新节点',
        description: '测试描述',
        due_date: '2025-12-01T00:00:00.000Z',
        is_hard_deadline: true,
        status: 'pending',
        reminder_settings: { enabled: true, days_before: 3 }
      };

      mockDatabaseService.run.mockResolvedValue({ lastID: 'node_new', changes: 1 });

      const result = await TimelineService.createTimelineNode(mockNodeData);

      expect(mockDatabaseService.run).toHaveBeenCalled();
      expect(result).toMatch(/node_\d+_\w+/);
    });

    it('应该在创建成功后同步到 YAML（如果 electronAPI 存在）', async () => {
      const mockNodeData = {
        case_id: 'case_123',
        name: '新节点',
        due_date: '2025-12-01T00:00:00.000Z',
        is_hard_deadline: false,
        status: 'pending'
      };

      mockDatabaseService.run.mockResolvedValue({ lastID: 'node_new', changes: 1 });

      // Mock window.electronAPI
      const originalElectronAPI = global.window?.electronAPI;
      global.window = {
        electronAPI: {
          syncCaseToYaml: jest.fn().mockResolvedValue(true)
        }
      };

      await TimelineService.createTimelineNode(mockNodeData);

      expect(global.window.electronAPI.syncCaseToYaml).toHaveBeenCalledWith('case_123');

      // 恢复原始状态
      if (originalElectronAPI) {
        global.window.electronAPI = originalElectronAPI;
      }
    });
  });

  describe('updateTimelineNode', () => {
    it('应该更新时间轴节点', async () => {
      const mockNodeId = 'node_123';
      const mockUpdates = {
        name: '更新后的名称',
        status: 'completed',
        completed_at: new Date('2025-12-01')
      };

      mockDatabaseService.get.mockResolvedValue({ case_id: 'case_123' });
      mockDatabaseService.run.mockResolvedValue({ changes: 1 });

      await TimelineService.updateTimelineNode(mockNodeId, mockUpdates);

      expect(mockDatabaseService.run).toHaveBeenCalled();
      expect(mockDatabaseService.get).toHaveBeenCalledWith(
        'SELECT case_id FROM timeline_nodes WHERE id = ?',
        [mockNodeId]
      );
    });
  });

  describe('deleteTimelineNode', () => {
    it('应该删除时间轴节点并同步 YAML', async () => {
      const mockNodeId = 'node_123';

      mockDatabaseService.get.mockResolvedValue({ case_id: 'case_123' });
      mockDatabaseService.run.mockResolvedValue({ changes: 1 });

      const originalElectronAPI = global.window?.electronAPI;
      global.window = {
        electronAPI: {
          syncCaseToYaml: jest.fn().mockResolvedValue(true)
        }
      };

      await TimelineService.deleteTimelineNode(mockNodeId);

      expect(mockDatabaseService.run).toHaveBeenCalledWith(
        'DELETE FROM timeline_nodes WHERE id = ?',
        [mockNodeId]
      );

      if (originalElectronAPI) {
        global.window.electronAPI = originalElectronAPI;
      }
    });
  });

  describe('completeNode', () => {
    it('应该完成节点并添加备注', async () => {
      const mockNodeId = 'node_123';
      const mockNotes = '完成备注';

      mockDatabaseService.run.mockResolvedValue({ changes: 1 });

      // Mock updateTimelineNode
      const originalUpdate = TimelineService.updateTimelineNode;
      TimelineService.updateTimelineNode = jest.fn();

      await TimelineService.completeNode(mockNodeId, mockNotes);

      expect(TimelineService.updateTimelineNode).toHaveBeenCalledWith(mockNodeId, {
        status: 'completed',
        completed_at: expect.any(Date),
        notes: mockNotes
      });

      TimelineService.updateTimelineNode = originalUpdate;
    });
  });

  describe('getOverdueNodes', () => {
    it('应该获取逾期未完成的节点', async () => {
      const mockOverdueNodes = [
        {
          id: 'node_overdue',
          due_date: '2024-01-01T00:00:00.000Z',
          status: 'pending'
        }
      ];

      mockDatabaseService.all.mockResolvedValue(mockOverdueNodes);

      const result = await TimelineService.getOverdueNodes();

      expect(mockDatabaseService.all).toHaveBeenCalledWith(
        'SELECT * FROM timeline_nodes WHERE due_date < ? AND status = "pending" ORDER BY due_date ASC',
        [expect.any(String)]
      );
      expect(result).toHaveLength(1);
    });
  });

  describe('getUpcomingNodes', () => {
    it('应该获取即将到期的节点', async () => {
      const mockUpcomingNodes = [
        {
          id: 'node_upcoming',
          due_date: '2025-12-10T00:00:00.000Z',
          status: 'pending'
        }
      ];

      mockDatabaseService.all.mockResolvedValue(mockUpcomingNodes);

      const result = await TimelineService.getUpcomingNodes(7);

      expect(mockDatabaseService.all).toHaveBeenCalledWith(
        'SELECT * FROM timeline_nodes WHERE due_date BETWEEN ? AND ? AND status = "pending" ORDER BY due_date ASC',
        [expect.any(String), expect.any(String)]
      );
      expect(result).toHaveLength(1);
    });
  });
});
