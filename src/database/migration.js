/**
 * 数据库迁移系统
 * 管理数据库 schema 的版本控制和升级
 */

const path = require('path');
const fs = require('fs');

let logger = null;

// 设置 logger
function setLogger(log) {
  logger = log;
}

// 获取迁移文件列表
function getMigrations(migrationsDir) {
  try {
    if (!fs.existsSync(migrationsDir)) {
      return [];
    }

    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.js'))
      .sort();

    return files.map(file => {
      const migration = require(path.join(migrationsDir, file));
      return {
        file,
        ...migration
      };
    });
  } catch (error) {
    logger.error('获取迁移文件失败:', error);
    return [];
  }
}

// 创建迁移表
function createMigrationsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      executed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

// 获取已执行的迁移
function getExecutedMigrations(db) {
  try {
    return db.prepare('SELECT name FROM _migrations ORDER BY id').all();
  } catch (error) {
    return [];
  }
}

// 记录迁移执行
function recordMigration(db, name) {
  db.prepare('INSERT INTO _migrations (name) VALUES (?)').run(name);
}

// 回滚迁移记录
function unrecordMigration(db, name) {
  db.prepare('DELETE FROM _migrations WHERE name = ?').run(name);
}

/**
 * 执行数据库迁移
 * @param {Database} db - better-sqlite3 数据库实例
 * @param {string} migrationsDir - 迁移文件目录
 */
function migrate(db, migrationsDir) {
  try {
    createMigrationsTable(db);

    const migrations = getMigrations(migrationsDir);
    const executed = getExecutedMigrations(db);
    const executedNames = new Set(executed.map(m => m.name));

    const pendingMigrations = migrations.filter(m => !executedNames.has(m.name));

    if (pendingMigrations.length === 0) {
      logger.dbDebug('数据库已是最新版本');
      return { migrated: false, count: 0 };
    }

    logger.dbDebug(`执行 ${pendingMigrations.length} 个迁移...`);

    for (const migration of pendingMigrations) {
      try {
        logger.dbDebug(`执行迁移：${migration.file}`);

        if (migration.up) {
          migration.up(db);
        }

        recordMigration(db, migration.name);
        logger.dbDebug(`迁移成功：${migration.file}`);
      } catch (error) {
        logger.error(`迁移失败 [${migration.file}]:`, error);
        throw error;
      }
    }

    logger.dbDebug(`迁移完成，执行了 ${pendingMigrations.length} 个迁移`);
    return { migrated: true, count: pendingMigrations.length };
  } catch (error) {
    logger.error('执行迁移失败:', error);
    throw error;
  }
}

/**
 * 回滚数据库迁移
 * @param {Database} db - better-sqlite3 数据库实例
 * @param {string} migrationsDir - 迁移文件目录
 * @param {number} steps - 回滚步骤数，默认 1
 */
function rollback(db, migrationsDir, steps = 1) {
  try {
    const executed = getExecutedMigrations(db);

    if (executed.length === 0) {
      logger.dbDebug('没有可回滚的迁移');
      return { rolledBack: false, count: 0 };
    }

    const toRollback = executed.slice(-steps);

    for (const migration of toRollback.reverse()) {
      try {
        const migrationModule = require(path.join(migrationsDir, migration.name));

        logger.dbDebug(`回滚迁移：${migration.name}`);

        if (migrationModule.down) {
          migrationModule.down(db);
        }

        unrecordMigration(db, migration.name);
        logger.dbDebug(`回滚成功：${migration.name}`);
      } catch (error) {
        logger.error(`回滚失败 [${migration.name}]:`, error);
        throw error;
      }
    }

    logger.dbDebug(`回滚完成，回滚了 ${toRollback.length} 个迁移`);
    return { rolledBack: true, count: toRollback.length };
  } catch (error) {
    logger.error('回滚迁移失败:', error);
    throw error;
  }
}

/**
 * 获取迁移状态
 * @param {Database} db - better-sqlite3 数据库实例
 * @param {string} migrationsDir - 迁移文件目录
 */
function getStatus(db, migrationsDir) {
  createMigrationsTable(db);

  const migrations = getMigrations(migrationsDir);
  const executed = getExecutedMigrations(db);
  const executedNames = new Set(executed.map(m => m.name));

  return {
    executed: migrations.filter(m => executedNames.has(m.name)),
    pending: migrations.filter(m => !executedNames.has(m.name)),
    total: migrations.length
  };
}

module.exports = {
  setLogger,
  migrate,
  rollback,
  getStatus
};
