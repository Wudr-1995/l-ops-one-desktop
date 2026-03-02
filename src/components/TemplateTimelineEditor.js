import React, { useState, useEffect, useRef } from 'react';
import NodeEditModal from './NodeEditModal';
import './TemplateTimelineEditor.css';

const TemplateTimelineEditor = ({ 
  template, 
  isOpen, 
  onClose, 
  onSave 
}) => {
  const timelineRef = useRef(null);
  const [nodes, setNodes] = useState([]);
  const [selectedNode, setSelectedNode] = useState(null);
  const [showNodeModal, setShowNodeModal] = useState(false);
  const [editingNode, setEditingNode] = useState(null);
  const [timelineScale, setTimelineScale] = useState(1);
  const [timelineOffset, setTimelineOffset] = useState(0);
  const [viewMode, setViewMode] = useState('month'); // day, week, month, year
  const [baseDate] = useState(new Date());
  const [isDirty, setIsDirty] = useState(false);
  const [draggedNode, setDraggedNode] = useState(null);

  // 初始化模板数据
  useEffect(() => {
    if (template && isOpen) {
      const templateNodes = template.nodes_definition || template.nodes || [];
      const processedNodes = templateNodes.map((node, index) => ({
        ...node,
        id: node.id || `node_${index}`,
        // 确保必要字段存在
        name: node.name || '',
        description: node.description || '',
        days_from_start: node.days_from_start || 0,
        is_hard_deadline: Boolean(node.is_hard_deadline),
        default_reminder_days: node.default_reminder_days || 1,
        order: node.order || (index + 1)
      }));
      
      // 按order排序
      processedNodes.sort((a, b) => a.order - b.order);
      setNodes(processedNodes);
      setIsDirty(false);
    }
  }, [template, isOpen]);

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
    if (timeline && isOpen) {
      timeline.addEventListener('wheel', handleWheel, { passive: false });
      return () => timeline.removeEventListener('wheel', handleWheel);
    }
  }, [isOpen]);

  // 计算节点的绝对位置
  const calculateNodePosition = (daysFromStart) => {
    const pixelsPerDay = getPixelsPerDay();
    return daysFromStart * pixelsPerDay;
  };

  // 根据视图模式获取每天的像素数
  const getPixelsPerDay = () => {
    const basePx = {
      day: 100,
      week: 20,
      month: 6,
      year: 2
    };
    return basePx[viewMode] * timelineScale;
  };

  // 获取时间轴范围
  const getTimelineRange = () => {
    if (nodes.length === 0) return { min: -30, max: 365 };
    
    const days = nodes.map(n => n.days_from_start);
    const min = Math.min(...days, -30);
    const max = Math.max(...days, 365);
    
    // 增加一些边距
    return {
      min: min - 30,
      max: max + 30
    };
  };

  // 生成时间轴刻度
  const generateTimelineMarks = () => {
    const range = getTimelineRange();
    const marks = [];
    // const pixelsPerDay = getPixelsPerDay(); // 未使用，保留备用
    
    let interval;
    switch (viewMode) {
      case 'day': interval = 1; break;
      case 'week': interval = 7; break;
      case 'month': interval = 30; break;
      case 'year': interval = 365; break;
      default: interval = 30;
    }
    
    for (let day = Math.floor(range.min / interval) * interval; day <= range.max; day += interval) {
      const position = calculateNodePosition(day);
      const date = new Date(baseDate);
      date.setDate(date.getDate() + day);
      
      marks.push({
        day,
        position,
        date,
        label: formatDateLabel(date, day)
      });
    }
    
    return marks;
  };

  // 格式化日期标签
  const formatDateLabel = (date, daysFromStart) => {
    if (daysFromStart === 0) return '案件开始';
    
    const prefix = daysFromStart < 0 ? '前' : '后';
    const absdays = Math.abs(daysFromStart);
    
    let dateStr;
    switch (viewMode) {
      case 'day':
        dateStr = date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
        break;
      case 'week':
        dateStr = date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
        break;
      case 'month':
        dateStr = date.toLocaleDateString('zh-CN', { year: 'numeric', month: 'short' });
        break;
      case 'year':
        dateStr = date.getFullYear().toString();
        break;
      default:
        dateStr = date.toLocaleDateString('zh-CN');
    }
    
    return `${prefix}${absdays}天\n${dateStr}`;
  };

  // 添加新节点
  const handleAddNode = (daysFromStart = 0) => {
    const newNode = {
      id: `node_${Date.now()}`,
      name: '',
      description: '',
      days_from_start: daysFromStart,
      is_hard_deadline: false,
      default_reminder_days: 1,
      order: nodes.length + 1
    };
    
    setEditingNode(newNode);
    setShowNodeModal(true);
  };

  // 编辑节点
  const handleEditNode = (node) => {
    setEditingNode(node);
    setShowNodeModal(true);
  };

  // 保存节点
  const handleSaveNode = (nodeData) => {
    if (editingNode && nodes.find(n => n.id === editingNode.id)) {
      // 更新现有节点
      setNodes(prev => prev.map(n => 
        n.id === editingNode.id ? { ...nodeData } : n
      ));
    } else {
      // 添加新节点
      setNodes(prev => [...prev, nodeData]);
    }
    
    setEditingNode(null);
    setShowNodeModal(false);
    setIsDirty(true);
  };

  // 删除节点
  const handleDeleteNode = (nodeId) => {
    if (window.confirm('确定要删除这个节点吗？')) {
      setNodes(prev => prev.filter(n => n.id !== nodeId));
      setIsDirty(true);
    }
  };

  // 节点拖拽开始
  const handleNodeDragStart = (e, node) => {
    setDraggedNode(node);
    e.dataTransfer.effectAllowed = 'move';
  };

  // 处理拖拽结束
  const handleNodeDragEnd = () => {
    setDraggedNode(null);
  };

  // 时间轴拖拽放置
  const handleTimelineDrop = (e) => {
    e.preventDefault();
    
    if (!draggedNode) return;
    
    const rect = timelineRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left + timelineOffset;
    const pixelsPerDay = getPixelsPerDay();
    const newDaysFromStart = Math.round(x / pixelsPerDay);
    
    // 更新节点位置
    setNodes(prev => prev.map(n => 
      n.id === draggedNode.id 
        ? { ...n, days_from_start: newDaysFromStart }
        : n
    ));
    
    setIsDirty(true);
    setDraggedNode(null);
  };

  // 时间轴拖拽悬停
  const handleTimelineDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  // 保存模板
  const handleSaveTemplate = async () => {
    try {
      const updatedTemplate = {
        ...template,
        nodes_definition: nodes.map(node => ({
          id: node.id,
          name: node.name,
          description: node.description,
          days_from_start: node.days_from_start,
          is_hard_deadline: node.is_hard_deadline,
          default_reminder_days: node.default_reminder_days,
          order: node.order
        }))
      };
      
      await onSave(updatedTemplate);
      setIsDirty(false);
    } catch (error) {
      console.error('保存模板失败:', error);
      alert('保存模板失败: ' + error.message);
    }
  };

  // 关闭编辑器
  const handleClose = () => {
    if (isDirty) {
      if (window.confirm('有未保存的更改，确定要关闭吗？')) {
        onClose();
        setIsDirty(false);
      }
    } else {
      onClose();
    }
  };

  // 如果编辑器未打开，不渲染
  if (!isOpen || !template) return null;

  const timelineMarks = generateTimelineMarks();
  const range = getTimelineRange();
  const timelineWidth = (range.max - range.min) * getPixelsPerDay();

  return (
    <div className="template-timeline-editor-overlay">
      <div className="template-timeline-editor">
        {/* 编辑器头部 */}
        <div className="editor-header">
          <div className="header-left">
            <h2>编辑模板: {template.name}</h2>
            <span className="template-info">
              {nodes.length} 个节点 • {template.case_type}
            </span>
          </div>
          
          <div className="header-controls">
            {/* 视图模式切换 */}
            <div className="view-mode-controls">
              <label>视图:</label>
              <select 
                value={viewMode} 
                onChange={e => setViewMode(e.target.value)}
                className="view-mode-select"
              >
                <option value="day">日视图</option>
                <option value="week">周视图</option>
                <option value="month">月视图</option>
                <option value="year">年视图</option>
              </select>
            </div>
            
            {/* 缩放控制 */}
            <div className="zoom-controls">
              <button 
                className="zoom-btn"
                onClick={() => setTimelineScale(prev => Math.max(0.5, prev * 0.8))}
              >
                -
              </button>
              <span className="zoom-level">{Math.round(timelineScale * 100)}%</span>
              <button 
                className="zoom-btn"
                onClick={() => setTimelineScale(prev => Math.min(3, prev * 1.25))}
              >
                +
              </button>
            </div>
            
            {/* 操作按钮 */}
            <button 
              className="btn btn-secondary"
              onClick={() => handleAddNode(0)}
            >
              + 添加节点
            </button>
            
            <button 
              className="btn btn-primary"
              onClick={handleSaveTemplate}
              disabled={!isDirty}
            >
              {isDirty ? '保存更改' : '已保存'}
            </button>
            
            <button className="btn btn-outline" onClick={handleClose}>
              关闭
            </button>
          </div>
        </div>

        {/* 时间轴容器 */}
        <div 
          className="timeline-container"
          ref={timelineRef}
          onDrop={handleTimelineDrop}
          onDragOver={handleTimelineDragOver}
        >
          <div 
            className="timeline-content"
            style={{
              width: `${timelineWidth}px`,
              transform: `translateX(${-timelineOffset}px)`
            }}
          >
            {/* 时间轴刻度 */}
            <div className="timeline-marks">
              {timelineMarks.map((mark, index) => (
                <div
                  key={index}
                  className={`timeline-mark ${mark.day === 0 ? 'start-mark' : ''}`}
                  style={{ left: `${mark.position}px` }}
                >
                  <div className="mark-line"></div>
                  <div className="mark-label">{mark.label}</div>
                </div>
              ))}
            </div>

            {/* 基准线 */}
            <div 
              className="baseline"
              style={{ left: `${calculateNodePosition(0)}px` }}
            >
              <div className="baseline-line"></div>
              <div className="baseline-label">案件开始</div>
            </div>

            {/* 时间节点 */}
            <div className="timeline-nodes">
              {nodes.map((node) => (
                <div
                  key={node.id}
                  className={`timeline-node ${node.is_hard_deadline ? 'hard-deadline' : ''} ${selectedNode?.id === node.id ? 'selected' : ''}`}
                  style={{ left: `${calculateNodePosition(node.days_from_start)}px` }}
                  draggable
                  onDragStart={(e) => handleNodeDragStart(e, node)}
                  onDragEnd={handleNodeDragEnd}
                  onClick={() => setSelectedNode(node)}
                  onDoubleClick={() => handleEditNode(node)}
                >
                  <div className="node-indicator">
                    <div className="node-dot"></div>
                    <div className="node-line"></div>
                  </div>
                  
                  <div className="node-content">
                    <div className="node-header">
                      <span className="node-name">{node.name || '未命名节点'}</span>
                      <span className="node-days">
                        {node.days_from_start > 0 ? '+' : ''}{node.days_from_start}天
                      </span>
                    </div>
                    
                    {node.description && (
                      <div className="node-description">{node.description}</div>
                    )}
                    
                    <div className="node-meta">
                      <span className="node-order">#{node.order}</span>
                      {node.is_hard_deadline && (
                        <span className="hard-deadline-badge">硬性</span>
                      )}
                      <span className="reminder-info">
                        提前{node.default_reminder_days}天
                      </span>
                    </div>
                    
                    <div className="node-actions">
                      <button 
                        className="node-action-btn edit-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditNode(node);
                        }}
                        title="编辑节点"
                      >
                        ✏️
                      </button>
                      <button 
                        className="node-action-btn delete-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNode(node.id);
                        }}
                        title="删除节点"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 底部信息栏 */}
        <div className="editor-footer">
          <div className="footer-info">
            <span>使用说明: 双击节点编辑 • 拖拽节点调整时间 • Ctrl+滚轮缩放</span>
          </div>
          <div className="footer-stats">
            <span>总计 {nodes.length} 个节点</span>
            <span>时间跨度: {range.min}到{range.max}天</span>
            {isDirty && <span className="unsaved-indicator">• 有未保存更改</span>}
          </div>
        </div>

        {/* 节点编辑模态框 */}
        <NodeEditModal
          node={editingNode}
          isOpen={showNodeModal}
          onClose={() => {
            setEditingNode(null);
            setShowNodeModal(false);
          }}
          onSave={handleSaveNode}
          isTemplate={true}
          caseStartDate={baseDate}
        />
      </div>
    </div>
  );
};

export default TemplateTimelineEditor;