import React, { useState, useEffect } from 'react';
import TimelineService from '../services/timelineService';
import LoadingScreen from './LoadingScreen';
import EventCard from './EventCard';
import './Timeline.css';

const Timeline = ({ caseId }) => {
  const [nodes, setNodes] = useState([]);
  const [caseData, setCaseData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAddNode, setShowAddNode] = useState(false);

  useEffect(() => {
    loadTimelineNodes();
    loadCaseData();
  }, [caseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadCaseData = async () => {
    try {
      // 导入CaseService来获取案件信息
      const CaseService = (await import('../services/caseService')).default;
      const caseInfo = await CaseService.getCaseById(caseId);
      setCaseData(caseInfo);
    } catch (err) {
      console.error('加载案件信息失败:', err);
    }
  };

  // 计算紧急程度
  const calculateUrgency = (dueDate, isCompleted) => {
    if (isCompleted) return 'normal';
    
    const now = new Date();
    const due = new Date(dueDate);
    const diffTime = due - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) {
      return 'overdue';
    } else if (diffDays <= 3) {
      return 'urgent';
    } else if (diffDays <= 7) {
      return 'warning';
    } else {
      return 'normal';
    }
  };

  // 将节点数据转换为EventCard格式（简化版本用于案件详情页面）
  const convertNodeToEvent = (node) => {
    return {
      id: node.id,
      name: node.name,
      description: node.description,
      case_name: '', // 在单案件上下文中隐藏案件名称
      case_number: '', // 在单案件上下文中隐藏案号
      client_info: caseData?.client_info || '',
      assigned_to: caseData?.assigned_to || '',
      due_date: node.due_date,
      urgency: calculateUrgency(node.due_date, node.status === 'completed'),
      is_hard_deadline: node.is_hard_deadline,
      status: node.status,
      completed_at: node.completed_at,
      notes: node.notes,
      // 添加标识表明这是详情页面显示
      _isDetailView: true
    };
  };

  const loadTimelineNodes = async () => {
    try {
      setLoading(true);
      const timelineNodes = await TimelineService.getTimelineNodes(caseId);
      setNodes(timelineNodes);
      setError(null);
    } catch (err) {
      console.error('加载时间轴失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 这些函数保留，供AddNodeModal使用
  const handleCompleteNode = async (nodeId, notes = '') => {
    try {
      await TimelineService.completeNode(nodeId, notes);
      await loadTimelineNodes(); // 重新加载
    } catch (error) {
      console.error('完成节点失败:', error);
    }
  };

  const handleDeleteNode = async (nodeId) => {
    if (window.confirm('确定要删除这个时间节点吗？')) {
      try {
        await TimelineService.deleteTimelineNode(nodeId);
        await loadTimelineNodes(); // 重新加载
      } catch (error) {
        console.error('删除节点失败:', error);
      }
    }
  };

  if (loading) {
    return <LoadingScreen message="加载时间轴中..." />;
  }

  if (error) {
    return (
      <div className="timeline-error">
        <p>加载时间轴失败: {error}</p>
        <button onClick={loadTimelineNodes} className="btn btn-primary btn-small">
          重试
        </button>
      </div>
    );
  }

  return (
    <div className="timeline">
      <div className="timeline-header">
        <div className="timeline-stats">
          <div className="stat">
            <span className="stat-number">{nodes.filter(n => n.status === 'pending').length}</span>
            <span className="stat-label">待办</span>
          </div>
          <div className="stat">
            <span className="stat-number">{nodes.filter(n => n.status === 'completed').length}</span>
            <span className="stat-label">已完成</span>
          </div>
          <div className="stat">
            <span className="stat-number">{nodes.filter(n => n.due_date < new Date() && n.status === 'pending').length}</span>
            <span className="stat-label">逾期</span>
          </div>
        </div>
        
        <button 
          className="btn btn-primary btn-small"
          onClick={() => setShowAddNode(true)}
        >
          ➕ 添加节点
        </button>
      </div>

      {nodes.length === 0 ? (
        <div className="timeline-empty">
          <div className="empty-icon">📅</div>
          <h4>暂无时间节点</h4>
          <p>该案件还没有时间节点，点击"添加节点"创建第一个节点</p>
        </div>
      ) : (
        <div className="events-container">
          {nodes.map((node) => {
            const event = convertNodeToEvent(node);
            return (
              <EventCard
                key={node.id}
                event={event}
                onClick={() => {}} // 简单的展示，不需要特殊点击行为
              />
            );
          })}
        </div>
      )}

      {showAddNode && (
        <AddNodeModal 
          caseId={caseId}
          onClose={() => setShowAddNode(false)}
          onSave={() => {
            setShowAddNode(false);
            loadTimelineNodes();
          }}
        />
      )}
    </div>
  );
};

// 添加节点模态框组件
const AddNodeModal = ({ caseId, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    due_date: '',
    is_hard_deadline: false,
    reminder_settings: {
      enabled: true,
      days_before: 1,
      reminder_type: 'in_app'
    }
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await TimelineService.createTimelineNode({
        ...formData,
        case_id: caseId,
        due_date: new Date(formData.due_date).toISOString()
      });
      onSave();
    } catch (error) {
      console.error('创建节点失败:', error);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <div className="modal-header">
          <h3>添加时间节点</h3>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        
        <form onSubmit={handleSubmit} className="modal-body">
          <div className="form-item">
            <label htmlFor="name">节点名称 *</label>
            <input
              type="text"
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>
          
          <div className="form-item">
            <label htmlFor="description">描述</label>
            <textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows="3"
            />
          </div>
          
          <div className="form-item">
            <label htmlFor="due_date">到期时间 *</label>
            <input
              type="datetime-local"
              id="due_date"
              value={formData.due_date}
              onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
              required
            />
          </div>
          
          <div className="form-item">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={formData.is_hard_deadline}
                onChange={(e) => setFormData({ ...formData, is_hard_deadline: e.target.checked })}
              />
              硬性期限（不可延期）
            </label>
          </div>
          
          <div className="modal-actions">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              取消
            </button>
            <button type="submit" className="btn btn-primary">
              创建节点
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Timeline;