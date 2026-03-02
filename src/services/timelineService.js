const DatabaseService = require('./databaseService');
const { v4: uuidv4 } = require('uuid');

class TimelineService {
  
  // 获取案件的时间轴节点
  async getTimelineNodes(caseId) {
    try {
      const rows = await DatabaseService.all(
        'SELECT * FROM timeline_nodes WHERE case_id = ? ORDER BY due_date ASC', 
        [caseId]
      );
      
      // 解析JSON字段
      return rows.map(row => ({
        ...row,
        reminder_settings: DatabaseService.parseJSON(row.reminder_settings, {}),
        attachments: DatabaseService.parseJSON(row.attachments, []),
        is_hard_deadline: Boolean(row.is_hard_deadline),
        due_date: new Date(row.due_date),
        completed_at: row.completed_at ? new Date(row.completed_at) : null,
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at)
      }));
    } catch (error) {
      console.error('获取时间轴节点失败:', error);
      throw error;
    }
  }

  // 创建新的时间轴节点
  async createTimelineNode(nodeData) {
    try {
      const id = `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const now = new Date().toISOString();

      await DatabaseService.run(
        `INSERT INTO timeline_nodes 
         (id, case_id, name, description, due_date, is_hard_deadline, status, notes, reminder_settings, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          nodeData.case_id,
          nodeData.name,
          nodeData.description || null,
          nodeData.due_date,
          nodeData.is_hard_deadline ? 1 : 0,
          nodeData.status || 'pending',
          nodeData.notes || null,
          JSON.stringify(nodeData.reminder_settings || {}),
          now,
          now
        ]
      );

      // 🔧 新增：自动同步到YAML文件（通过IPC调用）
      try {
        if (window.electronAPI && window.electronAPI.syncCaseToYaml) {
          await window.electronAPI.syncCaseToYaml(nodeData.case_id);
          // console.log(`节点创建后已同步案件 ${nodeData.case_id} 到YAML`);
        }
      } catch (syncError) {
        console.warn('YAML同步失败，但不影响节点创建:', syncError.message);
      }

      return id;
    } catch (error) {
      console.error('创建时间轴节点失败:', error);
      throw error;
    }
  }

  // 更新时间轴节点
  async updateTimelineNode(id, updates) {
    try {
      const updateFields = [];
      const values = [];

      Object.keys(updates).forEach(key => {
        if (updates[key] !== undefined) {
          updateFields.push(`${key} = ?`);
          if (key === 'reminder_settings' || key === 'attachments') {
            values.push(JSON.stringify(updates[key]));
          } else if (key === 'is_hard_deadline') {
            values.push(updates[key] ? 1 : 0);
          } else if (key === 'due_date' && updates[key] instanceof Date) {
            values.push(updates[key].toISOString());
          } else if (key === 'completed_at' && updates[key] instanceof Date) {
            values.push(updates[key].toISOString());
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
        `UPDATE timeline_nodes SET ${updateFields.join(', ')} WHERE id = ?`,
        values
      );

      // 🔧 新增：自动同步到YAML文件（通过IPC调用）
      try {
        // 获取节点所属的案件ID
        const nodeInfo = await DatabaseService.get(
          'SELECT case_id FROM timeline_nodes WHERE id = ?',
          [id]
        );
        
        if (nodeInfo && window.electronAPI && window.electronAPI.syncCaseToYaml) {
          await window.electronAPI.syncCaseToYaml(nodeInfo.case_id);
          // console.log(`节点更新后已同步案件 ${nodeInfo.case_id} 到YAML`);
        }
      } catch (syncError) {
        console.warn('YAML同步失败，但不影响节点更新:', syncError.message);
      }
    } catch (error) {
      console.error('更新时间轴节点失败:', error);
      throw error;
    }
  }

  // 删除时间轴节点
  async deleteTimelineNode(id) {
    try {
      // 🔧 删除前先获取案件ID用于同步
      const nodeInfo = await DatabaseService.get(
        'SELECT case_id FROM timeline_nodes WHERE id = ?',
        [id]
      );

      await DatabaseService.run('DELETE FROM timeline_nodes WHERE id = ?', [id]);

      // 🔧 新增：自动同步到YAML文件（通过IPC调用）
      if (nodeInfo && window.electronAPI && window.electronAPI.syncCaseToYaml) {
        try {
          await window.electronAPI.syncCaseToYaml(nodeInfo.case_id);
          // console.log(`节点删除后已同步案件 ${nodeInfo.case_id} 到YAML`);
        } catch (syncError) {
          console.warn('YAML同步失败，但不影响节点删除:', syncError.message);
        }
      }
    } catch (error) {
      console.error('删除时间轴节点失败:', error);
      throw error;
    }
  }

  // 完成节点
  async completeNode(id, notes = null) {
    try {
      const updates = {
        status: 'completed',
        completed_at: new Date(),
        notes: notes
      };
      await this.updateTimelineNode(id, updates);
    } catch (error) {
      console.error('完成节点失败:', error);
      throw error;
    }
  }

  // 获取逾期节点
  async getOverdueNodes() {
    try {
      const now = new Date().toISOString();
      const rows = await DatabaseService.all(
        'SELECT * FROM timeline_nodes WHERE due_date < ? AND status = "pending" ORDER BY due_date ASC',
        [now]
      );
      
      return rows.map(row => ({
        ...row,
        reminder_settings: DatabaseService.parseJSON(row.reminder_settings, {}),
        attachments: DatabaseService.parseJSON(row.attachments, []),
        is_hard_deadline: Boolean(row.is_hard_deadline),
        due_date: new Date(row.due_date),
        completed_at: row.completed_at ? new Date(row.completed_at) : null,
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at)
      }));
    } catch (error) {
      console.error('获取逾期节点失败:', error);
      throw error;
    }
  }

  // 获取即将到期的节点
  async getUpcomingNodes(daysAhead = 7) {
    try {
      const now = new Date();
      const futureDate = new Date(now);
      futureDate.setDate(futureDate.getDate() + daysAhead);
      
      const rows = await DatabaseService.all(
        'SELECT * FROM timeline_nodes WHERE due_date BETWEEN ? AND ? AND status = "pending" ORDER BY due_date ASC',
        [now.toISOString(), futureDate.toISOString()]
      );
      
      return rows.map(row => ({
        ...row,
        reminder_settings: DatabaseService.parseJSON(row.reminder_settings, {}),
        attachments: DatabaseService.parseJSON(row.attachments, []),
        is_hard_deadline: Boolean(row.is_hard_deadline),
        due_date: new Date(row.due_date),
        completed_at: row.completed_at ? new Date(row.completed_at) : null,
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at)
      }));
    } catch (error) {
      console.error('获取即将到期节点失败:', error);
      throw error;
    }
  }
}

const timelineService = new TimelineService();
module.exports = timelineService;