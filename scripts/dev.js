const { spawn } = require('child_process');
const waitOn = require('wait-on');

// 启动React开发服务器
console.log('启动React开发服务器...');
const reactProcess = spawn('npm', ['run', 'start-react'], {
  stdio: 'inherit',
  shell: process.platform === 'win32'
});

// 等待React服务器启动后启动Electron
waitOn({
  resources: ['http://localhost:3000'],
  delay: 1000,
  timeout: 30000
}).then(() => {
  console.log('React服务器已启动，正在启动Electron...');
  
  const electronProcess = spawn('electron', ['.'], {
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });

  electronProcess.on('close', () => {
    console.log('Electron进程已关闭');
    reactProcess.kill();
    process.exit();
  });
}).catch(err => {
  console.error('启动失败:', err);
  reactProcess.kill();
  process.exit(1);
});