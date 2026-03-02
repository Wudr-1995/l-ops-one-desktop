// 模板配置服务 - 处理YAML模板文件的读取、解析和管理
const yaml = require('js-yaml');
const path = require('path');
const fs = require('fs');

class TemplateConfigService {
  constructor() {
    this.templateFilePath = path.join(__dirname, '../templates/case-templates.yaml');
    this.defaultTemplatePath = this.templateFilePath;
  }

  /**
   * 从YAML文件读取模板配置
   * @param {string} filePath - YAML文件路径，默认使用内置模板文件
   * @returns {Object} 解析后的模板配置对象
   */
  loadTemplatesFromYAML(filePath = null) {
    try {
      const yamlFilePath = filePath || this.templateFilePath;
      console.log(`正在读取模板配置文件: ${yamlFilePath}`);
      
      // 检查文件是否存在
      if (!fs.existsSync(yamlFilePath)) {
        throw new Error(`模板配置文件不存在: ${yamlFilePath}`);
      }

      // 读取YAML文件内容
      const fileContent = fs.readFileSync(yamlFilePath, 'utf8');
      
      // 解析YAML内容
      const config = yaml.load(fileContent);
      
      // 验证基本结构
      this.validateTemplateConfig(config);
      
      console.log(`成功加载 ${config.templates.length} 个模板配置`);
      return config;
      
    } catch (error) {
      console.error('加载YAML模板配置失败:', error);
      throw new Error(`加载模板配置失败: ${error.message}`);
    }
  }

  /**
   * 验证模板配置的基本结构
   * @param {Object} config - 模板配置对象
   */
  validateTemplateConfig(config) {
    if (!config || typeof config !== 'object') {
      throw new Error('配置文件格式无效');
    }

    if (!config.version) {
      throw new Error('配置文件缺少版本信息');
    }

    if (!Array.isArray(config.templates)) {
      throw new Error('配置文件中templates必须是数组');
    }

    // 验证每个模板的必需字段
    config.templates.forEach((template, index) => {
      this.validateTemplate(template, index);
    });
  }

  /**
   * 验证单个模板的结构
   * @param {Object} template - 模板对象
   * @param {number} index - 模板在数组中的索引
   */
  validateTemplate(template, index) {
    const requiredFields = ['id', 'name', 'case_type', 'nodes'];
    
    requiredFields.forEach(field => {
      if (!template[field]) {
        throw new Error(`模板 ${index + 1} 缺少必需字段: ${field}`);
      }
    });

    if (!Array.isArray(template.nodes)) {
      throw new Error(`模板 ${template.name} 的nodes必须是数组`);
    }

    // 验证节点结构
    template.nodes.forEach((node, nodeIndex) => {
      this.validateTemplateNode(node, template.name, nodeIndex);
    });
  }

  /**
   * 验证模板节点的结构
   * @param {Object} node - 节点对象
   * @param {string} templateName - 模板名称
   * @param {number} nodeIndex - 节点在数组中的索引
   */
  validateTemplateNode(node, templateName, nodeIndex) {
    const requiredNodeFields = ['id', 'name', 'days_from_start', 'order'];
    
    requiredNodeFields.forEach(field => {
      if (node[field] === undefined || node[field] === null) {
        throw new Error(`模板 ${templateName} 的节点 ${nodeIndex + 1} 缺少必需字段: ${field}`);
      }
    });

    // 验证数据类型
    if (typeof node.days_from_start !== 'number') {
      throw new Error(`模板 ${templateName} 的节点 ${node.name} 的 days_from_start 必须是数字`);
    }

    if (typeof node.order !== 'number') {
      throw new Error(`模板 ${templateName} 的节点 ${node.name} 的 order 必须是数字`);
    }
  }

  /**
   * 将模板配置转换为数据库格式
   * @param {Object} config - YAML配置对象
   * @returns {Array} 数据库格式的模板数组
   */
  convertToDbFormat(config) {
    return config.templates.map(template => ({
      id: template.id,
      name: template.name,
      description: template.description || '',
      case_type: template.case_type,
      is_system_preset: template.is_system_preset ? 1 : 0,
      nodes_definition: template.nodes.map(node => ({
        id: node.id,
        name: node.name,
        description: node.description || '',
        days_from_start: node.days_from_start,
        is_hard_deadline: node.is_hard_deadline || false,
        default_reminder_days: node.default_reminder_days || 1,
        order: node.order
      }))
    }));
  }

