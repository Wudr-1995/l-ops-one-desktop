// YAML 模板配置相关 IPC 处理
let logger = null;

module.exports = {
  setLogger(log) {
    logger = log;
  },

  registerHandlers(ipcMain) {
    ipcMain.handle('load-yaml-templates', async () => {
      try {
        const TemplateConfigService = require('../services/templateConfigService');
        const config = TemplateConfigService.loadTemplatesFromYAML();
        return { success: true, data: config };
      } catch (error) {
        logger.error('加载 YAML 模板失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('export-templates-yaml', async (event, templates, outputPath, metadata) => {
      try {
        const TemplateConfigService = require('../services/templateConfigService');
        TemplateConfigService.exportTemplatesToYAML(templates, outputPath, metadata);
        return { success: true, path: outputPath };
      } catch (error) {
        logger.error('导出 YAML 模板失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('import-yaml-templates', async (event, filePath) => {
      try {
        const TemplateConfigService = require('../services/templateConfigService');
        const config = TemplateConfigService.loadTemplatesFromYAML(filePath);
        const templates = TemplateConfigService.convertToDbFormat(config);
        return { success: true, data: { config, templates } };
      } catch (error) {
        logger.error('导入 YAML 模板失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('get-template-file-info', async () => {
      try {
        const TemplateConfigService = require('../services/templateConfigService');
        const info = TemplateConfigService.getTemplateFileInfo();
        return { success: true, data: info };
      } catch (error) {
        logger.error('获取模板文件信息失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('backup-template-config', async (event, backupDir) => {
      try {
        const TemplateConfigService = require('../services/templateConfigService');
        const backupPath = TemplateConfigService.backupCurrentConfig(backupDir);
        return { success: true, path: backupPath };
      } catch (error) {
        logger.error('备份模板配置失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('open-template-editor', async () => {
      try {
        const TemplateConfigService = require('../services/templateConfigService');
        const templatePath = TemplateConfigService.templateFilePath;
        const { shell } = require('electron');
        await shell.openPath(templatePath);
        return { success: true, path: templatePath };
      } catch (error) {
        logger.error('打开模板编辑器失败:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('reload-templates-from-yaml', async () => {
      try {
        const DatabaseService = require('../database/database');
        await DatabaseService.insertDefaultData();
        return { success: true };
      } catch (error) {
        logger.error('重新加载模板失败:', error);
        return { success: false, error: error.message };
      }
    });
  }
};
