import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CaseService from '../services/caseService';
import TimelineService from '../services/timelineService';
import DashboardService from '../services/dashboardService';
import LoadingScreen from './LoadingScreen';
import EventCard from './EventCard';
import './MultiTimelineDashboard.css';

const MultiTimelineDashboard = () => {
  const navigate = useNavigate();
  const [pendingEvents, setPendingEvents] = useState([]);
  const [dashboardStats, setDashboardStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('all'); // 'all', 'overdue', 'urgent', 'upcoming'
  const [isSettingsBarHidden, setIsSettingsBarHidden] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  // 检测鼠标位置来控制顶部设置栏显示/隐藏
  useEffect(() => {
    const handleMouseMove = (e) => {
      const triggerZone = 100; // 顶部100像素为触发区域
      
      // 如果鼠标在顶部触发区域，显示设置栏
      if (e.clientY < triggerZone) {
        setIsSettingsBarHidden(false);
      } else if (e.clientY > triggerZone + 50) {
        // 如果鼠标离开顶部区域50像素以上，隐藏设置栏
        setIsSettingsBarHidden(true);
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    return () => document.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      
      // 并行加载临期事件和统计数据
      const [eventsData, statsData] = await Promise.all([
        DashboardService.getPendingEvents(),
        DashboardService.getDashboardStats()
      ]);
      
      setPendingEvents(eventsData);
      setDashboardStats(statsData);
      setError(null);
    } catch (err) {
      console.error('加载仪表板数据失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 根据视图模式过滤事件
  const filteredEvents = useMemo(() => {
    switch (viewMode) {
      case 'overdue':
        return pendingEvents.filter(event => event.urgency === 'overdue');
      case 'urgent':
        return pendingEvents.filter(event => event.urgency === 'urgent');
      case 'warning':
        return pendingEvents.filter(event => event.urgency === 'warning');
      case 'upcoming':
        return pendingEvents.filter(event => event.urgency === 'normal');
      default:
        return pendingEvents;
    }
  }, [pendingEvents, viewMode]);

  const handleEventClick = (event) => {
    navigate(`/timeline/${event.case_id}?focusEvent=${event.id}`);
  };

  if (loading) {
    return <LoadingScreen message="加载时间轴仪表板..." />;
  }

  if (error) {
    return (
      <div className="dashboard-error">
        <div className="error-content">
          <h3>加载失败</h3>
          <p>{error}</p>
          <button onClick={loadDashboardData} className="btn btn-primary">
            重试
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="multi-timeline-dashboard">
      {/* 顶部设置栏 */}
      <div className={`dashboard-settings-bar ${isSettingsBarHidden ? 'hidden' : 'visible'}`}>
        <div className="settings-left">
          <div className="dashboard-title">
            <span className="title-icon">📋</span>
            <span className="title-text">临期事件看板</span>
          </div>
        </div>
        
        <div className="settings-center">
          <div className="quick-stats">
            <div className="stat-item">
              <span className="stat-number">{dashboardStats.total || 0}</span>
              <span className="stat-label">待办事件</span>
            </div>
            <div className="stat-item warning">
              <span className="stat-number">{dashboardStats.urgent || 0}</span>
              <span className="stat-label">紧急事件</span>
            </div>
            <div className="stat-item danger">
              <span className="stat-number">{dashboardStats.overdue || 0}</span>
              <span className="stat-label">逾期事件</span>
            </div>
          </div>
        </div>
        
        <div className="settings-right">
          <div className="view-mode-control">
            <label>筛选:</label>
            <select 
              value={viewMode} 
              onChange={(e) => setViewMode(e.target.value)}
              className="view-select"
            >
              <option value="all">全部事件</option>
              <option value="overdue">逾期事件</option>
              <option value="urgent">紧急事件</option>
              <option value="warning">即将到期</option>
              <option value="upcoming">正常事件</option>
            </select>
          </div>
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="dashboard-empty">
          <div className="empty-content">
            <div className="empty-icon">📋</div>
            <h3>暂无临期事件</h3>
            <p>没有找到符合筛选条件的临期事件，您可以创建新案件或查看其他筛选条件</p>
            <Link to="/cases/create" className="btn btn-primary">
              创建新案件
            </Link>
          </div>
        </div>
      ) : (
        <div className="events-container">
          {filteredEvents.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              onClick={handleEventClick}
            />
          ))}
        </div>
      )}
    </div>
  );
};


export default MultiTimelineDashboard;