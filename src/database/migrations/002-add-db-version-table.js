/**
 * 002-add-db-version-table
 * 添加数据库版本信息表
 */

module.exports = {
  name: '002-add-db-version-table.js',

  up(db) {
    // 创建数据库版本表
    db.exec(`
      CREATE TABLE IF NOT EXISTS _db_version (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        version INTEGER NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 插入初始版本号
    db.exec(`
      INSERT OR REPLACE INTO _db_version (id, version, updated_at)
      VALUES (1, 2, datetime('now'))
    `);
  },

  down(db) {
    db.exec('DROP TABLE IF EXISTS _db_version');
  }
};
