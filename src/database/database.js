const Database = require('better-sqlite3');
const path = require('path');
const { app } = require('electron');
const fs = require('fs');

// 安全地加载 logger，避免打包后的路径问题
let logger;
try {
  logger = require('../utils/logger');
} catch (error) {
  logger = {
    dbDebug: () => {},
    info: (...args) => console.log('[INFO]', ...args),
    warn: (...args) => console.warn('[WARN]', ...args),
    error: (...args) => console.error('[ERROR]', ...args)
  };
}

// 导入迁移系统
const migration = require('./migration');

class DatabaseService {
  constructor() {
    this.db = null;
    this.dbPath = null;
  }

  // 初始化数据库
  initialize() {
    try {
      // 确定数据库文件路径
      const userDataPath = app.getPath('userData');
      this.dbPath = path.join(userDataPath, 'l-ops-one.db');

      // 确保目录存在
      const dbDir = path.dirname(this.dbPath);
      if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
      }

      // 连接数据库
      this.db = new Database(this.dbPath);
      logger.dbDebug('数据库连接成功:', this.dbPath);

      // 启用外键约束
      this.db.pragma('foreign_keys = ON');

      // 初始化迁移系统
      migration.setLogger(logger);

      // 执行数据库迁移
      const migrationsDir = path.join(__dirname, 'migrations');
      migration.migrate(this.db, migrationsDir);

      // 插入默认数据
      this.insertDefaultData();

      return true;
    } catch (error) {
      logger.error('数据库初始化失败:', error);
      throw error;
    }
  }

  // 执行数据库迁移回滚（用于开发环境）
  rollback(steps = 1) {
    try {
      const migrationsDir = path.join(__dirname, 'migrations');
      return migration.rollback(this.db, migrationsDir, steps);
    } catch (error) {
      logger.error('数据库回滚失败:', error);
      throw error;
    }
  }

  // 获取迁移状态
  getMigrationStatus() {
    try {
      const migrationsDir = path.join(__dirname, 'migrations');
      return migration.getStatus(this.db, migrationsDir);
    } catch (error) {
      logger.error('获取迁移状态失败:', error);
      throw error;
    }
  }

  // 插入默认数据
  insertDefaultData() {
    logger.dbDebug('开始插入默认模板数据...');

    try {
      // 从 YAML 文件读取模板配置
      const TemplateConfigService = require('../services/templateConfigService');
      const yamlConfig = TemplateConfigService.loadTemplatesFromYAML();
      const templates = TemplateConfigService.convertToDbFormat(yamlConfig);

      logger.dbDebug(`从 YAML 配置加载了 ${templates.length} 个模板`);

      // 使用 INSERT OR REPLACE 确保模板能被更新
      const insertStmt = this.db.prepare(
        `INSERT OR REPLACE INTO case_type_templates
         (id, name, description, case_type, is_system_preset, nodes_definition, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
      );

      let insertedCount = 0;
      let updatedCount = 0;

      templates.forEach(template => {
        try {
          const existing = this.db.prepare(
            'SELECT id FROM case_type_templates WHERE id = ?'
          ).get(template.id);

          const result = insertStmt.run(
            template.id,
            template.name,
            template.description,
            template.case_type,
            template.is_system_preset,
            JSON.stringify(template.nodes_definition)
          );

          if (existing) {
            updatedCount++;
            logger.dbDebug(`更新模板：${template.name}`);
          } else {
            insertedCount++;
            logger.dbDebug(`新增模板：${template.name}`);
          }
        } catch (error) {
          logger.error(`插入模板失败 [${template.id}]:`, error);
        }
      });

      logger.dbDebug(`模板数据处理完成：新增 ${insertedCount} 个，更新 ${updatedCount} 个`);

      // 验证插入结果
      const finalCount = this.db.prepare(
        'SELECT COUNT(*) as count FROM case_type_templates WHERE is_system_preset = 1'
      ).get();
      logger.dbDebug(`数据库中现有系统模板总数：${finalCount.count}`);

    } catch (error) {
      logger.error('从 YAML 加载模板失败，回退到硬编码模板:', error);

      // 回退到硬编码模板（保持向后兼容）
      const templates = this.getEnhancedCaseTemplates();
      logger.dbDebug(`回退使用硬编码模板：${templates.length} 个`);

      const insertStmt = this.db.prepare(
        `INSERT OR REPLACE INTO case_type_templates
         (id, name, description, case_type, is_system_preset, nodes_definition, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
      );

      templates.forEach(template => {
        try {
          insertStmt.run(
            template.id,
            template.name,
            template.description,
            template.case_type,
            template.is_system_preset,
            JSON.stringify(template.nodes_definition)
          );
        } catch (insertError) {
          logger.error(`插入回退模板失败 [${template.id}]:`, insertError);
        }
      });
    }
  }

  // 获取增强的案件类型模板定义
  getEnhancedCaseTemplates() {
    return [
      {
        id: 'tpl_civil_first_instance',
        name: '民事一审标准流程（普通程序）',
        description: '民事一审案件的完整处理流程，包含所有关键时间节点',
        case_type: 'civil_first_instance',
        is_system_preset: 1,
        nodes_definition: [
          { id: 'consultation', name: '首次法律咨询', description: '当事人咨询，评估案件', days_from_start: -30, is_hard_deadline: false, default_reminder_days: 3, order: 1 },
          { id: 'contract_signing', name: '签订委托代理协议', description: '签署委托协议，收取授权材料', days_from_start: -7, is_hard_deadline: false, default_reminder_days: 1, order: 2 },
          { id: 'statute_check', name: '诉讼时效核查', description: '确认诉讼时效未过期', days_from_start: -3, is_hard_deadline: true, default_reminder_days: 7, order: 3 },
          { id: 'doc_preparation', name: '起诉材料准备完毕', description: '准备起诉状及相关证据材料', days_from_start: 0, is_hard_deadline: false, default_reminder_days: 2, order: 4 },
          { id: 'court_fees', name: '诉讼费缴纳', description: '立案后 3 日内缴纳诉讼费', days_from_start: 3, is_hard_deadline: true, default_reminder_days: 2, order: 5 },
          { id: 'filing_acceptance', name: '立案受理通知书送达', description: '法院出具受理通知书', days_from_start: 7, is_hard_deadline: false, default_reminder_days: 1, order: 6 },
          { id: 'receipt_delivery', name: '缴费收据、受理通知书交付', description: '将相关文件交付当事人', days_from_start: 8, is_hard_deadline: false, default_reminder_days: 1, order: 7 },
          { id: 'service_to_defendant', name: '对方当事人送达完成', description: '法院送达起诉状副本给被告', days_from_start: 12, is_hard_deadline: false, default_reminder_days: 1, order: 8 },
          { id: 'defendant_response', name: '被告答辩期届满', description: '被告 15 日答辩期（跨域 30-60 日）', days_from_start: 27, is_hard_deadline: true, default_reminder_days: 3, order: 9 },
          { id: 'evidence_exchange', name: '证据交换会议', description: '答辩期届满后 10 日内举行', days_from_start: 37, is_hard_deadline: false, default_reminder_days: 3, order: 10 },
          { id: 'evidence_deadline', name: '举证期限届满', description: '受理后 3 个月内或法官指定期间', days_from_start: 90, is_hard_deadline: true, default_reminder_days: 7, order: 11 },
          { id: 'trial_notice', name: '开庭通知送达', description: '开庭前至少 3 日通知', days_from_start: 117, is_hard_deadline: false, default_reminder_days: 1, order: 12 },
          { id: 'court_hearing', name: '开庭审理', description: '法庭审理日期', days_from_start: 120, is_hard_deadline: true, default_reminder_days: 3, order: 13 },
          { id: 'judgment_delivery', name: '判决书送达', description: '一审审限 6 个月内', days_from_start: 180, is_hard_deadline: false, default_reminder_days: 1, order: 14 },
          { id: 'appeal_deadline', name: '上诉期限届满', description: '判决送达后 15 日内上诉', days_from_start: 195, is_hard_deadline: true, default_reminder_days: 5, order: 15 },
          { id: 'judgment_effective', name: '生效法律文书领取', description: '判决生效后领取生效证明', days_from_start: 196, is_hard_deadline: false, default_reminder_days: 1, order: 16 },
          { id: 'enforcement_deadline', name: '申请强制执行期限', description: '生效后 2 年内申请执行', days_from_start: 926, is_hard_deadline: true, default_reminder_days: 30, order: 17 },
          { id: 'case_closure', name: '结案报告、档案整理', description: '案件结案材料整理交付', days_from_start: 200, is_hard_deadline: false, default_reminder_days: 3, order: 18 }
        ]
      },
      {
        id: 'tpl_criminal_defense',
        name: '刑事辩护标准流程',
        description: '刑事案件辩护全流程，涵盖侦查、起诉、审判各阶段',
        case_type: 'criminal_defense',
        is_system_preset: 1,
        nodes_definition: [
          { id: 'detention_notice', name: '拘留通知', description: '立案拘留 0-3 日内', days_from_start: 0, is_hard_deadline: false, default_reminder_days: 1, order: 1 },
          { id: 'lawyer_meeting', name: '律师会见申请', description: '拘留后 24 小时内申请会见权', days_from_start: 1, is_hard_deadline: true, default_reminder_days: 0, order: 2 },
          { id: 'arrest_review', name: '逮捕审查期限', description: '拘留后 3 日内（最长 7 日）', days_from_start: 3, is_hard_deadline: true, default_reminder_days: 1, order: 3 },
          { id: 'investigation_custody', name: '侦查羁押期限', description: '一般 2 个月，重大复杂案可延长', days_from_start: 60, is_hard_deadline: true, default_reminder_days: 7, order: 4 },
          { id: 'investigation_complete', name: '侦查终结、移送审查起诉', description: '侦查机关移送检察院', days_from_start: 65, is_hard_deadline: false, default_reminder_days: 1, order: 5 },
          { id: 'prosecution_review', name: '检察院审查起诉期限', description: '1 个月，重大复杂案延长 15 日', days_from_start: 95, is_hard_deadline: true, default_reminder_days: 5, order: 6 },
          { id: 'supplementary_investigation', name: '补充侦查期限', description: '退回补充侦查 1 个月×2 次', days_from_start: 155, is_hard_deadline: true, default_reminder_days: 7, order: 7 },
          { id: 'prosecution_filed', name: '公诉起诉到法院受理', description: '检察院向法院提起公诉', days_from_start: 158, is_hard_deadline: false, default_reminder_days: 1, order: 8 },
          { id: 'trial_preparation', name: '一审审限开始', description: '普通程序 2 个月，最长 6 个月', days_from_start: 160, is_hard_deadline: false, default_reminder_days: 3, order: 9 },
          { id: 'court_trial', name: '法庭审理', description: '开庭审理', days_from_start: 200, is_hard_deadline: true, default_reminder_days: 3, order: 10 },
          { id: 'judgment_announcement', name: '判决宣告、送达', description: '一审判决书送达', days_from_start: 220, is_hard_deadline: false, default_reminder_days: 1, order: 11 },
          { id: 'appeal_deadline', name: '上诉/抗诉期限', description: '判决 10 日、裁定 5 日内上诉', days_from_start: 230, is_hard_deadline: true, default_reminder_days: 3, order: 12 },
          { id: 'second_trial', name: '二审审限', description: '2 个月，复杂案 3 个月', days_from_start: 290, is_hard_deadline: true, default_reminder_days: 7, order: 13 },
          { id: 'execution_delivery', name: '生效裁判交付执行', description: '刑期执行，羁押折抵', days_from_start: 295, is_hard_deadline: false, default_reminder_days: 1, order: 14 },
          { id: 'case_closure', name: '辩护工作结案', description: '案件材料整理归档', days_from_start: 300, is_hard_deadline: false, default_reminder_days: 3, order: 15 }
        ]
      },
      {
        id: 'tpl_arbitration',
        name: '仲裁案件标准流程',
        description: '商事仲裁案件完整处理流程',
        case_type: 'arbitration',
        is_system_preset: 1,
        nodes_definition: [
          { id: 'consultation', name: '仲裁咨询评估', description: '评估仲裁可行性和策略', days_from_start: -7, is_hard_deadline: false, default_reminder_days: 2, order: 1 },
          { id: 'arbitration_application', name: '提交仲裁申请', description: '向仲裁委员会提交申请', days_from_start: 0, is_hard_deadline: false, default_reminder_days: 1, order: 2 },
          { id: 'acceptance_notice', name: '仲裁委 5 日内立案', description: '发出《仲裁通知》', days_from_start: 5, is_hard_deadline: true, default_reminder_days: 1, order: 3 },
          { id: 'respondent_answer', name: '被申请人答辩期', description: '收到通知后 15 日提交答辩书', days_from_start: 20, is_hard_deadline: true, default_reminder_days: 3, order: 4 },
          { id: 'arbitrator_challenge', name: '仲裁员回避申请期', description: '组成仲裁庭通知后 3-5 日内', days_from_start: 25, is_hard_deadline: true, default_reminder_days: 1, order: 5 },
          { id: 'evidence_deadline', name: '举证期限', description: '仲裁庭确定期限（常见 15-30 日）', days_from_start: 50, is_hard_deadline: true, default_reminder_days: 5, order: 6 },
          { id: 'first_hearing', name: '首次开庭', description: '组成仲裁庭后 45-60 日内', days_from_start: 80, is_hard_deadline: false, default_reminder_days: 3, order: 7 },
          { id: 'arbitration_award', name: '裁决作出', description: '6 个月内作出（可延长）', days_from_start: 180, is_hard_deadline: false, default_reminder_days: 7, order: 8 },
          { id: 'challenge_deadline', name: '撤裁申请期限', description: '收到裁决 6 个月内', days_from_start: 360, is_hard_deadline: true, default_reminder_days: 15, order: 9 },
          { id: 'enforcement_application', name: '申请执行期限', description: '裁决生效后 2 年内', days_from_start: 910, is_hard_deadline: true, default_reminder_days: 30, order: 10 }
        ]
      },
      {
        id: 'tpl_administrative',
        name: '行政争议处理流程',
        description: '行政复议和行政诉讼标准流程',
        case_type: 'administrative',
        is_system_preset: 1,
        nodes_definition: [
          { id: 'admin_act_review', name: '行政行为分析', description: '分析具体行政行为合法性', days_from_start: -3, is_hard_deadline: false, default_reminder_days: 1, order: 1 },
          { id: 'reconsideration_application', name: '行政复议申请', description: '知道具体行政行为 60 日内', days_from_start: 0, is_hard_deadline: true, default_reminder_days: 7, order: 2 },
          { id: 'reconsideration_acceptance', name: '复议机关受理', description: '5 日内出受理通知', days_from_start: 5, is_hard_deadline: true, default_reminder_days: 1, order: 3 },
          { id: 'reconsideration_decision', name: '复议决定', description: '2 个月内（可延长 30 日）', days_from_start: 60, is_hard_deadline: true, default_reminder_days: 7, order: 4 },
          { id: 'lawsuit_filing', name: '行政诉讼起诉', description: '对行政行为不服 6 个月内', days_from_start: 180, is_hard_deadline: true, default_reminder_days: 15, order: 5 },
          { id: 'court_acceptance', name: '法院立案决定', description: '受理后 7 日内决定立案', days_from_start: 187, is_hard_deadline: true, default_reminder_days: 2, order: 6 },
          { id: 'defendant_answer', name: '被告答辩期', description: '被告 15 日答辩期', days_from_start: 202, is_hard_deadline: true, default_reminder_days: 3, order: 7 },
          { id: 'evidence_exchange', name: '证据交换与质证', description: '证据交换程序', days_from_start: 220, is_hard_deadline: false, default_reminder_days: 2, order: 8 },
          { id: 'trial_period', name: '审理期限', description: '6 个月内结案，简单案件 3 个月', days_from_start: 360, is_hard_deadline: true, default_reminder_days: 15, order: 9 },
          { id: 'judgment_delivery', name: '判决送达', description: '一审判决书送达', days_from_start: 365, is_hard_deadline: false, default_reminder_days: 1, order: 10 },
          { id: 'appeal_deadline', name: '上诉期限', description: '判决送达后 15 日内', days_from_start: 380, is_hard_deadline: true, default_reminder_days: 5, order: 11 },
          { id: 'second_trial', name: '二审期限', description: '3 个月内', days_from_start: 470, is_hard_deadline: true, default_reminder_days: 10, order: 12 }
        ]
      },
      {
        id: 'tpl_labor_dispute',
        name: '劳动争议处理流程',
        description: '劳动仲裁和劳动诉讼标准流程',
        case_type: 'labor_dispute',
        is_system_preset: 1,
        nodes_definition: [
          { id: 'labor_consultation', name: '劳动关系咨询', description: '分析劳动争议性质和证据', days_from_start: -7, is_hard_deadline: false, default_reminder_days: 2, order: 1 },
          { id: 'statute_check', name: '仲裁时效核查', description: '确认知晓侵权 1 年内', days_from_start: -1, is_hard_deadline: true, default_reminder_days: 7, order: 2 },
          { id: 'arbitration_application', name: '劳动仲裁申请', description: '向劳动仲裁委申请', days_from_start: 0, is_hard_deadline: false, default_reminder_days: 1, order: 3 },
          { id: 'arbitration_acceptance', name: '仲裁受理通知', description: '仲裁委受理并通知', days_from_start: 5, is_hard_deadline: false, default_reminder_days: 1, order: 4 },
          { id: 'arbitration_hearing', name: '仲裁开庭', description: '受理通知书送达后 10 日', days_from_start: 15, is_hard_deadline: false, default_reminder_days: 2, order: 5 },
          { id: 'arbitration_award', name: '仲裁裁决', description: '45 日内作出裁决', days_from_start: 45, is_hard_deadline: true, default_reminder_days: 5, order: 6 },
          { id: 'lawsuit_deadline', name: '起诉期限', description: '裁决送达后 15 日起诉（部分终局）', days_from_start: 60, is_hard_deadline: true, default_reminder_days: 5, order: 7 },
          { id: 'court_trial', name: '法院审理', description: '劳动争议诉讼审理', days_from_start: 120, is_hard_deadline: false, default_reminder_days: 3, order: 8 },
          { id: 'judgment_delivery', name: '判决送达', description: '法院判决书送达', days_from_start: 180, is_hard_deadline: false, default_reminder_days: 1, order: 9 },
          { id: 'enforcement_application', name: '申请执行', description: '生效后 2 年内申请执行', days_from_start: 910, is_hard_deadline: true, default_reminder_days: 30, order: 10 }
        ]
      },
      {
        id: 'tpl_enforcement',
        name: '强制执行程序流程',
        description: '民事、仲裁裁决等强制执行标准流程',
        case_type: 'enforcement',
        is_system_preset: 1,
        nodes_definition: [
          { id: 'enforcement_application', name: '申请强制执行', description: '生效法律文书 2 年内申请', days_from_start: 0, is_hard_deadline: true, default_reminder_days: 30, order: 1 },
          { id: 'acceptance_decision', name: '立案受理决定', description: '15 日内决定是否受理', days_from_start: 15, is_hard_deadline: true, default_reminder_days: 3, order: 2 },
          { id: 'debtor_notice', name: '债务履行通知', description: '通知被执行人 15 日履行', days_from_start: 30, is_hard_deadline: false, default_reminder_days: 2, order: 3 },
          { id: 'property_report', name: '财产报告期限', description: '被执行人 15 日内报告财产', days_from_start: 45, is_hard_deadline: true, default_reminder_days: 3, order: 4 },
          { id: 'property_preservation', name: '财产保全/查封', description: '采取保全措施', days_from_start: 50, is_hard_deadline: false, default_reminder_days: 1, order: 5 },
          { id: 'preservation_renewal', name: '保全续保/续封', description: '30 日内续保或续封', days_from_start: 80, is_hard_deadline: true, default_reminder_days: 5, order: 6 },
          { id: 'auction_notice', name: '拍卖公告期', description: '至少 15 日公告期', days_from_start: 100, is_hard_deadline: true, default_reminder_days: 3, order: 7 },
          { id: 'distribution_plan', name: '分配方案公示', description: '15 日公示期', days_from_start: 130, is_hard_deadline: true, default_reminder_days: 3, order: 8 },
          { id: 'case_closure', name: '执行结案/终结', description: '裁定送达并告知申诉期限', days_from_start: 180, is_hard_deadline: false, default_reminder_days: 3, order: 9 }
        ]
      },
      {
        id: 'tpl_family_law',
        name: '婚姻家事案件流程',
        description: '离婚、继承等家事案件标准流程',
        case_type: 'family_law',
        is_system_preset: 1,
        nodes_definition: [
          { id: 'family_consultation', name: '家事法律咨询', description: '婚姻家事法律关系梳理', days_from_start: -7, is_hard_deadline: false, default_reminder_days: 2, order: 1 },
          { id: 'divorce_cooling', name: '离婚冷静期', description: '协议离婚 30 日冷静期', days_from_start: 0, is_hard_deadline: true, default_reminder_days: 5, order: 2 },
          { id: 'divorce_certificate', name: '离婚证申领期', description: '冷静期后 30 日内领证', days_from_start: 60, is_hard_deadline: true, default_reminder_days: 7, order: 3 },
          { id: 'litigation_filing', name: '诉讼离婚立案', description: '协议不成转诉讼程序', days_from_start: 65, is_hard_deadline: false, default_reminder_days: 3, order: 4 },
          { id: 'family_investigation', name: '家事调查', description: '法院安排家事调查', days_from_start: 90, is_hard_deadline: false, default_reminder_days: 3, order: 5 },
          { id: 'mediation_process', name: '调解程序', description: '家事调解员调解', days_from_start: 120, is_hard_deadline: false, default_reminder_days: 2, order: 6 },
          { id: 'property_evaluation', name: '共有财产评估', description: '委托评估共同财产', days_from_start: 150, is_hard_deadline: false, default_reminder_days: 5, order: 7 },
          { id: 'court_hearing', name: '法庭审理', description: '家事案件开庭审理', days_from_start: 180, is_hard_deadline: true, default_reminder_days: 3, order: 8 },
          { id: 'judgment_delivery', name: '判决书送达', description: '离婚判决书送达', days_from_start: 210, is_hard_deadline: false, default_reminder_days: 1, order: 9 },
          { id: 'property_execution', name: '财产分割执行', description: '财产分割方案执行', days_from_start: 240, is_hard_deadline: false, default_reminder_days: 7, order: 10 }
        ]
      }
    ];
  }

  // 执行 SQL 查询 (返回多行)
  all(sql, params = []) {
    try {
      return this.db.prepare(sql).all(...params);
    } catch (error) {
      logger.error('SQL 查询错误:', error);
      throw error;
    }
  }

  // 执行 SQL 查询 (返回单行)
  get(sql, params = []) {
    try {
      return this.db.prepare(sql).get(...params);
    } catch (error) {
      logger.error('SQL 查询错误:', error);
      throw error;
    }
  }

  // 执行 SQL 语句 (插入、更新、删除)
  run(sql, params = []) {
    try {
      return this.db.prepare(sql).run(...params);
    } catch (error) {
      logger.error('SQL 执行错误:', error);
      throw error;
    }
  }

  // 开始事务
  beginTransaction() {
    this.db.exec('BEGIN TRANSACTION');
  }

  // 提交事务
  commit() {
    this.db.exec('COMMIT');
  }

  // 回滚事务
  rollback() {
    this.db.exec('ROLLBACK');
  }

  // 关闭数据库连接
  close() {
    if (this.db) {
      this.db.close();
      logger.dbDebug('数据库连接已关闭');
    }
  }

  // 获取数据库路径
  getDatabasePath() {
    return this.dbPath;
  }

  // 备份数据库
  async backup(backupPath) {
    const fs = require('fs');
    return new Promise((resolve, reject) => {
      const readStream = fs.createReadStream(this.dbPath);
      const writeStream = fs.createWriteStream(backupPath);

      readStream.pipe(writeStream);

      writeStream.on('close', () => {
        logger.info('数据库备份完成:', backupPath);
        resolve(backupPath);
      });

      writeStream.on('error', (err) => {
        logger.error('数据库备份失败:', err);
        reject(err);
      });
    });
  }
}

module.exports = new DatabaseService();
