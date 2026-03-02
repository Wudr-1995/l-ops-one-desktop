import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import CaseService from '../services/caseService';
import TimelineService from '../services/timelineService';
import LoadingScreen from './LoadingScreen';
import './CalendarView.css';

const CalendarView = () => {
  const navigate = useNavigate();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [viewMode, setViewMode] = useState('month'); // month, week

  useEffect(() => {
    loadCalendarEvents();
  }, [currentDate, viewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadCalendarEvents = async () => {
    try {
      setLoading(true);
      
      // 计算日期范围
      const { startDate, endDate } = getDateRange();
      
      // 获取所有活跃案件
      const cases = await CaseService.getCases({ status: 'active' });
      
      // 获取所有时间节点
      const allEvents = [];
      for (const caseItem of cases) {
        try {
          const nodes = await TimelineService.getTimelineNodes(caseItem.id);
          
          // 过滤在当前视图范围内的节点
          const filteredNodes = nodes.filter(node => {
            const nodeDate = new Date(node.due_date);
            return nodeDate >= startDate && nodeDate <= endDate;
          });
          
          // 转换为日历事件格式
          filteredNodes.forEach(node => {
            allEvents.push({
              id: node.id,
              caseId: caseItem.id,
              caseName: caseItem.case_name,
              caseType: caseItem.case_type,
              title: node.name,
              description: node.description,
              date: new Date(node.due_date),
              status: node.status,
              isHardDeadline: node.is_hard_deadline,
              type: 'timeline_node'
            });
          });
        } catch (nodeError) {
          console.warn(`加载案件 ${caseItem.id} 的节点失败:`, nodeError);
        }
      }
      
      setEvents(allEvents);
      setError(null);
    } catch (err) {
      console.error('加载日历事件失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getDateRange = () => {
    const start = new Date(currentDate);
    const end = new Date(currentDate);
    
    if (viewMode === 'month') {
      // 月视图：当前月的第一天到最后一天，扩展到包含完整周
      start.setDate(1);
      start.setDate(start.getDate() - start.getDay()); // 回到周日
      
      end.setMonth(end.getMonth() + 1);
      end.setDate(0);
      end.setDate(end.getDate() + (6 - end.getDay())); // 到下周六
    } else {
      // 周视图：当前周的周日到周六
      start.setDate(start.getDate() - start.getDay());
      end.setDate(start.getDate() + 6);
    }
    
    return { startDate: start, endDate: end };
  };

  // 生成日历网格
  const calendarDays = useMemo(() => {
    const { startDate, endDate } = getDateRange();
    const days = [];
    const currentDay = new Date(startDate);
    
    while (currentDay <= endDate) {
      const dayEvents = events.filter(event => 
        event.date.toDateString() === currentDay.toDateString()
      );
      
      days.push({
        date: new Date(currentDay),
        events: dayEvents,
        isCurrentMonth: currentDay.getMonth() === currentDate.getMonth(),
        isToday: currentDay.toDateString() === new Date().toDateString()
      });
      
      currentDay.setDate(currentDay.getDate() + 1);
    }
    
    return days;
  }, [events, currentDate, viewMode]);

  const navigateDate = (direction) => {
    const newDate = new Date(currentDate);
    if (viewMode === 'month') {
      newDate.setMonth(newDate.getMonth() + direction);
    } else {
      newDate.setDate(newDate.getDate() + (direction * 7));
    }
    setCurrentDate(newDate);
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  const getEventColor = (event) => {
    if (event.status === 'completed') {
      return '#27ae60';
    } else if (event.date < new Date()) {
      return '#e74c3c';
    } else if (event.isHardDeadline) {
      return '#f39c12';
    } else {
      return '#3498db';
    }
  };

  const getCaseTypeText = (caseType) => {
    switch (caseType) {
      case 'civil_first_instance':
        return '民事一审';
      case 'criminal_defense':
        return '刑事辩护';
      case 'administrative':
        return '行政诉讼';
      case 'arbitration':
        return '仲裁案件';
      case 'consultation':
        return '法律咨询';
      default:
        return caseType || '未知类型';
    }
  };

  const formatMonthYear = (date) => {
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long'
    });
  };

  const formatWeekRange = (date) => {
    const start = new Date(date);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    
    return `${start.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })} - ${end.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })}`;
  };

  if (loading) {
    return <LoadingScreen message="加载日历视图..." />;
  }

  if (error) {
    return (
      <div className="calendar-error">
        <div className="error-content">
          <h3>加载失败</h3>
          <p>{error}</p>
          <button onClick={loadCalendarEvents} className="btn btn-primary">
            重试
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="calendar-view">
      <div className="calendar-header">
        <div className="calendar-nav">
          <button 
            className="nav-btn"
            onClick={() => navigateDate(-1)}
          >
            ←
          </button>
          
          <div className="current-period">
            <h2>
              {viewMode === 'month' ? formatMonthYear(currentDate) : formatWeekRange(currentDate)}
            </h2>
          </div>
          
          <button 
            className="nav-btn"
            onClick={() => navigateDate(1)}
          >
            →
          </button>
        </div>
        
        <div className="calendar-controls">
          <button 
            className="btn btn-outline btn-small"
            onClick={goToToday}
          >
            今天
          </button>
          
          <div className="view-mode-toggle">
            <button 
              className={`toggle-btn ${viewMode === 'month' ? 'active' : ''}`}
              onClick={() => setViewMode('month')}
            >
              月
            </button>
            <button 
              className={`toggle-btn ${viewMode === 'week' ? 'active' : ''}`}
              onClick={() => setViewMode('week')}
            >
              周
            </button>
          </div>
        </div>
      </div>

      <div className={`calendar-grid ${viewMode}`}>
        {/* 星期标题 */}
        <div className="weekday-headers">
          {['日', '一', '二', '三', '四', '五', '六'].map(day => (
            <div key={day} className="weekday-header">
              {day}
            </div>
          ))}
        </div>
        
        {/* 日历天数 */}
        <div className="calendar-days">
          {calendarDays.map((day, index) => (
            <CalendarDay
              key={index}
              day={day}
              onEventClick={setSelectedEvent}
              getEventColor={getEventColor}
              viewMode={viewMode}
            />
          ))}
        </div>
      </div>

      {/* 事件详情弹窗 */}
      {selectedEvent && (
        <EventDetailModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onNavigateToCase={() => navigate(`/cases/${selectedEvent.caseId}`)}
          onNavigateToTimeline={() => navigate(`/timeline/${selectedEvent.caseId}`)}
          getCaseTypeText={getCaseTypeText}
          getEventColor={getEventColor}
        />
      )}
      
      {/* 图例 */}
      <div className="calendar-legend">
        <div className="legend-item">
          <div className="legend-color" style={{ backgroundColor: '#3498db' }}></div>
          <span>待办</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ backgroundColor: '#f39c12' }}></div>
          <span>硬性期限</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ backgroundColor: '#e74c3c' }}></div>
          <span>逾期</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ backgroundColor: '#27ae60' }}></div>
          <span>已完成</span>
        </div>
      </div>
    </div>
  );
};

