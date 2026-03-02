// 案件时间轴YAML服务 - 管理案件时间轴的YAML文件导入导出和同步
const yaml = require('js-yaml');
const path = require('path');
const fs = require('fs');
const DatabaseService = require('../database/database');
const logger = require('../utils/logger');

class CaseTimelineYamlService {
  constructor() {
    this.casesDir = path.join(__dirname, '../templates/cases');
    this.ensureCasesDirectory();
  }

  // 解析JSON字段的辅助方法
  parseJSON(jsonString, defaultValue = null) {
    try {
      if (!jsonString || jsonString === 'null') {
        return defaultValue;
      }
      return JSON.parse(jsonString);
    } catch (error) {
      logger.warn('JSON解析失败:', jsonString, error);
      return defaultValue;
    }
  }

  // 确保cases目录存在
  ensureCasesDirectory() {
    if (!fs.existsSync(this.casesDir)) {
      fs.mkdirSync(this.casesDir, { recursive: true });
    }
  }

  // 获取案件YAML文件路径
  getCaseYamlPath(caseId) {
    return path.join(this.casesDir, `case_${caseId}.yaml`);
  }

  /**
   * 将案件数据导出为YAML格式
   * @param {string} caseId - 案件ID
   * @returns {Object} YAML配置对象
   */
  async exportCaseToYamlObject(caseId) {
    try {
      logger.dbDebug(`正在导出案件 ${caseId} 为YAML对象...`);

      // 获取案件基本信息
      const caseInfo = DatabaseService.get(
        'SELECT * FROM cases WHERE id = ?',
        [caseId]
      );

      if (!caseInfo) {
        throw new Error(`案件 ${caseId} 不存在`);
      }

      // 获取时间轴节点
      const timelineNodes = DatabaseService.all(
        'SELECT * FROM timeline_nodes WHERE case_id = ? ORDER BY due_date ASC',
        [caseId]
      );

      // 构建YAML对象
      const yamlObject = {
        version: '1.0',
        export_timestamp: new Date().toISOString(),
        case_info: {
          id: caseInfo.id,
          name: caseInfo.case_name,
          case_number: caseInfo.case_number || null,
          client_info: caseInfo.client_info || null,
          case_type: caseInfo.case_type,
          status: caseInfo.status,
          assigned_to: caseInfo.assigned_to || null,
          tags: this.parseJSON(caseInfo.tags, []),
          template_id: caseInfo.template_id || null,
          case_start_date: caseInfo.case_start_date || caseInfo.created_at,
          created_at: caseInfo.created_at,
          updated_at: caseInfo.updated_at
        },
        timeline_nodes: timelineNodes.map(node => ({
          id: node.id,
          template_node_id: node.template_node_id || null,
          name: node.name,
          description: node.description || null,
          due_date: node.due_date,
          is_hard_deadline: Boolean(node.is_hard_deadline),
          status: node.status,
          priority: node.priority || 'medium',
          notes: node.notes || null,
          reminder_settings: this.parseJSON(node.reminder_settings, {}),
          attachments: this.parseJSON(node.attachments, []),
          completed_at: node.completed_at || null,
          created_at: node.created_at,
          updated_at: node.updated_at
        }))
      };

      return yamlObject;
    } catch (error) {
      logger.error('导出案件YAML对象失败:', error);
      throw new Error(`导出案件失败: ${error.message}`);
    }
  }

  /**
   * 将案件数据导出为YAML文件
   * @param {string} caseId - 案件ID
   * @param {string} outputPath - 可选的输出路径，默认使用标准路径
   * @returns {string} 生成的YAML文件路径
   */
  async exportCaseToYamlFile(caseId, outputPath = null) {
    try {
      const yamlObject = await this.exportCaseToYamlObject(caseId);
      const yamlPath = outputPath || this.getCaseYamlPath(caseId);

      // 生成YAML内容
      const yamlContent = yaml.dump(yamlObject, {
        indent: 2,
        lineWidth: -1,
        noRefs: true,
        quotingType: '"',
        forceQuotes: false
      });

      // 添加文件头注释
      const header = `# 律运 One 案件时间轴配置文件
# 案件名称: ${yamlObject.case_info.name}
# 导出时间: ${yamlObject.export_timestamp}
# 
# 此文件包含案件的完整时间轴信息
# 可通过系统重新导入，支持版本管理和备份恢复
# 

`;

      const finalContent = header + yamlContent;
      fs.writeFileSync(yamlPath, finalContent, 'utf8');

      logger.info(`案件时间轴已导出到: ${yamlPath}`);
      return yamlPath;
    } catch (error) {
      logger.error('导出案件YAML文件失败:', error);
      throw new Error(`导出案件文件失败: ${error.message}`);
    }
  }

