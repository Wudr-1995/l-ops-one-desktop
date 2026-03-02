// 案件 YAML 同步相关 IPC 处理
let logger = null;
let DatabaseService = null;

module.exports = {
  setLogger(log) {
    logger = log;
  },

  setDatabaseService(db) {
    DatabaseService = db;
  },

  registerHandlers(ipcMain) {
    // 单个案件 YAML 操作
    ipcMain.handle('export-case-yaml', async (event, caseId, outputPath) => {
      try {
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const yamlPath = await CaseTimelineYamlService.exportCaseToYamlFile(caseId, outputPath);
        return { success: true, path: yamlPath };
      } catch (error) {
        logger.error('导出案件 YAML 失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('import-case-yaml', async (event, yamlFilePath, overwriteExisting) => {
      try {
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const caseId = await CaseTimelineYamlService.importCaseFromYamlFile(yamlFilePath, overwriteExisting);
        return { success: true, caseId };
      } catch (error) {
        logger.error('导入案件 YAML 失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('sync-case-to-yaml', async (event, caseId) => {
      try {
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const success = await CaseTimelineYamlService.syncDatabaseToYaml(caseId);
        return { success };
      } catch (error) {
        logger.error('同步案件到 YAML 失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('sync-yaml-to-case', async (event, caseId) => {
      try {
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const success = await CaseTimelineYamlService.syncYamlToDatabase(caseId);
        return { success };
      } catch (error) {
        logger.error('同步 YAML 到案件失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('case-yaml-exists', async (event, caseId) => {
      try {
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const exists = CaseTimelineYamlService.caseYamlExists(caseId);
        return { success: true, exists };
      } catch (error) {
        logger.error('检查案件 YAML 文件失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('delete-case-yaml', async (event, caseId) => {
      try {
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const deleted = CaseTimelineYamlService.deleteCaseYaml(caseId);
        return { success: deleted };
      } catch (error) {
        logger.error('删除案件 YAML 文件失败:', error);
        return { success: false, error: error.message };
      }
    });

    // 获取所有案件 YAML
    ipcMain.handle('get-all-case-yamls', async () => {
      try {
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const caseIds = CaseTimelineYamlService.getAllCaseYamlFiles();
        return { success: true, data: caseIds };
      } catch (error) {
        logger.error('获取案件 YAML 文件列表失败:', error);
        return { success: false, error: error.message };
      }
    });

    // 批量导出导入
    ipcMain.handle('export-cases-batch', async (event, caseIds, outputPath) => {
      try {
        logger.info(`批量导出 ${caseIds.length} 个案件到：${outputPath}`);
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const result = await CaseTimelineYamlService.exportMultipleCasesToYaml(caseIds, outputPath);
        logger.info('批量导出成功:', result);
        return { success: true, data: result };
      } catch (error) {
        logger.error('批量导出案件失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('export-all-cases', async (event, outputPath) => {
      try {
        logger.info(`导出全部案件到：${outputPath}`);
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const result = await CaseTimelineYamlService.exportAllCasesToYaml(outputPath);
        logger.info('导出全部案件成功:', result);
        return { success: true, data: result };
      } catch (error) {
        logger.error('导出全部案件失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('precheck-yaml-conflicts', async (event, yamlFilePath) => {
      try {
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const result = await CaseTimelineYamlService.preCheckYamlConflicts(yamlFilePath);
        return { success: true, data: result };
      } catch (error) {
        logger.error('预检查 YAML 冲突失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('import-cases-batch', async (event, yamlFilePath, overwriteExisting = false) => {
      try {
        logger.info(`批量导入案件从：${yamlFilePath}, 覆盖现有：${overwriteExisting}`);
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const result = await CaseTimelineYamlService.importMultipleCasesFromYaml(yamlFilePath, overwriteExisting);
        logger.info('批量导入完成:', result);
        return { success: true, data: result };
      } catch (error) {
        logger.error('批量导入案件失败:', error);
        return { success: false, error: error.message };
      }
    });

    // 彻底删除所有案件数据
    ipcMain.handle('delete-all-cases', async (event) => {
      try {
        logger.info('开始彻底删除所有案件数据...');

        // 删除所有时间轴节点
        const deletedNodes = DatabaseService.run('DELETE FROM timeline_nodes');
        logger.info(`删除了 ${deletedNodes.changes} 个时间轴节点`);

        // 删除所有案件
        const deletedCases = DatabaseService.run('DELETE FROM cases');
        logger.info(`删除了 ${deletedCases.changes} 个案件记录`);

        // 清理所有 YAML 文件
        const CaseTimelineYamlService = require('../services/caseTimelineYamlService');
        const yamlCaseIds = CaseTimelineYamlService.getAllCaseYamlFiles();
        let deletedYamlCount = 0;
        yamlCaseIds.forEach(caseId => {
          try {
            CaseTimelineYamlService.deleteCaseYaml(caseId);
            deletedYamlCount++;
          } catch (error) {
            logger.warn(`删除 YAML 文件失败 ${caseId}:`, error);
          }
        });
        logger.info(`删除了 ${deletedYamlCount} 个 YAML 文件`);

        return {
          success: true,
          data: {
            deletedCases: deletedCases.changes,
            deletedNodes: deletedNodes.changes,
            deletedYamlFiles: deletedYamlCount
          }
        };
      } catch (error) {
        logger.error('彻底删除所有案件失败:', error);
        return { success: false, error: error.message };
      }
    });
  }
};
