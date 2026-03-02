/**
 * 001-initial-schema
 * 初始数据库表结构
 */

module.exports = {
  name: '001-initial-schema.js',

  up(db) {
    // 案件表
    db.exec(`
      CREATE TABLE IF NOT EXISTS cases (
        id TEXT PRIMARY KEY,
        case_name TEXT NOT NULL,
        case_number TEXT,
        client_info TEXT,
        case_type TEXT NOT NULL,
        status TEXT NOT NULL,
        assigned_to TEXT NOT NULL,
        tags TEXT,
        template_id TEXT,
        case_start_date DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 案件类型模板表
    db.exec(`
      CREATE TABLE IF NOT EXISTS case_type_templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        case_type TEXT NOT NULL,
        is_system_preset INTEGER DEFAULT 0,
        nodes_definition TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 时间节点表
    db.exec(`
      CREATE TABLE IF NOT EXISTS timeline_nodes (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL,
        template_node_id TEXT,
        name TEXT NOT NULL,
        description TEXT,
        due_date DATETIME NOT NULL,
        is_hard_deadline INTEGER DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        priority TEXT DEFAULT 'medium',
        completed_at DATETIME,
        notes TEXT,
        attachments TEXT,
        reminder_settings TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (case_id) REFERENCES cases (id) ON DELETE CASCADE
      )
    `);

    // 标签表
    db.exec(`
      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        color TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 案件标签关联表
    db.exec(`
      CREATE TABLE IF NOT EXISTS case_tags (
        case_id TEXT,
        tag_id TEXT,
        PRIMARY KEY (case_id, tag_id),
        FOREIGN KEY (case_id) REFERENCES cases (id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags (id) ON DELETE CASCADE
      )
    `);

    // 创建索引
    db.exec('CREATE INDEX IF NOT EXISTS idx_cases_status ON cases (status)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_cases_type ON cases (case_type)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_timeline_nodes_case_id ON timeline_nodes (case_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_timeline_nodes_due_date ON timeline_nodes (due_date)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_timeline_nodes_status ON timeline_nodes (status)');
  },

  down(db) {
    db.exec('DROP TABLE IF EXISTS case_tags');
    db.exec('DROP TABLE IF EXISTS tags');
    db.exec('DROP TABLE IF EXISTS timeline_nodes');
    db.exec('DROP TABLE IF EXISTS case_type_templates');
    db.exec('DROP TABLE IF EXISTS cases');
  }
};
