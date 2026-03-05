// Mock Electron module for Jest
module.exports = {
  app: {
    getPath: jest.fn().mockReturnValue('/mock/user/data'),
    getVersion: jest.fn().mockReturnValue('1.0.0')
  },
  ipcMain: {
    handle: jest.fn()
  },
  dialog: {
    showMessageBox: jest.fn(),
    showSaveDialog: jest.fn(),
    showOpenDialog: jest.fn()
  },
  BrowserWindow: jest.fn(),
  Menu: {
    buildFromTemplate: jest.fn(),
    setApplicationMenu: jest.fn()
  },
  shell: {
    openExternal: jest.fn(),
    openPath: jest.fn()
  }
};
