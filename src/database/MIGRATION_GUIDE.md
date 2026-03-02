# 数据库迁移指南

## 概述

本项目使用基于文件的数据库迁移系统来管理 SQLite 数据库 schema 的版本控制。

## 目录结构

```
src/database/
├── database.js          # 数据库服务主文件
├── migration.js         # 迁移系统核心逻辑
├── migrations/          # 迁移文件目录
│   ├── 001-initial-schema.js
│   └── 002-add-db-version-table.js
```

## 创建新迁移

1. 在 `src/database/migrations/` 目录下创建新的迁移文件
2. 文件名格式：`NNN-description.js`（如：`003-add-index-to-cases.js`）
3. 迁移文件必须导出以下结构：

```javascript
module.exports = {
  name: '003-add-index-to-cases.js',

  up(db) {
    // 升级操作
    db.exec('CREATE INDEX IF NOT EXISTS idx_cases_created_at ON cases (created_at)');
  },

  down(db) {
    // 回滚操作
    db.exec('DROP INDEX IF EXISTS idx_cases_created_at');
  }
};
```

## 迁移 API

### migrate(db, migrationsDir)
执行所有待执行的迁移

### rollback(db, migrationsDir, steps = 1)
回滚指定步骤数的迁移

### getStatus(db, migrationsDir)
获取迁移状态（已执行/待执行）

## 使用示例

### 在开发环境回滚迁移
```javascript
const DatabaseService = require('./database/database');
DatabaseService.initialize();
DatabaseService.rollback(1); // 回滚最后一个迁移
```

### 查看迁移状态
```javascript
const status = DatabaseService.getMigrationStatus();
console.log('已执行的迁移:', status.executed);
console.log('待执行的迁移:', status.pending);
```

## 注意事项

1. 迁移文件按文件名排序执行，确保文件名序号正确
2. 每个迁移文件必须有 `up` 和 `down` 方法
3. 迁移文件一旦发布到生产环境，不应修改其内容
4. 生产环境执行迁移前务必先备份数据库
