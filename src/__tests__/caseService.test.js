/**
 * CaseService 单元测试
 */

// Mock DatabaseService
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

// Mock window.electronAPI
const mockSyncCaseToYaml = jest.fn();
Object.defineProperty(global, 'window', {
  value: {
    electronAPI: {
      syncCaseToYaml: mockSyncCaseToYaml
    }
  },
  writable: true
});

const CaseService = require('../services/caseService');

describe('CaseService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getCases', () => {
    it('应该获取所有案件列表', async () => {
      const mockCases = [
        {
          id: 'case_1',
          case_name: '测试案件 1',
          case_type: 'civil_first_instance',
          status: 'active',
          tags: '["tag1","tag2"]',
          created_at: '2025-01-01T00:00:00.000Z',
          updated_at: '2025-01-01T00:00:00.000Z'
        }
      ];

      mockDatabaseService.all.mockResolvedValue(mockCases);

      const result = await CaseService.getCases();

      expect(mockDatabaseService.all).toHaveBeenCalledWith(
        'SELECT * FROM cases WHERE 1=1 ORDER BY created_at DESC',
        []
      );
      expect(result).toHaveLength(1);
      expect(result[0].case_name).toBe('测试案件 1');
    });

    it('应该支持关键词过滤', async () => {
      const mockCases = [];
      mockDatabaseService.all.mockResolvedValue(mockCases);

      await CaseService.getCases({ keyword: '离婚' });

      expect(mockDatabaseService.all).toHaveBeenCalledWith(
        expect.stringContaining('AND (case_name LIKE ? OR case_number LIKE ? OR client_info LIKE ?)'),
        expect.arrayContaining(['%离婚%', '%离婚%', '%离婚%'])
      );
    });

    it('应该支持状态过滤', async () => {
      mockDatabaseService.all.mockResolvedValue([]);

      await CaseService.getCases({ status: 'archived' });

      expect(mockDatabaseService.all).toHaveBeenCalledWith(
        expect.stringContaining('AND status = ?'),
        ['archived']
      );
    });

    it('应该支持案件类型过滤', async () => {
      mockDatabaseService.all.mockResolvedValue([]);

      await CaseService.getCases({ case_type: 'criminal_defense' });

      expect(mockDatabaseService.all).toHaveBeenCalledWith(
        expect.stringContaining('AND case_type = ?'),
        ['criminal_defense']
      );
    });
  });

  describe('getCaseById', () => {
    it('应该根据 ID 获取案件', async () => {
      const mockCase = {
        id: 'case_1',
        case_name: '测试案件',
        case_type: 'civil_first_instance',
        status: 'active',
        tags: '["tag1"]',
        created_at: '2025-01-01T00:00:00.000Z'
      };

      mockDatabaseService.get.mockResolvedValue(mockCase);

      const result = await CaseService.getCaseById('case_1');

      expect(mockDatabaseService.get).toHaveBeenCalledWith(
        'SELECT * FROM cases WHERE id = ?',
        ['case_1']
      );
      expect(result).toEqual(expect.objectContaining({
        id: 'case_1',
        case_name: '测试案件'
      }));
    });

    it('应该在案件不存在时返回 null', async () => {
      mockDatabaseService.get.mockResolvedValue(undefined);

      const result = await CaseService.getCaseById('non_existent');

      expect(result).toBeNull();
    });
  });

  describe('createCase', () => {
    it('应该创建新案件', async () => {
      const mockCaseData = {
        case_name: '新案件',
        case_type: 'civil_first_instance',
        assigned_to: 'user_1',
        tags: ['tag1', 'tag2']
      };

      mockDatabaseService.run.mockResolvedValue({ lastID: 'case_new', changes: 1 });

      const result = await CaseService.createCase(mockCaseData);

      expect(mockDatabaseService.run).toHaveBeenCalled();
      expect(result).toMatch(/case_\d+_\w+/);
    });

    it('应该在创建案件后生成时间轴（如果使用模板）', async () => {
      const mockCaseData = {
        case_name: '新案件',
        case_type: 'civil_first_instance',
        template_id: 'tpl_civil_first_instance',
        assigned_to: 'user_1'
      };

      mockDatabaseService.run.mockResolvedValue({ lastID: 'case_new', changes: 1 });

      // Mock generateTimelineFromTemplate
      const originalGenerate = CaseService.generateTimelineFromTemplate;
      CaseService.generateTimelineFromTemplate = jest.fn();

      await CaseService.createCase(mockCaseData);

      expect(CaseService.generateTimelineFromTemplate).toHaveBeenCalledWith(
        expect.any(String),
        'tpl_civil_first_instance'
      );

      CaseService.generateTimelineFromTemplate = originalGenerate;
    });
  });

  describe('updateCase', () => {
    it('应该更新案件信息', async () => {
      const mockUpdates = {
        case_name: '更新后的案件名称',
        status: 'archived'
      };

      mockDatabaseService.run.mockResolvedValue({ changes: 1 });

      await CaseService.updateCase('case_1', mockUpdates);

      expect(mockDatabaseService.run).toHaveBeenCalled();
    });

    it('应该处理 tags 字段的 JSON 序列化', async () => {
      const mockUpdates = {
        tags: ['tag1', 'tag2']
      };

      mockDatabaseService.run.mockResolvedValue({ changes: 1 });

      await CaseService.updateCase('case_1', mockUpdates);

      expect(mockDatabaseService.run).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining([JSON.stringify(['tag1', 'tag2'])])
      );
    });

    it('在没有更新字段时应该直接返回', async () => {
      await CaseService.updateCase('case_1', {});

      expect(mockDatabaseService.run).not.toHaveBeenCalled();
    });
  });

  describe('deleteCase', () => {
    it('应该删除案件及相关时间轴节点', async () => {
      mockDatabaseService.run.mockResolvedValue({ changes: 1 });

      await CaseService.deleteCase('case_1');

      expect(mockDatabaseService.run).toHaveBeenCalledWith(
        'DELETE FROM timeline_nodes WHERE case_id = ?',
        ['case_1']
      );
      expect(mockDatabaseService.run).toHaveBeenCalledWith(
        'DELETE FROM cases WHERE id = ?',
        ['case_1']
      );
    });
  });

  describe('getCaseStats', () => {
    it('应该获取案件统计信息', async () => {
      mockDatabaseService.get
        .mockResolvedValueOnce({ total: 100 })
        .mockResolvedValueOnce({ active: 60 })
        .mockResolvedValueOnce({ archived: 40 });

      const result = await CaseService.getCaseStats();

      expect(result).toEqual({
        total: 100,
        active: 60,
        archived: 40
      });
    });
  });

  describe('generateTimelineFromTemplate', () => {
    it('应该根据模板生成时间轴节点', async () => {
      const mockTemplate = {
        id: 'tpl_civil',
        nodes_definition: JSON.stringify([
          {
            id: 'node_1',
            name: '节点 1',
            days_from_start: 0,
            is_hard_deadline: false,
            default_reminder_days: 3
          }
        ])
      };

      mockDatabaseService.get.mockResolvedValue(mockTemplate);
      mockDatabaseService.run.mockResolvedValue({ changes: 1 });

      await CaseService.generateTimelineFromTemplate('case_1', 'tpl_civil');

      expect(mockDatabaseService.get).toHaveBeenCalledWith(
        'SELECT * FROM case_type_templates WHERE id = ?',
        ['tpl_civil']
      );
      expect(mockDatabaseService.run).toHaveBeenCalled();
    });

    it('应该在模板不存在时抛出异常', async () => {
      mockDatabaseService.get.mockResolvedValue(null);

      // 临时禁用 console.error 避免测试输出噪音
      const originalError = console.error;
      console.error = jest.fn();

      await expect(
        CaseService.generateTimelineFromTemplate('case_1', 'non_existent')
      ).rejects.toThrow('模板不存在');

      // 恢复 console.error
      console.error = originalError;
    });
  });
});
