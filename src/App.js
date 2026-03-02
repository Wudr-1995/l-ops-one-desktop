import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import './App.css';

// 导入组件
import CaseList from './components/CaseList';
import CaseDetail from './components/CaseDetail';
import CaseCreate from './components/CaseCreate';
import MultiTimelineDashboard from './components/MultiTimelineDashboard';
import CalendarView from './components/CalendarView';
import FullscreenTimelineEditor from './components/FullscreenTimelineEditor';
import CaseTimelineEditor from './components/CaseTimelineEditor';
import FloatingNavigation from './components/FloatingNavigation';
import LoadingScreen from './components/LoadingScreen';

function App() {
  const [isDbInitialized, setIsDbInitialized] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    try {
      // 检查是否在Electron环境中
      if (window.electronAPI) {
        // 初始化数据库
        const result = await window.electronAPI.dbInit();
        if (result.success) {
          setIsDbInitialized(true);
        } else {
          throw new Error(result.error || '数据库初始化失败');
        }
      } else {
        // Web环境，可能需要不同的初始化逻辑
        console.warn('非Electron环境，使用Web模式');
        setIsDbInitialized(true);
      }
    } catch (err) {
      console.error('应用初始化失败:', err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return <LoadingScreen message="正在初始化应用..." />;
  }

  if (error) {
    return (
      <div className="error-container">
        <div className="error-content">
          <h2>应用启动失败</h2>
          <p>{error}</p>
          <button onClick={() => window.location.reload()}>重新启动</button>
        </div>
      </div>
    );
  }

  if (!isDbInitialized) {
    return (
      <div className="error-container">
        <div className="error-content">
          <h2>数据库未初始化</h2>
          <p>请检查应用权限设置</p>
          <button onClick={initializeApp}>重试</button>
        </div>
      </div>
    );
  }

  return (
    <div className="App">
      <Router>
        <FloatingNavigation />
        <div className="app-content">
          <Routes>
            <Route path="/" element={<MultiTimelineDashboard />} />
            <Route path="/calendar" element={<CalendarView />} />
            <Route path="/cases" element={<CaseList />} />
            <Route path="/cases/:id" element={<CaseDetail />} />
            <Route path="/cases/create" element={<CaseCreate />} />
            <Route path="/timeline/:caseId" element={<CaseTimelineEditor />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </Router>
    </div>
  );
}

export default App;