// IPC Handlers 统一导出
module.exports = {
  dialog: require('./dialog-handlers'),
  database: require('./database-handlers'),
  file: require('./file-handlers'),
  template: require('./template-handlers'),
  caseYaml: require('./case-yaml-handlers')
};