  /**
   * 从YAML文件导入案件时间轴
   * @param {string} yamlFilePath - YAML文件路径
   * @param {boolean} overwriteExisting - 是否覆盖现有案件
   * @returns {string} 导入的案件ID
   */
  async importCaseFromYamlFile(yamlFilePath, overwriteExisting = false) {
    try {
      logger.dbDebug(`正在从YAML文件导入案件: ${yamlFilePath}`);

      // 检查文件是否存在
      if (!fs.existsSync(yamlFilePath)) {
        throw new Error(`YAML文件不存在: ${yamlFilePath}`);
      }

      // 读取并解析YAML文件
      const fileContent = fs.readFileSync(yamlFilePath, 'utf8');
      const yamlObject = yaml.load(fileContent);

      // 验证YAML格式
      this.validateCaseYamlFormat(yamlObject);

      return await this.importCaseFromYamlObject(yamlObject, overwriteExisting);
    } catch (error) {
      logger.error('从YAML文件导入案件失败:', error);
      throw new Error(`导入案件失败: ${error.message}`);
    }
  }

  /**
   * 从YAML对象导入案件时间轴
   * @param {Object} yamlObject - YAML配置对象
   * @param {boolean} overwriteExisting - 是否覆盖现有案件
   * @returns {string} 导入的案件ID
   */
  async importCaseFromYamlObject(yamlObject, overwriteExisting = false) {
    try {
      const { case_info, timeline_nodes } = yamlObject;
      const caseId = case_info.id;

      // 检查案件是否已存在
      const existingCase = DatabaseService.get(
        'SELECT id FROM cases WHERE id = ?',
        [caseId]
      );

      if (existingCase && !overwriteExisting) {
        throw new Error(`案件 ${caseId} 已存在，如需覆盖请设置 overwriteExisting = true`);
      }

      // 开始事务
      try {
        DatabaseService.beginTransaction();

        // 如果覆盖现有案件，先删除相关数据
        if (existingCase && overwriteExisting) {
          logger.dbDebug(`彻底清理现有案件数据: ${caseId}`);
          
          // 先删除时间轴节点
          const deletedNodes = DatabaseService.run('DELETE FROM timeline_nodes WHERE case_id = ?', [caseId]);
          logger.dbDebug(`删除了 ${deletedNodes.changes} 个时间轴节点`);
          
          // 再删除案件
          const deletedCase = DatabaseService.run('DELETE FROM cases WHERE id = ?', [caseId]);
          logger.dbDebug(`删除了 ${deletedCase.changes} 个案件记录`);
          
          // 删除YAML文件
          try {
            this.deleteCaseYaml(caseId);
            logger.dbDebug(`删除了案件 ${caseId} 的YAML文件`);
          } catch (yamlError) {
            logger.warn(`删除YAML文件失败: ${yamlError.message}`);
          }
        }

        // 插入案件基本信息
        DatabaseService.run(
          `INSERT INTO cases 
           (id, case_name, case_number, client_info, case_type, status, assigned_to, tags, template_id, case_start_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            caseId,
            case_info.name,
            case_info.case_number,
            case_info.client_info,
            case_info.case_type,
            case_info.status || 'active',
            case_info.assigned_to,
            JSON.stringify(case_info.tags || []),
            case_info.template_id,
            case_info.case_start_date,
            case_info.created_at,
            case_info.updated_at || new Date().toISOString()
          ]
        );

        // 插入时间轴节点
        timeline_nodes.forEach(node => {
          DatabaseService.run(
            `INSERT INTO timeline_nodes 
             (id, case_id, template_node_id, name, description, due_date, is_hard_deadline, status, priority, notes, reminder_settings, attachments, completed_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              node.id,
              caseId,
              node.template_node_id,
              node.name,
              node.description,
              node.due_date,
              node.is_hard_deadline ? 1 : 0,
              node.status || 'pending',
              node.priority || 'medium',
              node.notes,
              JSON.stringify(node.reminder_settings || {}),
              JSON.stringify(node.attachments || []),
              node.completed_at,
              node.created_at,
              node.updated_at || new Date().toISOString()
            ]
          );
        });

        // 提交事务
        DatabaseService.commit();
      } catch (error) {
        // 回滚事务
        DatabaseService.rollback();
        throw error;
      }