// 日历日期组件
const CalendarDay = ({ day, onEventClick, getEventColor, viewMode }) => {
  const maxDisplayEvents = viewMode === 'month' ? 3 : 6;
  const visibleEvents = day.events.slice(0, maxDisplayEvents);
  const hiddenCount = Math.max(0, day.events.length - maxDisplayEvents);

  return (
    <div className={`calendar-day ${day.isCurrentMonth ? 'current-month' : 'other-month'} ${day.isToday ? 'today' : ''}`}>
      <div className="day-number">
        {day.date.getDate()}
      </div>
      
      <div className="day-events">
        {visibleEvents.map(event => (
          <div
            key={event.id}
            className="event-item"
            style={{ backgroundColor: getEventColor(event) }}
            onClick={() => onEventClick(event)}
            title={`${event.title} - ${event.caseName}`}
          >
            <span className="event-title">{event.title}</span>
            {viewMode === 'week' && (
              <span className="event-case">{event.caseName}</span>
            )}
          </div>
        ))}
        
        {hiddenCount > 0 && (
          <div className="more-events">
            还有 {hiddenCount} 项
          </div>
        )}
      </div>
    </div>
  );
};

// 事件详情弹窗
const EventDetailModal = ({ 
  event, 
  onClose, 
  onNavigateToCase, 
  onNavigateToTimeline, 
  getCaseTypeText, 
  getEventColor 
}) => {
  const formatDateTime = (date) => {
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'completed':
        return '已完成';
      case 'pending':
        return '待办';
      default:
        return '未知';
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="event-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{event.title}</h3>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        
        <div className="modal-content">
          <div className="event-info">
            <div className="info-row">
              <span className="info-label">所属案件:</span>
              <span className="info-value">{event.caseName}</span>
            </div>
            
            <div className="info-row">
              <span className="info-label">案件类型:</span>
              <span className="info-value">{getCaseTypeText(event.caseType)}</span>
            </div>
            
            <div className="info-row">
              <span className="info-label">到期时间:</span>
              <span className="info-value">{formatDateTime(event.date)}</span>
            </div>
            
            <div className="info-row">
              <span className="info-label">状态:</span>
              <span 
                className="status-badge"
                style={{ backgroundColor: getEventColor(event) }}
              >
                {getStatusText(event.status)}
              </span>
            </div>
            
            {event.isHardDeadline && (
              <div className="info-row">
                <span className="info-label">类型:</span>
                <span className="hard-deadline-badge">⚠️ 硬性期限</span>
              </div>
            )}
            
            {event.description && (
              <div className="info-row">
                <span className="info-label">描述:</span>
                <span className="info-value">{event.description}</span>
              </div>
            )}
          </div>
        </div>
        
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={onNavigateToCase}>
            查看案件
          </button>
          <button className="btn btn-primary" onClick={onNavigateToTimeline}>
            编辑时间轴
          </button>
        </div>
      </div>
    </div>
  );
};

export default CalendarView;