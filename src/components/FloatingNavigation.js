import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import './FloatingNavigation.css';

const FloatingNavigation = () => {
  const location = useLocation();
  const [isHidden, setIsHidden] = useState(true); // 初始状态为隐藏
  const [isVisible, setIsVisible] = useState(true);

  const navItems = [
    {
      path: '/',
      icon: '📊',
      label: '时间轴仪表板',
      shortLabel: '仪表板'
    },
    {
      path: '/calendar',
      icon: '📅',
      label: '日历视图',
      shortLabel: '日历'
    },
    {
      path: '/cases',
      icon: '📁',
      label: '案件管理',
      shortLabel: '案件'
    },
    {
      path: '/cases/create',
      icon: '➕',
      label: '新建案件',
      shortLabel: '新建'
    }
  ];

  const isActive = (path) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  // 检测鼠标位置来控制导航栏显示/隐藏
  useEffect(() => {
    const handleMouseMove = (e) => {
      const windowHeight = window.innerHeight;
      const triggerZone = windowHeight - 120; // 底部120像素为触发区域
      
      // 如果鼠标在底部触发区域，显示导航栏
      if (e.clientY > triggerZone) {
        setIsHidden(false);
      } else if (e.clientY < triggerZone - 50) {
        // 如果鼠标远离底部区域，隐藏导航栏
        setIsHidden(true);
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    return () => document.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // 键盘快捷键支持
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ctrl/Cmd + Shift + N 切换导航显示
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'N') {
        e.preventDefault();
        setIsVisible(!isVisible);
      }
      
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVisible]);


  if (!isVisible) {
    return null;
  }

  return (
    <div 
      className={`floating-navigation bottom-horizontal ${isHidden ? 'hidden' : 'visible'}`}
    >
      <div className="nav-brand">
        <div className="brand-icon">⚖️</div>
        <span className="brand-text">l-ops One</span>
      </div>

      <nav className="nav-items">
        {navItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`nav-item ${isActive(item.path) ? 'active' : ''}`}
            title={item.label}
            onClick={() => {}}
          >
            <span className="nav-item-icon">{item.icon}</span>
            <span className="nav-item-label">{item.shortLabel}</span>
            {isActive(item.path) && <div className="nav-item-indicator" />}
          </Link>
        ))}
      </nav>
    </div>
  );
};

export default FloatingNavigation;