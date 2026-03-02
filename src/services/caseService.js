const DatabaseService = require('./databaseService');

class CaseService {
  
  // 获取所有案件
  async getCases(filters = {}) {
    try {
      let sql = 'SELECT * FROM cases WHERE 1=1';
      const params = [];

      // 添加搜索条件
      if (filters.keyword) {
        sql += ' AND (case_name LIKE ? OR case_number LIKE ? OR client_info LIKE ?)';
        const keyword = `%${filters.keyword}%`;
        params.push(keyword, keyword, keyword);
      }

      if (filters.status) {
        sql += ' AND status = ?';
        params.push(filters.status);
      }

      if (filters.case_type) {
        sql += ' AND case_type = ?';
        params.push(filters.case_type);
      }

      sql += ' ORDER BY created_at DESC';

      const rows = await DatabaseService.all(sql, params);
      
      // 解析JSON字段
      return rows.map(row => ({
        ...row,
        tags: DatabaseService.parseJSON(row.tags, []),
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at)
      }));
    } catch (error) {
      console.error('获取案件列表失败:', error);
      throw error;
    }
  }

  // 根据ID获取案件
  async getCaseById(id) {
    try {
      const row = await DatabaseService.get('SELECT * FROM cases WHERE id = ?', [id]);
      
      if (!row) {
        return null;
      }

      return {
        ...row,
        tags: DatabaseService.parseJSON(row.tags, []),
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at)
      };
    } catch (error) {
      console.error('获取案件详情失败:', error);
      throw error;
    }
  }

  // 创建案件
  async createCase(caseData) {
    try {
      const id = `case_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const now = new Date().toISOString();

      await DatabaseService.run(
        `INSERT INTO cases 
         (id, case_name, case_number, client_info, case_type, status, assigned_to, tags, template_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          caseData.case_name,
          caseData.case_number || null,
          caseData.client_info || null,
          caseData.case_type,
          'active',
          caseData.assigned_to,
          JSON.stringify(caseData.tags || []),
          caseData.template_id || null,
          now,
          now
        ]
      );

      // 如果使用了模板，生成时间节点
      if (caseData.template_id) {
        await this.generateTimelineFromTemplate(id, caseData.template_id);
      }

      // 🔧 新增：创建案件后生成初始YAML文件（通过IPC调用）
      try {
        if (window.electronAPI && window.electronAPI.syncCaseToYaml) {
          await window.electronAPI.syncCaseToYaml(id);
          console.log(`已为案件 ${id} 创建初始YAML文件`);
        }
      } catch (yamlError) {
        console.warn('创建初始YAML文件失败，但不影响案件创建:', yamlError.message);
      }

      return id;
    } catch (error) {
      console.error('创建案件失败:', error);
      throw error;
    }
  }

  // 更新案件
  async updateCase(id, updates) {
    try {
      const updateFields = [];
      const values = [];

      Object.keys(updates).forEach(key => {
        if (updates[key] !== undefined) {
          updateFields.push(`${key} = ?`);
          if (key === 'tags') {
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
        `UPDATE cases SET ${updateFields.join(', ')} WHERE id = ?`,
        values
      );
    } catch (error) {
      console.error('更新案件失败:', error);
      throw error;
    }
  }

  // 删除案件
  async deleteCase(id) {
    try {
      // 先删除相关的时间轴节点
      await DatabaseService.run('DELETE FROM timeline_nodes WHERE case_id = ?', [id]);
      
      // 删除案件记录
      await DatabaseService.run('DELETE FROM cases WHERE id = ?', [id]);

      // 🔧 新增：删除对应的YAML文件（通过IPC调用）
      try {
        if (window.electronAPI && window.electronAPI.deleteCaseYaml) {
          const deleted = await window.electronAPI.deleteCaseYaml(id);
          if (deleted) {
            console.log(`已删除案件 ${id} 的YAML文件`);
          }
        }
      } catch (yamlError) {
        console.warn('删除YAML文件失败，但不影响案件删除:', yamlError.message);
      }
    } catch (error) {
      console.error('删除案件失败:', error);
      throw error;
    }
  }

  // 根据模板生成时间轴
  async generateTimelineFromTemplate(caseId, templateId) {
    try {
      // 获取模板
      const template = await DatabaseService.get(
        'SELECT * FROM case_type_templates WHERE id = ?',
        [templateId]
      );

      if (!template) {
        throw new Error('模板不存在');
      }

      const nodesDefinition = JSON.parse(template.nodes_definition || '[]');
      const now = new Date();

      // 生成时间节点
      for (const nodeTemplate of nodesDefinition) {
        const dueDate = new Date(now);
        dueDate.setDate(dueDate.getDate() + nodeTemplate.days_from_start);

        const nodeId = `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const nodeNow = new Date().toISOString();

        await DatabaseService.run(
          `INSERT INTO timeline_nodes 
           (id, case_id, template_node_id, name, description, due_date, is_hard_deadline, status, reminder_settings, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nodeId,
            caseId,
            nodeTemplate.id,
            nodeTemplate.name,
            nodeTemplate.description || null,
            dueDate.toISOString(),
            nodeTemplate.is_hard_deadline ? 1 : 0,
            'pending',
            JSON.stringify({
              enabled: true,
              days_before: nodeTemplate.default_reminder_days,
              reminder_type: 'in_app'
            }),
            nodeNow,
            nodeNow
          ]
        );
      }
    } catch (error) {
      console.error('生成时间轴失败:', error);
      throw error;
    }
  }

  // 获取案件统计信息
  async getCaseStats() {
    try {
      const totalResult = await DatabaseService.get('SELECT COUNT(*) as total FROM cases');
      const activeResult = await DatabaseService.get('SELECT COUNT(*) as active FROM cases WHERE status = ?', ['active']);
      const archivedResult = await DatabaseService.get('SELECT COUNT(*) as archived FROM cases WHERE status = ?', ['archived']);

      return {
        total: totalResult.total,
        active: activeResult.active,
        archived: archivedResult.archived
      };
    } catch (error) {
      console.error('获取案件统计失败:', error);
      throw error;
    }
  }
}

const caseService = new CaseService();
module.exports = caseService;