const DatabaseService = require('./databaseService');
const CaseService = require('./caseService');

class DashboardService {
  
  // 获取每个案件的临期事件（每个案件只取时间上最早的未完成事件）
  async getPendingEvents() {
    try {
      // 获取每个案件最早的未完成事件
      const sql = `
        SELECT 
          tn.*,
          c.case_name,
          c.case_number,
          c.client_info,
          c.case_type,
          c.assigned_to
        FROM timeline_nodes tn
        INNER JOIN cases c ON tn.case_id = c.id
        WHERE tn.status = ?
        AND tn.due_date = (
          SELECT MIN(due_date) 
          FROM timeline_nodes 
          WHERE case_id = tn.case_id 
          AND status = ?
        )
        ORDER BY tn.due_date ASC
      `;
      
      const rows = await DatabaseService.all(sql, ['pending', 'pending']);
      
      // 解析数据并添加紧急程度标识
      const now = new Date();
      return rows.map(row => {
        const dueDate = new Date(row.due_date);
        const daysUntilDue = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));
        
        let urgency = 'normal';
        if (daysUntilDue < 0) {
          urgency = 'overdue';
        } else if (daysUntilDue <= 3) {
          urgency = 'urgent';
        } else if (daysUntilDue <= 7) {
          urgency = 'warning';
        }
        
        return {
          ...row,
          reminder_settings: DatabaseService.parseJSON(row.reminder_settings, {}),
          attachments: DatabaseService.parseJSON(row.attachments, []),
          is_hard_deadline: Boolean(row.is_hard_deadline),
          due_date: dueDate,
          completed_at: row.completed_at ? new Date(row.completed_at) : null,
          created_at: new Date(row.created_at),
          updated_at: new Date(row.updated_at),
          daysUntilDue,
          urgency
        };
      });
    } catch (error) {
      console.error('获取临期事件失败:', error);
      throw error;
    }
  }

  // 获取逾期事件
  async getOverdueEvents() {
    try {
      const sql = `
        SELECT 
          tn.*,
          c.case_name,
          c.case_number,
          c.client_info,
          c.case_type,
          c.assigned_to
        FROM timeline_nodes tn
        INNER JOIN cases c ON tn.case_id = c.id
        WHERE tn.status = ? 
        AND tn.due_date < ?
        ORDER BY tn.due_date ASC
      `;
      
      const now = new Date().toISOString();
      const rows = await DatabaseService.all(sql, ['pending', now]);
      
      return rows.map(row => ({
        ...row,
        reminder_settings: DatabaseService.parseJSON(row.reminder_settings, {}),
        attachments: DatabaseService.parseJSON(row.attachments, []),
        is_hard_deadline: Boolean(row.is_hard_deadline),
        due_date: new Date(row.due_date),
        completed_at: row.completed_at ? new Date(row.completed_at) : null,
        created_at: new Date(row.created_at),
        updated_at: new Date(row.updated_at),
        urgency: 'overdue'
      }));
    } catch (error) {
      console.error('获取逾期事件失败:', error);
      throw error;
    }
  }

  // 获取即将到期的事件
  async getUpcomingEvents(daysAhead = 7) {
    try {
      const now = new Date();
      const futureDate = new Date(now);
      futureDate.setDate(futureDate.getDate() + daysAhead);
      
      const sql = `
        SELECT 
          tn.*,
          c.case_name,
          c.case_number,
          c.client_info,
          c.case_type,
          c.assigned_to
        FROM timeline_nodes tn
        INNER JOIN cases c ON tn.case_id = c.id
        WHERE tn.status = ? 
        AND tn.due_date BETWEEN ? AND ?
        ORDER BY tn.due_date ASC
      `;
      
      const rows = await DatabaseService.all(sql, ['pending', now.toISOString(), futureDate.toISOString()]);
      
      return rows.map(row => {
        const dueDate = new Date(row.due_date);
        const daysUntilDue = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));
        
        let urgency = 'normal';
        if (daysUntilDue <= 3) {
          urgency = 'urgent';
        } else if (daysUntilDue <= 7) {
          urgency = 'warning';
        }
        
        return {
          ...row,
          reminder_settings: DatabaseService.parseJSON(row.reminder_settings, {}),
          attachments: DatabaseService.parseJSON(row.attachments, []),
          is_hard_deadline: Boolean(row.is_hard_deadline),
          due_date: dueDate,
          completed_at: row.completed_at ? new Date(row.completed_at) : null,
          created_at: new Date(row.created_at),
          updated_at: new Date(row.updated_at),
          daysUntilDue,
          urgency
        };
      });
    } catch (error) {
      console.error('获取即将到期事件失败:', error);
      throw error;
    }
  }

  // 获取看板统计数据
  async getDashboardStats() {
    try {
      const [overdueCount, urgentCount, warningCount, totalActiveEvents] = await Promise.all([
        DatabaseService.get(
          'SELECT COUNT(*) as count FROM timeline_nodes WHERE status = ? AND due_date < ?',
          ['pending', new Date().toISOString()]
        ),
        DatabaseService.get(
          'SELECT COUNT(*) as count FROM timeline_nodes WHERE status = ? AND due_date BETWEEN ? AND ?',
          ['pending', new Date().toISOString(), new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()]
        ),
        DatabaseService.get(
          'SELECT COUNT(*) as count FROM timeline_nodes WHERE status = ? AND due_date BETWEEN ? AND ?',
          ['pending', new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(), new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()]
        ),
        DatabaseService.get(
          'SELECT COUNT(*) as count FROM timeline_nodes WHERE status = ?',
          ['pending']
        )
      ]);

      return {
        overdue: overdueCount.count,
        urgent: urgentCount.count,
        warning: warningCount.count,
        total: totalActiveEvents.count
      };
    } catch (error) {
      console.error('获取看板统计数据失败:', error);
      throw error;
    }
  }
}

const dashboardService = new DashboardService();
module.exports = dashboardService;