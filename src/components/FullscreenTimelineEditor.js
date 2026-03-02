import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import CaseService from '../services/caseService';
import TimelineService from '../services/timelineService';
import LoadingScreen from './LoadingScreen';
import './FullscreenTimelineEditor.css';

const FullscreenTimelineEditor = () => {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const timelineRef = useRef(null);
  
  const [caseData, setCaseData] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [timelineScale, setTimelineScale] = useState(1);
  const [timelineOffset, setTimelineOffset] = useState(0);
  const [viewMode, setViewMode] = useState('month'); // year, month, week, day

  useEffect(() => {
    loadTimelineData();
  }, [caseId]);

  // 滚轮缩放和滚动
  useEffect(() => {
    const handleWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        // 缩放
        e.preventDefault();
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        setTimelineScale(prev => Math.max(0.5, Math.min(3, prev * delta)));
      } else {
        // 水平滚动
        e.preventDefault();
        setTimelineOffset(prev => prev + e.deltaY);
      }
    };

    const timeline = timelineRef.current;
    if (timeline) {
      timeline.addEventListener('wheel', handleWheel, { passive: false });
      return () => timeline.removeEventListener('wheel', handleWheel);
    }
  }, []);

  const loadTimelineData = async () => {
    try {
      setLoading(true);
      
      const [caseInfo, timelineNodes] = await Promise.all([
        CaseService.getCaseById(caseId),
        TimelineService.getTimelineNodes(caseId)
      ]);
      
      if (!caseInfo) {
        setError('案件不存在');
        return;
      }
      
      setCaseData(caseInfo);
      setNodes(timelineNodes);
      setError(null);
    } catch (err) {
      console.error('加载时间轴失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleNodeClick = (node) => {
    setSelectedNode(node);
  };

  const handleNodeUpdate = async (nodeId, updates) => {
    try {
      await TimelineService.updateTimelineNode(nodeId, updates);
      await loadTimelineData();
      setSelectedNode(null);
    } catch (error) {
      console.error('更新节点失败:', error);
    }
  };

  const handleNodeDelete = async (nodeId) => {
    if (window.confirm('确定要删除这个时间节点吗？')) {
      try {
        await TimelineService.deleteTimelineNode(nodeId);
        await loadTimelineData();
        setSelectedNode(null);
      } catch (error) {
        console.error('删除节点失败:', error);
      }
    }
  };

  const handleAddNode = async (nodeData) => {
    try {
      await TimelineService.createTimelineNode({
        ...nodeData,
        case_id: caseId
      });
      await loadTimelineData();
    } catch (error) {
      console.error('添加节点失败:', error);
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
        return caseType || '未设置';
    }
  };

  const getViewModeLabel = (mode) => {
    switch (mode) {
      case 'year':
        return '年视图';
      case 'month':
        return '月视图';
      case 'week':
        return '周视图';
      case 'day':
        return '日视图';
      default:
        return '月视图';
    }
  };

  if (loading) {
    return <LoadingScreen message="加载时间轴编辑器..." />;
  }

  if (error) {
    return (
      <div className="editor-error">
        <div className="error-content">
          <h3>加载失败</h3>
          <p>{error}</p>
          <div className="error-actions">
            <button onClick={loadTimelineData} className="btn btn-primary">
              重试
            </button>
            <Link to="/" className="btn btn-outline">
              返回仪表板
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fullscreen-timeline-editor">
      {/* 顶部工具栏 */}
      <div className="editor-toolbar">
        <div className="toolbar-left">
          <button 
            className="close-btn"
            onClick={() => navigate('/')}
            title="返回仪表板"
          >
            ✕
          </button>
          
          <div className="case-info">
            <h2>{caseData.case_name}</h2>
            <div className="case-meta">
              <span className="case-type">{getCaseTypeText(caseData.case_type)}</span>
              {caseData.case_number && (
                <span className="case-number">案号: {caseData.case_number}</span>
              )}
            </div>
          </div>
        </div>
        
        <div className="toolbar-center">
          <div className="view-controls">
            <select 
              value={viewMode} 
              onChange={(e) => setViewMode(e.target.value)}
              className="view-mode-select"
            >
              <option value="year">年视图</option>
              <option value="month">月视图</option>
              <option value="week">周视图</option>
              <option value="day">日视图</option>
            </select>
            
            <div className="zoom-controls">
              <button 
                className="zoom-btn"
                onClick={() => setTimelineScale(prev => Math.max(0.5, prev * 0.9))}
              >
                -
              </button>
              <span className="zoom-level">{Math.round(timelineScale * 100)}%</span>
              <button 
                className="zoom-btn"
                onClick={() => setTimelineScale(prev => Math.min(3, prev * 1.1))}
              >
                +
              </button>
            </div>
          </div>
        </div>
        
        <div className="toolbar-right">
          <button 
            className="btn btn-primary"
            onClick={() => setSelectedNode({ id: 'new' })}
          >
            <span className="btn-icon">➕</span>
            添加节点
          </button>
          
          <Link to={`/cases/${caseId}`} className="btn btn-outline">
            案件详情
          </Link>
        </div>
      </div>

      {/* 时间轴容器 */}
      <div 
        className="timeline-container"
        ref={timelineRef}
        style={{ 
          transform: `scale(${timelineScale}) translateX(${timelineOffset}px)`,
          transformOrigin: 'top left'
        }}
      >
        <TimelineVisualization
          nodes={nodes}
          viewMode={viewMode}
          onNodeClick={handleNodeClick}
          onAddNode={handleAddNode}
        />
      </div>

      {/* 底部状态栏 */}
      <div className="editor-statusbar">
        <div className="status-left">
          <span>节点总数: {nodes.length}</span>
          <span>已完成: {nodes.filter(n => n.status === 'completed').length}</span>
          <span>逾期: {nodes.filter(n => n.due_date < new Date() && n.status === 'pending').length}</span>
        </div>
        
        <div className="status-right">
          <span>滚轮缩放 | 拖拽移动 | 点击节点编辑</span>
        </div>
      </div>

      {/* 节点编辑弹窗 */}
      {selectedNode && (
        <NodeEditModal
          node={selectedNode}
          onSave={handleNodeUpdate}
          onDelete={handleNodeDelete}
          onClose={() => setSelectedNode(null)}
          onAdd={handleAddNode}
        />
      )}
    </div>
  );
};

// 时间轴可视化组件
const TimelineVisualization = ({ nodes, viewMode, onNodeClick, onAddNode }) => {
  // 按日期排序节点
  const sortedNodes = [...nodes].sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
  
  const getNodeStatusColor = (node) => {
    const now = new Date();
    
    if (node.status === 'completed') {
      return '#27ae60';
    } else if (node.due_date < now) {
      return '#e74c3c';
    } else if (node.is_hard_deadline) {
      return '#f39c12';
    } else {
      return '#3498db';
    }
  };

  const formatDate = (date) => {
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  };

  return (
    <div className="timeline-visualization">
      <div className="timeline-line">
        {sortedNodes.map((node, index) => (
          <div
            key={node.id}
            className={`timeline-node-item ${node.status}`}
            onClick={() => onNodeClick(node)}
            style={{ left: `${index * 200 + 100}px` }}
          >
            <div 
              className="node-dot"
              style={{ backgroundColor: getNodeStatusColor(node) }}
            >
              {node.status === 'completed' ? '✓' : index + 1}
            </div>
            
            <div className="node-info">
              <div className="node-name">{node.name}</div>
              <div className="node-date">{formatDate(node.due_date)}</div>
              {node.description && (
                <div className="node-description">{node.description}</div>
              )}
            </div>
            
            <div className="node-actions">
              <button 
                className="node-action-btn edit"
                onClick={(e) => {
                  e.stopPropagation();
                  onNodeClick(node);
                }}
                title="编辑节点"
              >
                ✎
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// 节点编辑弹窗组件
const NodeEditModal = ({ node, onSave, onDelete, onClose, onAdd }) => {
  const [formData, setFormData] = useState({
    name: node.name || '',
    description: node.description || '',
    due_date: node.due_date ? new Date(node.due_date).toISOString().slice(0, 16) : '',
    is_hard_deadline: node.is_hard_deadline || false,
    status: node.status || 'pending',
    notes: node.notes || ''
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    
    const updates = {
      ...formData,
      due_date: new Date(formData.due_date).toISOString()
    };
    
    if (node.id === 'new') {
      onAdd(updates);
    } else {
      onSave(node.id, updates);
    }
  };

  const handleDelete = () => {
    if (node.id !== 'new') {
      onDelete(node.id);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="node-edit-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{node.id === 'new' ? '添加时间节点' : '编辑时间节点'}</h3>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        
        <form onSubmit={handleSubmit} className="modal-content">
          <div className="form-grid">
            <div className="form-item">
              <label>节点名称 *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>
            
            <div className="form-item">
              <label>到期时间 *</label>
              <input
                type="datetime-local"
                value={formData.due_date}
                onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                required
              />
            </div>
            
            <div className="form-item full-width">
              <label>描述</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows="3"
              />
            </div>
            
            <div className="form-item">
              <label>状态</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              >
                <option value="pending">待办</option>
                <option value="completed">已完成</option>
              </select>
            </div>
            
            <div className="form-item">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={formData.is_hard_deadline}
                  onChange={(e) => setFormData({ ...formData, is_hard_deadline: e.target.checked })}
                />
                硬性期限
              </label>
            </div>
            
            {node.id !== 'new' && (
              <div className="form-item full-width">
                <label>备注</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows="2"
                />
              </div>
            )}
          </div>
          
          <div className="modal-actions">
            {node.id !== 'new' && (
              <button 
                type="button" 
                className="btn btn-danger"
                onClick={handleDelete}
              >
                删除节点
              </button>
            )}
            
            <div className="action-group">
              <button type="button" className="btn btn-outline" onClick={onClose}>
                取消
              </button>
              <button type="submit" className="btn btn-primary">
                {node.id === 'new' ? '创建节点' : '保存更改'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FullscreenTimelineEditor;