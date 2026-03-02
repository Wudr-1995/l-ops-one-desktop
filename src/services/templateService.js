const DatabaseService = require('./databaseService');

class TemplateService {
  
  // 获取所有案件类型模板
  async getTemplates() {
    try {
      const rows = await DatabaseService.all('SELECT * FROM case_type_templates ORDER BY is_system_preset DESC, name ASC');
      
      // 解析JSON字段
      return rows.map(row => ({
        ...row,
        nodes_definition: JSON.parse(row.nodes_definition || '[]'),
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at)
      }));
    } catch (error) {
      console.error('获取模板列表失败:', error);
      throw error;
    }
  }

  // 根据ID获取模板
  async getTemplateById(id) {
    try {
      const row = await DatabaseService.get('SELECT * FROM case_type_templates WHERE id = ?', [id]);
      
      if (!row) {
        return null;
      }

      return {
        ...row,
        nodes_definition: JSON.parse(row.nodes_definition || '[]'),
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at)
      };
    } catch (error) {
      console.error('获取模板详情失败:', error);
      throw error;
    }
  }

  // 获取系统预设模板
  async getSystemTemplates() {
    try {
      const rows = await DatabaseService.all('SELECT * FROM case_type_templates WHERE is_system_preset = 1 ORDER BY name ASC');
      
      return rows.map(row => ({
        ...row,
        nodes_definition: JSON.parse(row.nodes_definition || '[]'),
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at)
      }));
    } catch (error) {
      console.error('获取系统模板失败:', error);
      throw error;
    }
  }

  // 获取用户自定义模板
  async getUserTemplates() {
    try {
      const rows = await DatabaseService.all('SELECT * FROM case_type_templates WHERE is_system_preset = 0 ORDER BY name ASC');
      
      return rows.map(row => ({
        ...row,
        nodes_definition: JSON.parse(row.nodes_definition || '[]'),
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at)
      }));
    } catch (error) {
      console.error('获取用户模板失败:', error);
      throw error;
    }
  }

  // 创建新模板
  async createTemplate(templateData) {
    try {
      const id = `tpl_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const now = new Date().toISOString();

      await DatabaseService.run(
        `INSERT INTO case_type_templates 
         (id, name, description, case_type, is_system_preset, nodes_definition, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          templateData.name,
          templateData.description || null,
          templateData.case_type,
          0, // 用户创建的模板
          JSON.stringify(templateData.nodes_definition || []),
          now,
          now
        ]
      );

      return id;
    } catch (error) {
      console.error('创建模板失败:', error);
      throw error;
    }
  }

  // 更新模板
  async updateTemplate(id, updates) {
    try {
      const updateFields = [];
      const values = [];

      Object.keys(updates).forEach(key => {
        if (updates[key] !== undefined) {
          updateFields.push(`${key} = ?`);
          if (key === 'nodes_definition') {
            values.push(JSON.stringify(updates[key]));
          } else {
            values.push(updates[key]);
          }
        }
      });

      if (updateFields.length === 0) {
        return;
      }

      updateFields.push('updated_at = ?');
      values.push(new Date().toISOString());
      values.push(id);

      await DatabaseService.run(
        `UPDATE case_type_templates SET ${updateFields.join(', ')} WHERE id = ?`,
        values
      );
    } catch (error) {
      console.error('更新模板失败:', error);
      throw error;
    }
  }

  // 删除模板（只能删除用户创建的模板）
  async deleteTemplate(id) {
    try {
      await DatabaseService.run('DELETE FROM case_type_templates WHERE id = ? AND is_system_preset = 0', [id]);
    } catch (error) {
      console.error('删除模板失败:', error);
      throw error;
    }
  }

  // 复制模板
  async duplicateTemplate(id, newName) {
    try {
      const original = await this.getTemplateById(id);
      if (!original) {
        throw new Error('原模板不存在');
      }

      return await this.createTemplate({
        name: newName || `${original.name} - 副本`,
        description: original.description,
        case_type: original.case_type,
        nodes_definition: original.nodes_definition
      });
    } catch (error) {
      console.error('复制模板失败:', error);
      throw error;
    }
  }
}

const templateService = new TemplateService();
module.exports = templateService;