      logger.info(`案件 ${caseId} 导入成功，包含 ${timeline_nodes.length} 个时间节点`);
      return caseId;
    } catch (error) {
      logger.error('从YAML对象导入案件失败:', error);
      throw new Error(`导入案件失败: ${error.message}`);
    }
  }

  /**
   * 验证案件YAML格式
   * @param {Object} yamlObject - YAML配置对象
   */
  validateCaseYamlFormat(yamlObject) {
    if (!yamlObject || typeof yamlObject !== 'object') {
      throw new Error('无效的YAML格式');
    }

    // 验证必需字段
    if (!yamlObject.case_info) {
      throw new Error('缺少 case_info 字段');
    }

    if (!yamlObject.case_info.id) {
      throw new Error('缺少案件ID');
    }

    if (!yamlObject.case_info.name) {
      throw new Error('缺少案件名称');
    }

    if (!yamlObject.timeline_nodes || !Array.isArray(yamlObject.timeline_nodes)) {
      throw new Error('timeline_nodes 必须是数组');
    }

    // 验证时间节点格式
    yamlObject.timeline_nodes.forEach((node, index) => {
      if (!node.id) {
        throw new Error(`时间节点 ${index + 1} 缺少ID`);
      }
      if (!node.name) {
        throw new Error(`时间节点 ${index + 1} 缺少名称`);
      }
      if (!node.due_date) {
        throw new Error(`时间节点 ${index + 1} 缺少到期日期`);
      }
    });
  }

  /**
   * 同步数据库到YAML文件
   * @param {string} caseId - 案件ID
   * @returns {boolean} 同步是否成功
   */
  async syncDatabaseToYaml(caseId) {
    try {
      logger.dbDebug(`正在同步案件 ${caseId} 的数据库数据到YAML文件...`);
      
      const yamlPath = await this.exportCaseToYamlFile(caseId);
      
      logger.info(`案件 ${caseId} 数据库到YAML同步完成`);
      return true;
    } catch (error) {
      logger.error('同步数据库到YAML失败:', error);
      return false;
    }
  }

  /**
   * 同步YAML文件到数据库
   * @param {string} caseId - 案件ID
   * @returns {boolean} 同步是否成功
   */
  async syncYamlToDatabase(caseId) {
    try {
      logger.dbDebug(`正在同步案件 ${caseId} 的YAML文件到数据库...`);
      
      const yamlPath = this.getCaseYamlPath(caseId);
      if (!fs.existsSync(yamlPath)) {
        throw new Error(`案件 ${caseId} 的YAML文件不存在`);
      }

      await this.importCaseFromYamlFile(yamlPath, true);
      
      logger.info(`案件 ${caseId} YAML到数据库同步完成`);
      return true;
    } catch (error) {
      logger.error('同步YAML到数据库失败:', error);
      return false;
    }
  }

  /**
   * 检查案件YAML文件是否存在
   * @param {string} caseId - 案件ID
   * @returns {boolean} 文件是否存在
   */
  caseYamlExists(caseId) {
    const yamlPath = this.getCaseYamlPath(caseId);
    return fs.existsSync(yamlPath);
  }

  /**
   * 删除案件YAML文件
   * @param {string} caseId - 案件ID
   * @returns {boolean} 删除是否成功
   */
  deleteCaseYaml(caseId) {
    try {
      const yamlPath = this.getCaseYamlPath(caseId);
      if (fs.existsSync(yamlPath)) {
        fs.unlinkSync(yamlPath);
        logger.dbDebug(`已删除案件 ${caseId} 的YAML文件: ${yamlPath}`);
        return true;
      }
      return true; // 文件不存在也算删除成功
    } catch (error) {
      logger.error('删除案件YAML文件失败:', error);
      return false;
    }
  }

  /**
   * 获取所有案件YAML文件列表
   * @returns {Array} 案件ID列表
   */
  getAllCaseYamlFiles() {
    try {
      if (!fs.existsSync(this.casesDir)) {
        return [];
      }

      const files = fs.readdirSync(this.casesDir);
      return files
        .filter(file => file.startsWith('case_') && file.endsWith('.yaml'))
        .map(file => file.replace('case_', '').replace('.yaml', ''));
    } catch (error) {
      logger.error('获取案件YAML文件列表失败:', error);
      return [];
    }
  }

  /**
   * 批量导出多个案件到单个YAML文件
   * @param {Array} caseIds - 案件ID数组
   * @param {string} outputPath - 输出文件路径
   * @returns {string} 生成的YAML文件路径
   */
  async exportMultipleCasesToYaml(caseIds, outputPath) {
    try {
      logger.info(`正在批量导出 ${caseIds.length} 个案件到: ${outputPath}`);

      const cases = [];
      let successCount = 0;
      let errorCount = 0;

      for (const caseId of caseIds) {
        try {
          const yamlObject = await this.exportCaseToYamlObject(caseId);
          cases.push(yamlObject);
          successCount++;
        } catch (error) {
          logger.error(`导出案件 ${caseId} 失败:`, error);
          errorCount++;
        }
      }

      // 构建批量YAML对象
      const batchYamlObject = {
        version: '1.0',
        export_timestamp: new Date().toISOString(),
        export_type: 'batch_cases',
        metadata: {
          total_cases: cases.length,
          success_count: successCount,
          error_count: errorCount,
          exported_by: '系统管理员'
        },
        cases: cases
      };

      // 生成YAML内容
      const yamlContent = yaml.dump(batchYamlObject, {
        indent: 2,
        lineWidth: -1,
        noRefs: true,
        quotingType: '"',
        forceQuotes: false
      });

      // 添加文件头注释
      const header = `# 律运 One 批量案件导出文件
# 导出时间: ${batchYamlObject.export_timestamp}
# 案件数量: ${cases.length}
# 
# 此文件包含多个案件的完整信息和时间轴
# 可通过系统批量导入，支持版本管理和备份恢复
# 
# 格式说明：
# - version: YAML格式版本
# - export_type: 导出类型 (batch_cases)
# - metadata: 导出元数据
# - cases: 案件数组，每个案件包含完整的case_info和timeline_nodes
# 

`;

      const finalContent = header + yamlContent;
      fs.writeFileSync(outputPath, finalContent, 'utf8');

      logger.info(`批量导出完成: ${outputPath}, 成功: ${successCount}, 失败: ${errorCount}`);
      return outputPath;
    } catch (error) {
      logger.error('批量导出案件失败:', error);
      throw new Error(`批量导出失败: ${error.message}`);
    }
  }

  /**
   * 导出全部案件
   * @param {string} outputPath - 输出文件路径
   * @returns {string} 生成的YAML文件路径
   */
  async exportAllCasesToYaml(outputPath) {
    try {
      logger.dbDebug('正在获取全部案件列表...');
      
      // 获取所有案件ID
      const allCases = DatabaseService.all('SELECT id FROM cases ORDER BY created_at DESC');
      const caseIds = allCases.map(c => c.id);
      
      logger.info(`找到 ${caseIds.length} 个案件，开始批量导出`);
      return await this.exportMultipleCasesToYaml(caseIds, outputPath);
    } catch (error) {
      logger.error('导出全部案件失败:', error);
      throw new Error(`导出全部案件失败: ${error.message}`);
    }
  }

  /**
   * 预检查YAML文件中的案件ID冲突
   * @param {string} yamlFilePath - YAML文件路径
   * @returns {Object} 冲突检查结果
   */
  async preCheckYamlConflicts(yamlFilePath) {
    try {
      // 检查文件是否存在
      if (!fs.existsSync(yamlFilePath)) {
        throw new Error(`YAML文件不存在: ${yamlFilePath}`);
      }

      // 读取并解析YAML文件
      const fileContent = fs.readFileSync(yamlFilePath, 'utf8');
      const yamlObject = yaml.load(fileContent);

      // 验证批量YAML格式
      this.validateBatchYamlFormat(yamlObject);

      const cases = yamlObject.cases || [];
      const conflicts = [];
      
      // 检查每个案件是否与现有数据冲突
      for (const caseData of cases) {
        const caseId = caseData.case_info.id;
        const existingCase = DatabaseService.get(
          'SELECT id, case_name FROM cases WHERE id = ?',
          [caseId]
        );
        
        if (existingCase) {
          conflicts.push({
            id: caseId,
            name: caseData.case_info.name,
            existingName: existingCase.case_name
          });
        }
      }

      return {
        totalCases: cases.length,
        conflicts: conflicts,
        hasConflicts: conflicts.length > 0
      };
    } catch (error) {
      logger.error('预检查YAML冲突失败:', error);
      throw new Error(`预检查失败: ${error.message}`);
    }
  }

  /**
   * 从YAML文件批量导入案件
   * @param {string} yamlFilePath - YAML文件路径
   * @param {boolean} overwriteExisting - 是否覆盖现有案件
   * @returns {Object} 导入结果统计
   */
  async importMultipleCasesFromYaml(yamlFilePath, overwriteExisting = false) {
    try {
      logger.info(`正在从YAML文件批量导入案件: ${yamlFilePath}`);

      // 检查文件是否存在
      if (!fs.existsSync(yamlFilePath)) {
        throw new Error(`YAML文件不存在: ${yamlFilePath}`);
      }

      // 读取并解析YAML文件
      const fileContent = fs.readFileSync(yamlFilePath, 'utf8');
      const yamlObject = yaml.load(fileContent);

      // 验证批量YAML格式
      this.validateBatchYamlFormat(yamlObject);

      const cases = yamlObject.cases || [];
      let successCount = 0;
      let errorCount = 0;
      let skippedCount = 0;
      const errors = [];

      logger.info(`准备导入 ${cases.length} 个案件`);

      // 开始批量导入
      for (let i = 0; i < cases.length; i++) {
        const caseData = cases[i];
        try {
          // 检查案件是否已存在
          const existingCase = DatabaseService.get(
            'SELECT id FROM cases WHERE id = ?',
            [caseData.case_info.id]
          );

          if (existingCase && !overwriteExisting) {
            logger.dbDebug(`跳过已存在的案件: ${caseData.case_info.id}`);
            skippedCount++;
            continue;
          }

          // 导入单个案件
          logger.info(`正在导入案件 ${i + 1}/${cases.length}: ${caseData.case_info.name} (ID: ${caseData.case_info.id})`);
          const result = await this.importCaseFromYamlObject(caseData, overwriteExisting);
          successCount++;
          logger.info(`✓ 成功导入案件: ${caseData.case_info.name}`);
        } catch (error) {
          logger.error(`✗ 导入案件失败 [${caseData.case_info?.id}]:`, error);
          
          // 提供更详细的错误信息
          let errorMessage = error.message;
          if (error.message.includes('已存在')) {
            errorMessage = `ID冲突: ${caseData.case_info?.id} 已存在于数据库中`;
          } else if (error.message.includes('UNIQUE constraint') || error.message.includes('PRIMARY KEY')) {
            errorMessage = `数据库约束冲突: ID ${caseData.case_info?.id} 重复`;
          } else if (error.message.includes('no column named')) {
            const column = error.message.match(/no column named (\w+)/)?.[1];
            errorMessage = `数据库结构不兼容: 缺少字段 ${column}，请更新应用程序`;
          } else if (error.message.includes('table') && error.message.includes('has no')) {
            errorMessage = `数据库结构错误: ${error.message}`;
          } else if (error.message.includes('YAML')) {
            errorMessage = `YAML格式错误: ${error.message}`;
          }
          
          errors.push({
            caseId: caseData.case_info?.id || `案件${i + 1}`,
            caseName: caseData.case_info?.name || '未知',
            error: errorMessage
          });
          errorCount++;
        }
      }

      const result = {
        total: cases.length,
        success: successCount,
        error: errorCount,
        skipped: skippedCount,
        errors: errors
      };

      logger.info('批量导入完成:', result);
      return result;
    } catch (error) {
      logger.error('批量导入案件失败:', error);
      throw new Error(`批量导入失败: ${error.message}`);
    }
  }

  /**
   * 验证批量YAML格式
   * @param {Object} yamlObject - YAML配置对象
   */
  validateBatchYamlFormat(yamlObject) {
    if (!yamlObject || typeof yamlObject !== 'object') {
      throw new Error('无效的YAML格式');
    }

    // 验证必需字段
    if (!yamlObject.version) {
      throw new Error('缺少 version 字段');
    }

    if (yamlObject.export_type !== 'batch_cases') {
      throw new Error('YAML文件类型不正确，应为 batch_cases');
    }

    if (!yamlObject.cases || !Array.isArray(yamlObject.cases)) {
      throw new Error('cases 字段必须是数组');
    }

    if (yamlObject.cases.length === 0) {
      throw new Error('没有找到可导入的案件');
    }

    // 验证每个案件的格式
    yamlObject.cases.forEach((caseData, index) => {
      if (!caseData.case_info) {
        throw new Error(`案件 ${index + 1} 缺少 case_info 字段`);
      }
      
      // 复用单个案件的验证逻辑
      this.validateCaseYamlFormat(caseData);
    });

    logger.dbDebug(`YAML格式验证通过，包含 ${yamlObject.cases.length} 个案件`);
  }
}

// 创建单例实例
const caseTimelineYamlService = new CaseTimelineYamlService();

module.exports = caseTimelineYamlService;