import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import './Layout.css';

const Layout = ({ children }) => {
  const location = useLocation();
  const [platformClass, setPlatformClass] = useState('');

  useEffect(() => {
    // 检测平台并设置相应的CSS类
    if (window.platform) {
      if (window.platform.isMac) {
        setPlatformClass('platform-mac');
      } else if (window.platform.isWindows) {
        setPlatformClass('platform-windows');
      } else if (window.platform.isLinux) {
        setPlatformClass('platform-linux');
      }
    }

    // 监听菜单事件
    if (window.electronAPI) {
      const handleMenuNewCase = () => {
        // 导航到创建案件页面
        window.location.hash = '#/cases/create';
      };

      const handleMenuImportData = async (event, filePath) => {
        try {
          const result = await window.electronAPI.readFile(filePath);
          if (result.success) {
            console.log('导入数据:', result.data);
            // 处理导入的数据
          }
        } catch (error) {
          console.error('导入数据失败:', error);
        }
      };

      const handleMenuExportData = async (event, filePath) => {
        try {
          // 获取所有数据
          const casesResult = await window.electronAPI.dbQuery('SELECT * FROM cases');
          const nodesResult = await window.electronAPI.dbQuery('SELECT * FROM timeline_nodes');
          
          const exportData = {
            cases: casesResult.data || [],
            nodes: nodesResult.data || [],
            exported_at: new Date().toISOString()
          };

          const result = await window.electronAPI.writeFile(filePath, JSON.stringify(exportData, null, 2));
          if (result.success) {
            console.log('数据导出成功');
          }
        } catch (error) {
          console.error('导出数据失败:', error);
        }
      };

      window.electronAPI.onMenuNewCase(handleMenuNewCase);
      window.electronAPI.onMenuImportData(handleMenuImportData);
      window.electronAPI.onMenuExportData(handleMenuExportData);

      // 清理事件监听器
      return () => {
        window.electronAPI.removeAllListeners('menu-new-case');
        window.electronAPI.removeAllListeners('menu-import-data');
        window.electronAPI.removeAllListeners('menu-export-data');
      };
    }
  }, []);

  const getPageTitle = () => {
    switch (location.pathname) {
      case '/cases':
        return '案件管理';
      case '/cases/create':
        return '新建案件';
      default:
        if (location.pathname.startsWith('/cases/')) {
          return '案件详情';
        }
        return '律运 One';
    }
  };

  const isActive = (path) => {
    if (path === '/cases') {
      return location.pathname === '/cases' || location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  return (
    <div className={`layout ${platformClass}`}>
      <div className="sidebar">
        <div className="sidebar-header">
          <h1 className="sidebar-title">律运 One</h1>
          <p className="sidebar-subtitle">法律案件管理</p>
        </div>
        
        <nav className="sidebar-nav">
          <Link 
            to="/cases" 
            className={`nav-item ${isActive('/cases') ? 'active' : ''}`}
          >
            <span className="nav-icon">📁</span>
            <span>案件管理</span>
          </Link>
          
          <Link 
            to="/cases/create" 
            className={`nav-item ${isActive('/cases/create') ? 'active' : ''}`}
          >
            <span className="nav-icon">➕</span>
            <span>新建案件</span>
          </Link>
          
          <div className="nav-divider"></div>
          
          <div className="nav-item" onClick={() => window.electronAPI?.showMessageBox({
            type: 'info',
            title: '关于律运 One',
            message: '专业的法律案件管理应用',
            buttons: ['确定']
          })}>
            <span className="nav-icon">ℹ️</span>
            <span>关于</span>
          </div>
        </nav>
      </div>
      
      <div className="main-content">
        <div className="content-header">
          <h2 className="page-title">{getPageTitle()}</h2>
          <div className="header-actions">
            {location.pathname === '/cases' && (
              <Link to="/cases/create" className="btn btn-primary">
                <span>➕</span>
                新建案件
              </Link>
            )}
          </div>
        </div>
        
        <div className="content-body scrollable">
          {children}
        </div>
      </div>
    </div>
  );
};

export default Layout;