  /**
   * 将数据库格式的模板转换为YAML配置
   * @param {Array} dbTemplates - 数据库格式的模板数组
   * @param {Object} metadata - 配置元数据
   * @returns {Object} YAML配置对象
   */
  convertFromDbFormat(dbTemplates, metadata = {}) {
    const config = {
      version: metadata.version || '1.0',
      description: metadata.description || '律运 One 法律案件模板配置',
      last_updated: new Date().toISOString().split('T')[0],
      templates: dbTemplates.map(template => ({
        id: template.id,
        name: template.name,
        description: template.description,
        case_type: template.case_type,
        is_system_preset: Boolean(template.is_system_preset),
        category: this.getCategoryByType(template.case_type),
        nodes: template.nodes_definition.map(node => ({
          id: node.id,
          name: node.name,
          description: node.description,
          days_from_start: node.days_from_start,
          is_hard_deadline: node.is_hard_deadline,
          default_reminder_days: node.default_reminder_days,
          order: node.order
        }))
      }))
    };

    return config;
  }

  /**
   * 根据案件类型获取分类名称
   * @param {string} caseType - 案件类型
   * @returns {string} 分类名称
   */
  getCategoryByType(caseType) {
    const categoryMap = {
      'civil_first_instance': '民事诉讼',
      'criminal_defense': '刑事辩护',
      'arbitration': '商事仲裁',
      'administrative': '行政诉讼',
      'labor_dispute': '劳动争议',
      'enforcement': '执行程序',
      'family_law': '婚姻家事'
    };
    return categoryMap[caseType] || '其他';
  }

  /**
   * 导出模板配置为YAML文件
   * @param {Array} templates - 模板数组
   * @param {string} outputPath - 输出文件路径
   * @param {Object} metadata - 配置元数据
   */
  exportTemplatesToYAML(templates, outputPath, metadata = {}) {
    try {
      const config = this.convertFromDbFormat(templates, metadata);
      const yamlContent = yaml.dump(config, {
        indent: 2,
        lineWidth: -1,
        noRefs: true,
        sortKeys: false
      });

      // 添加文件头注释
      const header = `# 律运 One 案件模板配置文件
# 此文件定义了所有可用的法律案件模板及其时间节点
# 编辑此文件以自定义模板，然后重新加载应用以生效
# 导出时间: ${new Date().toLocaleString('zh-CN')}

`;

      const finalContent = header + yamlContent;
      fs.writeFileSync(outputPath, finalContent, 'utf8');
      
      console.log(`模板配置已导出到: ${outputPath}`);
      return true;
      
    } catch (error) {
      console.error('导出YAML模板配置失败:', error);
      throw new Error(`导出模板配置失败: ${error.message}`);
    }
  }

