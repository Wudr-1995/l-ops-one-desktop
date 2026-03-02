# 案件时间轴 YAML 文件说明

## 概述

此目录用于存储案件时间轴的YAML配置文件。每个案件都有对应的YAML文件，格式为 `case_[案件ID].yaml`。

## YAML文件格式

### 基本结构

```yaml
version: '1.0'                    # 文件格式版本
export_timestamp: '2025-08-13...' # 导出时间戳

case_info:                        # 案件基本信息
  id: case_20250813_abc123        # 案件ID
  name: "案件名称"                 # 案件名称
  case_number: "(2025)京..."      # 案件编号
  client_info: "当事人信息"        # 当事人信息
  case_type: civil_first_instance # 案件类型
  status: active                  # 案件状态
  # ... 其他字段

timeline_nodes:                   # 时间轴节点数组
  - id: node_001                  # 节点ID
    name: "节点名称"              # 节点名称
    due_date: '2025-08-20...'     # 到期日期
    is_hard_deadline: true        # 是否硬性截止
    status: pending               # 节点状态
    # ... 其他字段
```

### 详细字段说明

#### case_info 字段
- `id`: 案件唯一标识符
- `name`: 案件名称
- `case_number`: 法院案件编号
- `client_info`: 当事人信息
- `case_type`: 案件类型（对应模板类型）
- `status`: 案件状态 (active/completed/cancelled/suspended)
- `assigned_to`: 负责律师
- `tags`: 案件标签数组
- `template_id`: 使用的模板ID
- `case_start_date`: 案件开始日期
- `created_at`: 创建时间
- `updated_at`: 更新时间

#### timeline_nodes 字段
- `id`: 节点唯一标识符
- `template_node_id`: 对应的模板节点ID（如果从模板生成）
- `name`: 节点名称
- `description`: 节点描述
- `due_date`: 到期日期（ISO 8601格式）
- `is_hard_deadline`: 是否为硬性截止日期
- `status`: 节点状态 (pending/in_progress/completed/cancelled)
- `priority`: 优先级 (low/medium/high/urgent)
- `notes`: 备注信息（支持多行文本）
- `reminder_settings`: 提醒设置对象
- `attachments`: 附件数组
- `completed_at`: 完成时间
- `created_at`: 创建时间
- `updated_at`: 更新时间

#### reminder_settings 对象
```yaml
reminder_settings:
  enabled: true                    # 是否启用提醒
  days_before: [7, 3, 1]          # 提前提醒天数数组
  notification_methods:           # 通知方式数组
    - email
    - sms
    - system
```

#### attachments 数组
```yaml
attachments:
  - name: "文件名.pdf"             # 文件名
    path: "/documents/..."         # 文件路径
    uploaded_at: "2025-08-13..."   # 上传时间
```

## 使用方法

### 1. 导出案件时间轴
```javascript
const yamlService = require('../services/caseTimelineYamlService');

// 导出到默认位置
await yamlService.exportCaseToYamlFile(caseId);

// 导出到指定位置
await yamlService.exportCaseToYamlFile(caseId, '/path/to/export.yaml');
```

### 2. 导入案件时间轴
```javascript
// 从YAML文件导入
await yamlService.importCaseFromYamlFile('/path/to/case.yaml');

// 覆盖现有案件
await yamlService.importCaseFromYamlFile('/path/to/case.yaml', true);
```

### 3. 同步功能
```javascript
// 数据库同步到YAML
await yamlService.syncDatabaseToYaml(caseId);

// YAML同步到数据库
await yamlService.syncYamlToDatabase(caseId);
```

## 注意事项

1. **隐私保护**: 实际案件文件已添加到 `.gitignore`，不会被版本控制
2. **格式验证**: 导入时会自动验证YAML格式的正确性
3. **事务安全**: 导入操作使用数据库事务，确保数据一致性
4. **备份建议**: 重要案件建议定期导出YAML文件作为备份
5. **命名规范**: YAML文件名格式为 `case_[案件ID].yaml`

## 示例文件

参见 `example_case.yaml` 文件，包含完整的格式示例和注释说明。