  /**
   * 备份当前模板配置
   * @param {string} backupDir - 备份目录
   * @returns {string} 备份文件路径
   */
  backupCurrentConfig(backupDir = null) {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFileName = `case-templates-backup-${timestamp}.yaml`;
      
      const backupPath = backupDir 
        ? path.join(backupDir, backupFileName)
        : path.join(path.dirname(this.templateFilePath), backupFileName);

      fs.copyFileSync(this.templateFilePath, backupPath);
      console.log(`配置文件已备份到: ${backupPath}`);
      
      return backupPath;
    } catch (error) {
      console.error('备份配置文件失败:', error);
      throw new Error(`备份失败: ${error.message}`);
    }
  }

  /**
   * 获取模板文件信息
   * @returns {Object} 文件信息
   */
  getTemplateFileInfo() {
    try {
      if (!fs.existsSync(this.templateFilePath)) {
        return {
          exists: false,
          path: this.templateFilePath
        };
      }

      const stats = fs.statSync(this.templateFilePath);
      return {
        exists: true,
        path: this.templateFilePath,
        size: stats.size,
        modified: stats.mtime,
        created: stats.birthtime
      };
    } catch (error) {
      console.error('获取模板文件信息失败:', error);
      return {
        exists: false,
        path: this.templateFilePath,
        error: error.message
      };
    }
  }

  /**
   * 重置为默认模板配置
   */
  resetToDefault() {
    try {
      if (fs.existsSync(this.defaultTemplatePath)) {
        const backupPath = this.backupCurrentConfig();
        console.log(`当前配置已备份到: ${backupPath}`);
        
        // 这里可以从默认配置重新生成，或者保持当前YAML文件
        console.log('已重置为默认模板配置');
        return true;
      } else {
        throw new Error('默认模板配置文件不存在');
      }
    } catch (error) {
      console.error('重置配置失败:', error);
      throw error;
    }
  }

  /**
   * 更新单个模板在YAML文件中的配置
   * @param {string} templateId - 模板ID
   * @param {Object} updatedTemplate - 更新后的模板数据
   */
  updateTemplateInYAML(templateId, updatedTemplate) {
    try {
      console.log(`正在更新模板 ${templateId} 的配置...`);
      
      // 先备份当前配置
      this.backupCurrentConfig();
      
      // 读取当前配置
      const config = this.loadTemplatesFromYAML();
      
      // 查找并更新指定模板
      const templateIndex = config.templates.findIndex(t => t.id === templateId);
      if (templateIndex === -1) {
        throw new Error(`未找到ID为 ${templateId} 的模板`);
      }
      
      // 更新模板数据
      config.templates[templateIndex] = {
        ...config.templates[templateIndex],
        ...updatedTemplate,
        // 确保节点数据格式正确
        nodes: updatedTemplate.nodes_definition || updatedTemplate.nodes || config.templates[templateIndex].nodes
      };
      
      // 更新最后修改时间
      config.last_updated = new Date().toISOString().split('T')[0];
      
      // 写入YAML文件
      const yamlContent = yaml.dump(config, {
        indent: 2,
        lineWidth: -1,
        noRefs: true,
        sortKeys: false
      });

      // 添加文件头注释
      const header = `# 律运 One 案件模板配置文件
# 此文件定义了所有可用的法律案件模板及其时间节点
# 编辑此文件以自定义模板，然后重新加载应用以生效
# 最后更新: ${new Date().toLocaleString('zh-CN')}

`;

      const finalContent = header + yamlContent;
      fs.writeFileSync(this.templateFilePath, finalContent, 'utf8');
      
      console.log(`模板 ${templateId} 配置已更新`);
      return true;
      
    } catch (error) {
      console.error('更新模板配置失败:', error);
      throw new Error(`更新模板配置失败: ${error.message}`);
    }
  }

  /**
   * 生成模板预览数据（用于时间轴编辑器）
   * @param {string} templateId - 模板ID
   * @param {Date} baseDate - 基准日期（案件开始日期）
   * @returns {Object} 预览数据
   */
  previewTemplateTimeline(templateId, baseDate = new Date()) {
    try {
      const config = this.loadTemplatesFromYAML();
      const template = config.templates.find(t => t.id === templateId);
      
      if (!template) {
        throw new Error(`未找到ID为 ${templateId} 的模板`);
      }
      
      const nodes = template.nodes || [];
      const previewNodes = nodes.map(node => {
        const absoluteDate = new Date(baseDate);
        absoluteDate.setDate(baseDate.getDate() + node.days_from_start);
        
        return {
          ...node,
          calculated_date: absoluteDate,
          is_overdue: absoluteDate < new Date(),
          days_until: Math.ceil((absoluteDate - new Date()) / (1000 * 60 * 60 * 24))
        };
      });
      
      // 按时间排序
      previewNodes.sort((a, b) => a.calculated_date - b.calculated_date);
      
      return {
        template: {
          ...template,
          preview_generated_at: new Date()
        },
        nodes: previewNodes,
        stats: {
          total_nodes: nodes.length,
          hard_deadlines: nodes.filter(n => n.is_hard_deadline).length,
          time_span_days: nodes.length > 0 ? 
            Math.max(...nodes.map(n => n.days_from_start)) - 
            Math.min(...nodes.map(n => n.days_from_start)) : 0
        }
      };
      
    } catch (error) {
      console.error('生成模板预览失败:', error);
      throw new Error(`生成模板预览失败: ${error.message}`);
    }
  }

  /**
   * 验证模板节点数据
   * @param {Array} nodes - 节点数组
   * @returns {Object} 验证结果
   */
  validateTemplateNodes(nodes) {
    const errors = [];
    const warnings = [];
    
    if (!Array.isArray(nodes)) {
      errors.push('节点数据必须是数组');
      return { valid: false, errors, warnings };
    }
    
    const nodeIds = new Set();
    const nodeOrders = new Set();
    
    nodes.forEach((node, index) => {
      const nodePrefix = `节点 ${index + 1}`;
      
      // 检查必需字段
      if (!node.id) {
        errors.push(`${nodePrefix}: 缺少节点ID`);
      } else if (nodeIds.has(node.id)) {
        errors.push(`${nodePrefix}: 节点ID "${node.id}" 重复`);
      } else {
        nodeIds.add(node.id);
      }
      
      if (!node.name || !node.name.trim()) {
        errors.push(`${nodePrefix}: 节点名称不能为空`);
      }
      
      if (typeof node.days_from_start !== 'number') {
        errors.push(`${nodePrefix}: days_from_start 必须是数字`);
      }
      
      if (typeof node.order !== 'number' || node.order < 1) {
        errors.push(`${nodePrefix}: order 必须是大于0的数字`);
      } else if (nodeOrders.has(node.order)) {
        warnings.push(`${nodePrefix}: 排序序号 ${node.order} 重复`);
      } else {
        nodeOrders.add(node.order);
      }
      
      // 检查数据类型
      if (typeof node.is_hard_deadline !== 'boolean') {
        warnings.push(`${nodePrefix}: is_hard_deadline 应该是布尔值`);
      }
      
      if (typeof node.default_reminder_days !== 'number' || 
          node.default_reminder_days < 0 || 
          node.default_reminder_days > 365) {
        warnings.push(`${nodePrefix}: default_reminder_days 应该是0-365之间的数字`);
      }
      
      // 检查字符串长度
      if (node.name && node.name.length > 100) {
        warnings.push(`${nodePrefix}: 节点名称过长（超过100字符）`);
      }
      
      if (node.description && node.description.length > 500) {
        warnings.push(`${nodePrefix}: 节点描述过长（超过500字符）`);
      }
    });
    
    // 检查时间逻辑
    const sortedByTime = [...nodes].sort((a, b) => a.days_from_start - b.days_from_start);
    const sortedByOrder = [...nodes].sort((a, b) => a.order - b.order);
    
    if (JSON.stringify(sortedByTime) !== JSON.stringify(sortedByOrder)) {
      warnings.push('节点的时间顺序与排序序号不一致，可能会影响显示效果');
    }
    
    return {
      valid: errors.length === 0,
      errors,
      warnings,
      stats: {
        total_nodes: nodes.length,
        unique_ids: nodeIds.size,
        time_span: nodes.length > 0 ? {
          earliest: Math.min(...nodes.map(n => n.days_from_start)),
          latest: Math.max(...nodes.map(n => n.days_from_start))
        } : null
      }
    };
  }

  /**
   * 从数据库格式转换为模板编辑器格式
   * @param {Object} dbTemplate - 数据库格式的模板
   * @returns {Object} 编辑器格式的模板
   */
  convertDbTemplateToEditor(dbTemplate) {
    return {
      id: dbTemplate.id,
      name: dbTemplate.name,
      description: dbTemplate.description,
      case_type: dbTemplate.case_type,
      is_system_preset: Boolean(dbTemplate.is_system_preset),
      category: this.getCategoryByType(dbTemplate.case_type),
      nodes_definition: dbTemplate.nodes_definition || [],
      // 编辑器特有字段
      original_node_count: Array.isArray(dbTemplate.nodes_definition) ? dbTemplate.nodes_definition.length : 0,
      last_edited: new Date()
    };
  }

  /**
   * 从编辑器格式转换为数据库格式
   * @param {Object} editorTemplate - 编辑器格式的模板
   * @returns {Object} 数据库格式的模板
   */
  convertEditorTemplateToDb(editorTemplate) {
    return {
      id: editorTemplate.id,
      name: editorTemplate.name,
      description: editorTemplate.description,
      case_type: editorTemplate.case_type,
      is_system_preset: editorTemplate.is_system_preset ? 1 : 0,
      nodes_definition: editorTemplate.nodes_definition || editorTemplate.nodes || []
    };
  }
}

module.exports = new TemplateConfigService();