import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import TimelineService from '../services/timelineService';
import CaseService from '../services/caseService';
import NodeEditModal from './NodeEditModal';
import './CanvasTimelineEditor.css';

const CanvasTimelineEditor = () => {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  
  // 状态管理
  const [caseData, setCaseData] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // 编辑器状态
  const [mode, setMode] = useState('read'); // 'read' | 'edit'
  const [tool, setTool] = useState('select'); // 'select' | 'drag' | 'text' | 'arrow' | 'pen'
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [lastPanPoint, setLastPanPoint] = useState({ x: 0, y: 0 });
  
  // 编辑状态
  const [selectedNode, setSelectedNode] = useState(null);
  const [showNodeModal, setShowNodeModal] = useState(false);
  const [editingNode, setEditingNode] = useState(null);
  const [focusedEventId, setFocusedEventId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  
  // 中键拖动状态
  const [isMiddleMouseDown, setIsMiddleMouseDown] = useState(false);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  
  // 触摸手势状态
  const [lastTouchDistance, setLastTouchDistance] = useState(null);
  const [lastTouchCenter, setLastTouchCenter] = useState(null);
  
  // RAF节流状态
  const rafIdRef = useRef(null);
  const pendingOffsetRef = useRef(null);
  const transitionTimeoutRef = useRef(null);
  
  // 动态禁用/启用CSS transition的函数
  const disableCanvasTransition = useCallback(() => {
    if (canvasRef.current) {
      canvasRef.current.style.transition = 'none';
    }
    // 清除可能存在的恢复定时器
    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
      transitionTimeoutRef.current = null;
    }
  }, []);
  
  const enableCanvasTransition = useCallback(() => {
    // 延迟恢复transition，确保拖动完全停止
    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
    }
    transitionTimeoutRef.current = setTimeout(() => {
      if (canvasRef.current) {
        canvasRef.current.style.transition = 'transform 0.4s cubic-bezier(0.4, 0.0, 0.2, 1)';
      }
      transitionTimeoutRef.current = null;
    }, 100); // 100ms延迟确保拖动完全停止
  }, []);

  useEffect(() => {
    loadData();
  }, [caseId]);

  // 从URL参数获取需要聚焦的事件ID
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const eventId = urlParams.get('focusEvent');
    if (eventId) {
      setFocusedEventId(eventId);
    }
  }, []);

  // 监听键盘事件，支持Space键临时拖动
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.code === 'Space' && !isSpacePressed) {
        e.preventDefault();
        setIsSpacePressed(true);
      }
    };

    const handleKeyUp = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setIsSpacePressed(false);
        setIsPanning(false); // 停止正在进行的拖动
        
        // 🔧 Space键拖动结束时恢复CSS transition
        enableCanvasTransition();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
    };
  }, [isSpacePressed]);

  // 🔧 优化的RAF节流函数 - 移除过多验证，提高性能
  const updatePanOffsetThrottled = useCallback((deltaX, deltaY) => {
    if (!isFinite(deltaX) || !isFinite(deltaY)) return;
    
    // 临时禁用transition以提高拖动性能
    if (canvasRef.current && canvasRef.current.style.transition !== 'none') {
      canvasRef.current.style.transition = 'none';
    }
    
    // 累积偏移量
    if (pendingOffsetRef.current) {
      pendingOffsetRef.current.x += deltaX;
      pendingOffsetRef.current.y += deltaY;
    } else {
      pendingOffsetRef.current = { x: deltaX, y: deltaY };
    }

    // RAF节流
    if (!rafIdRef.current) {
      rafIdRef.current = requestAnimationFrame(() => {
        const offset = pendingOffsetRef.current;
        if (offset) {
          pendingOffsetRef.current = null;
          setPanOffset(prev => ({
            x: prev.x + offset.x,
            y: prev.y + offset.y
          }));
        }
        rafIdRef.current = null;
      });
    }
  }, []);

  // 清理RAF和pending状态
  useEffect(() => {
    return () => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
        transitionTimeoutRef.current = null;
      }
      pendingOffsetRef.current = null;
    };
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [caseInfo, timelineNodes] = await Promise.all([
        CaseService.getCaseById(caseId),
        TimelineService.getTimelineNodes(caseId)
      ]);
      
      setCaseData(caseInfo);
      setNodes(timelineNodes);
      setError(null);
    } catch (err) {
      console.error('加载数据失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setMode(prev => prev === 'read' ? 'edit' : 'read');
    if (mode === 'edit') {
      setTool('select');
    }
  };

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev * 1.2, 3));
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev / 1.2, 0.1));
  };

  const handleToolChange = (newTool) => {
    setTool(newTool);
  };

  const handleSearch = (term) => {
    setSearchTerm(term);
    if (term.trim()) {
      const matchedNode = nodes.find(node => 
        node.name.toLowerCase().includes(term.toLowerCase())
      );
      if (matchedNode) {
        setSelectedNode(matchedNode);
        // 自动聚焦到搜索结果
        handleFocusNode(matchedNode);
      }
    }
  };

  const handleFocusNode = (node) => {
    if (!node) return;
    
    const nodePosition = nodePositions.find(n => n.id === node.id);
    if (!nodePosition) return;
    
    // 计算居中偏移（考虑虚拟画布坐标系统）
    const containerWidth = containerRef.current?.clientWidth || 1200;
    const containerHeight = containerRef.current?.clientHeight || 800;
    const centerX = containerWidth / 2;
    const centerY = containerHeight / 2;
    
    // 虚拟画布到实际显示的比例
    const scaleX = containerWidth / 5000;  // 虚拟画布宽度5000
    const scaleY = containerHeight / 3000; // 虚拟画布高度3000
    
    // 设置偏移使节点居中（考虑虚拟坐标转换）
    setPanOffset({
      x: centerX - nodePosition.x * scaleX,
      y: centerY - nodePosition.y * scaleY
    });
    
    // 重置缩放到100%
    setZoom(1);
  };

  const handleFitToView = () => {
    if (nodePositions.length === 0) {
      console.log('没有节点，重置为默认视图');
      // 没有节点时，重置为默认状态
      setZoom(1);
      setPanOffset({ x: 0, y: 0 });
      return;
    }
    
    console.log('🔍 === 执行适合视图操作 ===');
    console.log('🔍 handleFitToView 函数开始执行');
    console.log('🔍 新算法代码路径确认');
    console.log('节点数量:', nodePositions.length);
    console.log('算法策略: 基于内容宽度比例的智能缩放');
    
    try {
      // 1. 计算所有节点的边界
      const nodeXPositions = nodePositions.map(n => n.x).filter(x => isFinite(x));
      const nodeYPositions = nodePositions.map(n => n.y).filter(y => isFinite(y));
      
      if (nodeXPositions.length === 0 || nodeYPositions.length === 0) {
        console.warn('节点位置数据无效');
        return;
      }
      
      // 1.1 优化边距设置
      const minX = Math.min(...nodeXPositions) - 100; // 左右边距100px（节点卡片宽度考虑）
      const maxX = Math.max(...nodeXPositions) + 100;
      const minY = Math.min(...nodeYPositions) - 80;  // 减少上下边距到80px
      const maxY = Math.max(...nodeYPositions) + 80;
      
      console.log('=== 原始数据检查 ===');
      console.log('nodePositions:', nodePositions.map(n => ({id: n.id, x: Math.round(n.x), y: Math.round(n.y)})));
      console.log('节点边界:', { minX: Math.round(minX), maxX: Math.round(maxX), minY: Math.round(minY), maxY: Math.round(maxY) });
      
      // 2. 计算时间轴内容的实际尺寸
      const contentWidth = maxX - minX;
      const contentHeight = maxY - minY;
      
      console.log('contentWidth计算验证:', Math.round(maxX), '-', Math.round(minX), '=', Math.round(contentWidth));
      console.log('contentHeight计算验证:', Math.round(maxY), '-', Math.round(minY), '=', Math.round(contentHeight));
      
      // 边界检查：防止除零和异常尺寸
      if (contentWidth <= 0 || contentHeight <= 0) {
        console.warn('内容尺寸异常:', { contentWidth, contentHeight });
        return;
      }
      
      // 3. 计算容器尺寸
      const containerWidth = containerRef.current?.clientWidth || 1200;
      const containerHeight = containerRef.current?.clientHeight || 800;
      
      if (containerWidth <= 0 || containerHeight <= 0) {
        console.warn('容器尺寸异常:', { containerWidth, containerHeight });
        return;
      }
      
      console.log('容器尺寸:', { containerWidth, containerHeight });
      console.log('内容尺寸:', { contentWidth, contentHeight });
      
      // 4. 特殊情况：单个节点
      if (nodePositions.length === 1) {
        console.log('单个节点，直接居中显示');
        const singleNode = nodePositions[0];
        const centerX = containerWidth / 2;
        const centerY = containerHeight / 2;
        const virtualScaleX = containerWidth / 5000;
        const virtualScaleY = containerHeight / 3000;
        
        setZoom(1);
        setPanOffset({
          x: centerX - singleNode.x * virtualScaleX,
          y: centerY - singleNode.y * virtualScaleY
        });
        return;
      }
      
      // 5. 🔧 全新的经验值算法 - 放弃复杂计算，直接基于用户体验
      
      console.log('=== 新的经验值算法 ===');
      
      // 5.1 基于内容宽度比例的经验值缩放
      const contentWidthRatio = contentWidth / containerWidth;
      console.log('内容宽度比例:', Math.round(contentWidthRatio * 100) / 100);
      
      let fitZoom;
      let strategy;
      
      if (contentWidthRatio <= 1.2) {
        // 内容很窄：适当放大让它更明显
        fitZoom = 1.0;
        strategy = '内容很窄 - 保持100%显示';
      } else if (contentWidthRatio <= 2) {
        // 内容适中：稍微缩小以展示完整
        fitZoom = 0.9;
        strategy = '内容适中 - 90%充满显示';
      } else if (contentWidthRatio <= 4) {
        // 内容较宽：缩小到合适观看尺寸
        fitZoom = 0.75;
        strategy = '内容较宽 - 75%清晰显示';
      } else if (contentWidthRatio <= 8) {
        // 内容很宽：缩小但保持可读性
        fitZoom = 0.6;
        strategy = '内容很宽 - 60%全貌显示';
      } else {
        // 内容极宽：最小可读缩放
        fitZoom = 0.5;
        strategy = '内容极宽 - 50%全貌显示';
      }
      
      console.log('✅ 策略选择:', strategy);
      console.log('✅ 基础缩放:', fitZoom, '(' + Math.round(fitZoom * 100) + '%)');
      
      // 5.2 Y轴验证：确保不超出容器高度
      const scaledContentHeight = contentHeight * fitZoom;
      const maxAllowedHeight = containerHeight * 0.9;
      
      if (scaledContentHeight > maxAllowedHeight) {
        const yConstrainedZoom = maxAllowedHeight / contentHeight;
        console.log('⚠️  Y轴约束生效: 从', fitZoom, '调整到', Math.round(yConstrainedZoom * 100) / 100);
        fitZoom = yConstrainedZoom;
      } else {
        console.log('✅ Y轴验证通过: 高度', Math.round(scaledContentHeight), '/', Math.round(maxAllowedHeight));
      }
      
      // 5.3 最终安全范围限制
      const originalFitZoom = fitZoom;
      fitZoom = Math.max(0.35, Math.min(fitZoom, 1.2)); // 稍微提高最小值到35%
      
      if (originalFitZoom !== fitZoom) {
        console.log('🔒 安全范围调整: 从', Math.round(originalFitZoom * 100) + '%', '到', Math.round(fitZoom * 100) + '%');
      }
      
      console.log('🎯 最终缩放比例:', fitZoom, '(' + Math.round(fitZoom * 100) + '%)');
      console.log('🎯 预期效果: 时间轴将占用画布宽度的', Math.round((contentWidth * fitZoom) / containerWidth * 100) + '%');
      console.log('🎯 这应该解决25%过小缩放的问题！');
      
      // 6. 改进的居中计算 - 更精确的时间轴几何中心
      const containerCenterX = containerWidth / 2;
      const containerCenterY = containerHeight / 2;
      
      // 6.1 计算时间轴实际内容的几何中心
      const timelineContentCenterX = (minX + maxX) / 2;
      const timelineContentCenterY = (minY + maxY) / 2;
      
      console.log('中心点计算:', {
        containerCenter: { x: containerCenterX, y: containerCenterY },
        timelineCenter: { x: timelineContentCenterX, y: timelineContentCenterY }
      });
      
      // 7. 虚拟画布到实际显示的比例
      const virtualScaleX = containerWidth / 5000;  // 虚拟画布宽度5000
      const virtualScaleY = containerHeight / 3000; // 虚拟画布高度3000
      
      console.log('虚拟坐标缩放比例:', { virtualScaleX, virtualScaleY });
      
      // 8. 精确的偏移计算
      const newPanOffset = {
        x: containerCenterX - timelineContentCenterX * virtualScaleX,
        y: containerCenterY - timelineContentCenterY * virtualScaleY
      };
      
      console.log('偏移计算详情:', {
        'X轴': `${containerCenterX} - ${timelineContentCenterX} * ${virtualScaleX} = ${newPanOffset.x}`,
        'Y轴': `${containerCenterY} - ${timelineContentCenterY} * ${virtualScaleY} = ${newPanOffset.y}`
      });
      
      console.log('设置新的视图状态:', { 
        fitZoom, 
        fitZoomPercentage: Math.round(fitZoom * 100) + '%',
        newPanOffset 
      });
      
      setZoom(fitZoom);
      setPanOffset(newPanOffset);
      
    } catch (error) {
      console.error('适合视图操作出错:', error);
      // 出错时重置为默认状态
      setZoom(1);
      setPanOffset({ x: 0, y: 0 });
    }
  };

  // 计算时间轴节点的位置
  const calculateNodePositions = useCallback(() => {
    if (nodes.length === 0) return [];
    
    const sortedNodes = [...nodes].sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
    const positions = [];
    
    // 🔧 优化虚拟画布参数 - 更好地处理大量节点
    const virtualCanvasWidth = 5000;  // 虚拟画布宽度
    const virtualCanvasHeight = 3000; // 虚拟画布高度
    const centerY = virtualCanvasHeight / 2;
    const startX = 300;  // 减少起始边距，腾出更多空间
    const endX = virtualCanvasWidth - 300;  // 减少结束边距
    const availableWidth = endX - startX;
    const nodeCardWidth = 160;  // 稍微减少卡片宽度预期
    const minNodeDistance = Math.max(nodeCardWidth, 120);  // 最小间距确保可读性
    const maxNodeDistance = 400; // 增加最大间距，让时间跨度更直观
    
    if (sortedNodes.length === 1) {
      positions.push({
        ...sortedNodes[0],
        x: startX + availableWidth / 2,
        y: centerY,
        isFocused: sortedNodes[0].id === focusedEventId,
        isSelected: sortedNodes[0].id === selectedNode?.id
      });
      return positions;
    }
    
    // 防重叠的位置分配算法
    const firstDate = new Date(sortedNodes[0].due_date);
    const lastDate = new Date(sortedNodes[sortedNodes.length - 1].due_date);
    const totalTimeDiff = lastDate - firstDate;
    
    let currentX = startX;
    
    sortedNodes.forEach((node, index) => {
      const nodeDate = new Date(node.due_date);
      let x;
      
      if (index === 0) {
        x = startX;
      } else {
        // 计算基于时间的期望位置
        let desiredDistance;
        
        if (totalTimeDiff === 0) {
          // 所有节点同一天，使用最小间距
          desiredDistance = minNodeDistance;
        } else {
          const prevDate = new Date(sortedNodes[index - 1].due_date);
          const timeDiffFromPrev = nodeDate - prevDate;
          const daysDiff = timeDiffFromPrev / (1000 * 60 * 60 * 24);
          
          // 根据天数差异计算距离
          if (daysDiff <= 1) {
            desiredDistance = minNodeDistance;
          } else if (daysDiff >= 30) {
            desiredDistance = maxNodeDistance;
          } else {
            // 1-30天之间线性插值
            desiredDistance = minNodeDistance + (maxNodeDistance - minNodeDistance) * (daysDiff - 1) / 29;
          }
        }
        
        // 确保不重叠，至少保持最小间距
        const proposedX = currentX + desiredDistance;
        x = Math.max(proposedX, currentX + minNodeDistance);
        
        // 🔧 改进边界处理 - 确保所有节点都能显示
        const remainingNodes = sortedNodes.length - index;
        const minSpaceNeeded = remainingNodes * minNodeDistance * 0.7; // 允许更多压缩
        
        if (x + minSpaceNeeded > endX) {
          // 如果剩余空间不够，智能压缩间距
          const remainingSpace = endX - currentX;
          const adaptiveDistance = remainingSpace / remainingNodes;
          
          // 确保最小可读间距，但允许适度压缩
          const finalDistance = Math.max(adaptiveDistance, minNodeDistance * 0.6);
          x = currentX + finalDistance;
          
          // 如果仍然超出，强制等间距分布
          if (x > endX) {
            const totalRemainingSpace = endX - startX;
            const equalSpacing = totalRemainingSpace / sortedNodes.length;
            x = startX + index * equalSpacing;
          }
        }
      }
      
      currentX = x;
      
      // 🔧 优化Y位置分配 - 减少视觉混乱，增加可读性
      // 使用更智能的Y位置分配策略
      let y;
      const yOffset = 120; // 增加垂直间距
      
      if (sortedNodes.length <= 6) {
        // 少量节点：简单交替
        y = centerY + (index % 2 === 0 ? -yOffset : yOffset);
      } else {
        // 大量节点：使用3层布局，更好地分散节点
        const layerIndex = index % 3;
        if (layerIndex === 0) {
          y = centerY - yOffset;     // 上层
        } else if (layerIndex === 1) {
          y = centerY + yOffset;     // 下层
        } else {
          y = centerY - yOffset * 0.3; // 中上层，稍微偏上
        }
      }
      
      positions.push({
        ...node,
        x,
        y,
        isFocused: node.id === focusedEventId,
        isSelected: node.id === selectedNode?.id
      });
    });
    
    return positions;
  }, [nodes, focusedEventId, selectedNode]);

  // 使用useMemo缓存节点位置计算，避免每次渲染都重新计算
  const nodePositions = useMemo(() => {
    return calculateNodePositions();
  }, [nodes, focusedEventId, selectedNode]);

  const handleCanvasClick = (e) => {
    // 防止与双击事件冲突，添加延迟处理
    setTimeout(() => {
      const rect = canvasRef.current.getBoundingClientRect();
      // 转换为虚拟画布坐标
      const containerWidth = containerRef.current?.clientWidth || 1200;
      const containerHeight = containerRef.current?.clientHeight || 800;
      const virtualX = ((e.clientX - rect.left - panOffset.x) / zoom) * (5000 / containerWidth);
      const virtualY = ((e.clientY - rect.top - panOffset.y) / zoom) * (3000 / containerHeight);
      const x = virtualX;
      const y = virtualY;
      
      // 检查是否点击了节点
      const clickedNode = nodePositions.find(node => {
        const distance = Math.sqrt(Math.pow(x - node.x, 2) + Math.pow(y - node.y, 2));
        return distance < 30;
      });
      
      if (clickedNode) {
        // 阅读模式或编辑模式下的选择工具都可以选择节点
        if (mode === 'read' || (mode === 'edit' && tool === 'select')) {
          setSelectedNode(clickedNode);
        }
      } else {
        // 点击空白处取消选择
        setSelectedNode(null);
        
        if (mode === 'edit' && tool === 'select') {
          // 点击时间轴添加新事件（使用虚拟画布坐标）
          const virtualCenterY = 1500; // 虚拟画布中心Y位置
          if (Math.abs(y - virtualCenterY) < 50) {
            handleAddNodeAtPosition(x);
          }
        }
      }
    }, 10); // 短暂延迟避免与双击冲突
  };

  const handleCanvasDoubleClick = (e) => {
    e.preventDefault(); // 阻止默认行为
    e.stopPropagation(); // 阻止事件冒泡
    
    const rect = canvasRef.current.getBoundingClientRect();
    // 转换为虚拟画布坐标
    const containerWidth = containerRef.current?.clientWidth || 1200;
    const containerHeight = containerRef.current?.clientHeight || 800;
    const virtualX = ((e.clientX - rect.left - panOffset.x) / zoom) * (5000 / containerWidth);
    const virtualY = ((e.clientY - rect.top - panOffset.y) / zoom) * (3000 / containerHeight);
    const x = virtualX;
    const y = virtualY;
    
    // 检查是否双击了节点
    const clickedNode = nodePositions.find(node => {
      const distance = Math.sqrt(Math.pow(x - node.x, 2) + Math.pow(y - node.y, 2));
      return distance < 30;
    });
    
    if (clickedNode) {
      // 双击节点始终进入编辑模式，无论当前是什么模式
      setEditingNode(clickedNode);
      setShowNodeModal(true);
      // 清除选择状态，避免冲突
      setSelectedNode(null);
    }
  };

  const handleAddNodeAtPosition = (x) => {
    // 根据X位置估算时间（使用虚拟画布坐标）
    const virtualCanvasWidth = 5000;
    const startX = 400;  // 与节点计算保持一致
    const endX = virtualCanvasWidth - 400;
    
    if (nodePositions.length === 0) {
      // 如果没有节点，创建在当前时间
      setEditingNode({
        case_id: caseId,
        name: '',
        description: '',
        due_date: new Date().toISOString(),
        is_hard_deadline: false,
        status: 'pending'
      });
    } else {
      // 根据位置插入
      const ratio = (x - startX) / (endX - startX);
      const sortedNodes = [...nodePositions].sort((a, b) => a.x - b.x);
      const firstDate = new Date(sortedNodes[0].due_date);
      const lastDate = new Date(sortedNodes[sortedNodes.length - 1].due_date);
      const totalTime = lastDate - firstDate;
      
      const estimatedDate = new Date(firstDate.getTime() + totalTime * ratio);
      
      setEditingNode({
        case_id: caseId,
        name: '',
        description: '',
        due_date: estimatedDate.toISOString(),
        is_hard_deadline: false,
        status: 'pending'
      });
    }
    
    setShowNodeModal(true);
  };

  const handleMouseDown = (e) => {
    // 中键、拖动工具或Space键按下时开始拖动
    if (e.button === 1 || tool === 'drag' || isSpacePressed) {
      e.preventDefault();
      setIsPanning(true);
      setLastPanPoint({ x: e.clientX, y: e.clientY });
      
      // 🔧 拖动开始时禁用CSS transition以提高性能
      disableCanvasTransition();
      
      if (e.button === 1) {
        setIsMiddleMouseDown(true);
      }
    }
  };

  const handleMouseMove = (e) => {
    // 拖动工具模式、中键按下或Space键按下时进行拖动
    if (isPanning && (tool === 'drag' || isMiddleMouseDown || isSpacePressed)) {
      try {
        const deltaX = e.clientX - lastPanPoint.x;
        const deltaY = e.clientY - lastPanPoint.y;
        
        // 检查delta值是否有效
        if (isFinite(deltaX) && isFinite(deltaY)) {
          // 使用RAF节流更新
          updatePanOffsetThrottled(deltaX, deltaY);
        }
        
        setLastPanPoint({ x: e.clientX, y: e.clientY });
      } catch (error) {
        console.error('鼠标移动处理错误:', error);
        // 重置拖动状态
        setIsPanning(false);
      }
    }
  };

  const handleMouseUp = (e) => {
    setIsPanning(false);
    
    // 🔧 拖动结束时恢复CSS transition
    enableCanvasTransition();
    
    if (e.button === 1) { // 中键释放
      setIsMiddleMouseDown(false);
    }
  };

  // 处理触控板手势和鼠标滚轮
  const handleWheel = useCallback((e) => {
    // 只在需要时调用preventDefault，避免passive listener警告
    if (e.cancelable) {
      e.preventDefault();
    }
    
    try {
      // 检测手势类型
      const isPinchGesture = e.ctrlKey; // 浏览器标准：双指缩放时 ctrlKey 为 true
      const isTouchpadDevice = e.deltaMode === 0; // deltaMode 0 表示像素级精度（触控板）
      const isMouseWheel = e.deltaMode === 1; // deltaMode 1 表示行级滚动（鼠标滚轮）
      
      // 移除过多的调试日志，手势功能已确认正常工作
      
      if (isPinchGesture) {
        // 双指缩放操作 (Pinch to Zoom)
        const zoomFactor = e.deltaY > 0 ? 0.95 : 1.05; // 平滑缩放
        setZoom(prev => Math.max(0.1, Math.min(3, prev * zoomFactor)));
        
      } else if (isTouchpadDevice && !e.shiftKey) {
        // 触控板双指滑动操作 (Pan) - 针对横向时间轴优化
        const sensitivity = 1.2; // 触控板灵敏度调节（适中的敏感度）
        
        // 验证delta值有效性
        if (isFinite(e.deltaX) && isFinite(e.deltaY)) {
          // 🔧 横向时间轴优化：主要使用垂直滚动来控制水平移动
          // 垂直滚动 (deltaY) 转换为水平拖动，这样符合用户直觉
          const deltaX = -e.deltaY * sensitivity;  // 垂直滚动控制水平移动
          const deltaY = -e.deltaX * sensitivity;  // 水平滚动控制垂直微调
          
          // 使用RAF节流更新
          updatePanOffsetThrottled(deltaX, deltaY * 0.3); // 减少垂直移动的敏感度
        }
        
      } else if (e.shiftKey) {
        // 按住Shift键时强制拖动（兼容传统操作）- 也优化为横向时间轴
        
        // 验证delta值有效性
        if (isFinite(e.deltaX) && isFinite(e.deltaY)) {
          // 🔧 Shift+滚轮也使用横向时间轴逻辑
          const deltaX = -e.deltaY * 2;  // 垂直滚动控制水平移动
          const deltaY = -e.deltaX * 2;  // 水平滚动控制垂直微调
          
          // 使用RAF节流更新
          updatePanOffsetThrottled(deltaX, deltaY * 0.3); // 减少垂直移动敏感度
        }
        
      } else {
        // 鼠标滚轮或其他设备的缩放操作
        const zoomStep = 0.1;
        const delta = e.deltaY > 0 ? -zoomStep : zoomStep;
        setZoom(prev => Math.max(0.1, Math.min(3, prev + delta)));
      }
    } catch (error) {
      console.error('滚轮事件处理错误:', error);
    }
  }, [updatePanOffsetThrottled]);

  // 计算两点间距离
  const getTouchDistance = (touch1, touch2) => {
    const dx = touch1.clientX - touch2.clientX;
    const dy = touch1.clientY - touch2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  // 计算两点中心
  const getTouchCenter = (touch1, touch2) => {
    return {
      x: (touch1.clientX + touch2.clientX) / 2,
      y: (touch1.clientY + touch2.clientY) / 2
    };
  };

  // 处理触摸开始
  const handleTouchStart = useCallback((e) => {
    if (e.touches.length === 2) {
      if (e.cancelable) {
        e.preventDefault();
      }
      const distance = getTouchDistance(e.touches[0], e.touches[1]);
      const center = getTouchCenter(e.touches[0], e.touches[1]);
      setLastTouchDistance(distance);
      setLastTouchCenter(center);
    }
  }, []);

  // 处理触摸移动
  const handleTouchMove = useCallback((e) => {
    if (e.touches.length === 2 && lastTouchDistance && lastTouchCenter) {
      if (e.cancelable) {
        e.preventDefault();
      }
      
      try {
        const currentDistance = getTouchDistance(e.touches[0], e.touches[1]);
        const currentCenter = getTouchCenter(e.touches[0], e.touches[1]);
        
        // 缩放检测 - 优先处理缩放
        const distanceRatio = currentDistance / lastTouchDistance;
        const scaleChange = Math.abs(distanceRatio - 1);
        
        if (scaleChange > 0.02) { // 距离变化超过2%才认为是缩放
          // 使用平滑的缩放因子，避免跳跃
          const smoothZoomFactor = 1 + (distanceRatio - 1) * 0.5;
          setZoom(prev => Math.max(0.1, Math.min(3, prev * smoothZoomFactor)));
        } else {
          // 只有在不是缩放操作时才处理拖动
          const deltaX = currentCenter.x - lastTouchCenter.x;
          const deltaY = currentCenter.y - lastTouchCenter.y;
          const moveDistance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
          
          if (moveDistance > 3) { // 移动超过3px才认为是拖动
            // 使用RAF节流更新
            updatePanOffsetThrottled(deltaX, deltaY);
          }
        }
        
        setLastTouchDistance(currentDistance);
        setLastTouchCenter(currentCenter);
      } catch (error) {
        console.error('触摸移动处理错误:', error);
        // 重置触摸状态
        setLastTouchDistance(null);
        setLastTouchCenter(null);
      }
    }
  }, [lastTouchDistance, lastTouchCenter, updatePanOffsetThrottled]);

  // 处理触摸结束
  const handleTouchEnd = useCallback((e) => {
    if (e.touches.length < 2) {
      setLastTouchDistance(null);
      setLastTouchCenter(null);
    }
  }, []);

  // 设置非被动事件监听器（确保函数引用更新）
  useEffect(() => {
    // 添加短暂延迟确保容器DOM已完全初始化
    const timer = setTimeout(() => {
      const container = containerRef.current;
      
      if (container) {
        // 添加事件监听器，明确设置为非被动
        container.addEventListener('wheel', handleWheel, { passive: false });
        container.addEventListener('touchstart', handleTouchStart, { passive: false });
        container.addEventListener('touchmove', handleTouchMove, { passive: false });
        container.addEventListener('touchend', handleTouchEnd, { passive: false });
      }
    }, 50); // 50ms延迟确保DOM就绪
    
    return () => {
      clearTimeout(timer);
      const container = containerRef.current;
      if (container) {
        // 移除事件监听器
        container.removeEventListener('wheel', handleWheel);
        container.removeEventListener('touchstart', handleTouchStart);
        container.removeEventListener('touchmove', handleTouchMove);
        container.removeEventListener('touchend', handleTouchEnd);
      }
    };
  }, [handleWheel, handleTouchStart, handleTouchMove, handleTouchEnd]); // 添加函数依赖确保引用更新

  const handleNodeSave = async (nodeData) => {
    try {
      if (editingNode.id) {
        await TimelineService.updateTimelineNode(editingNode.id, nodeData);
      } else {
        await TimelineService.createTimelineNode(nodeData);
      }
      await loadData();
      setShowNodeModal(false);
      setEditingNode(null);
    } catch (error) {
      console.error('保存节点失败:', error);
    }
  };

  const handleNodeDelete = async (nodeId) => {
    if (window.confirm('确定要删除这个事件吗？')) {
      try {
        await TimelineService.deleteTimelineNode(nodeId);
        await loadData();
        setShowNodeModal(false);
        setEditingNode(null);
      } catch (error) {
        console.error('删除节点失败:', error);
      }
    }
  };

  if (loading) {
    return (
      <div className="canvas-timeline-loading">
        <div className="loading-spinner"></div>
        <p>加载时间轴...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="canvas-timeline-error">
        <h3>加载失败</h3>
        <p>{error}</p>
        <button onClick={loadData} className="btn btn-primary">重试</button>
      </div>
    );
  }

  return (
    <div className="canvas-timeline-editor" ref={containerRef}>
      {/* 头部控制栏 */}
      <div className="timeline-header">
        <div className="header-left">
          <button className="exit-btn" onClick={() => navigate(-1)}>
            ← 退出
          </button>
          <h2 className="case-title">{caseData?.case_name}</h2>
        </div>
        
        <div className="header-right">
          {showSearch ? (
            <div className="search-container">
              <input
                type="text"
                placeholder="搜索事件..."
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
                onBlur={() => setTimeout(() => setShowSearch(false), 200)}
                autoFocus
                className="search-input"
              />
            </div>
          ) : (
            <button 
              className="search-btn"
              onClick={() => setShowSearch(true)}
            >
              🔍
            </button>
          )}
          <div className="shortcut-hint">
            <small>拖动: 中键/上下滑动/Space | 缩放: 双指捏合/滚轮</small>
          </div>
          <button 
            className={`mode-toggle ${mode}`}
            onClick={toggleMode}
          >
            {mode === 'read' ? '📖 阅读模式' : '✏️ 编辑模式'}
          </button>
        </div>
      </div>

      {/* 左侧工具栏 */}
      {mode === 'edit' && (
        <div className="left-toolbar">
          <div className="tool-group">
            <button 
              className="tool-btn"
              onClick={() => {
                setEditingNode({
                  case_id: caseId,
                  name: '',
                  description: '',
                  due_date: new Date().toISOString(),
                  is_hard_deadline: false,
                  status: 'pending'
                });
                setShowNodeModal(true);
              }}
              title="添加事件"
            >
              ➕
            </button>
          </div>
          
          <div className="tool-group">
            <button 
              className={`tool-btn ${tool === 'text' ? 'active' : ''}`}
              onClick={() => {
                handleToolChange('text');
                alert('文本标注功能开发中...');
              }}
              title="文本标注"
            >
              📝
            </button>
            <button 
              className={`tool-btn ${tool === 'arrow' ? 'active' : ''}`}
              onClick={() => {
                handleToolChange('arrow');
                alert('箭头标注功能开发中...');
              }}
              title="箭头标注"
            >
              →
            </button>
            <button 
              className={`tool-btn ${tool === 'pen' ? 'active' : ''}`}
              onClick={() => {
                handleToolChange('pen');
                alert('画笔功能开发中...');
              }}
              title="画笔"
            >
              🖊️
            </button>
          </div>
        </div>
      )}

      {/* 主画布区域 */}
      <div 
        ref={containerRef}
        className="canvas-container"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onContextMenu={(e) => e.preventDefault()} // 禁用右键菜单避免中键干扰
        data-canvas-container="true" // 添加标识便于调试
      >
        <svg
          ref={canvasRef}
          className="timeline-canvas"
          viewBox="0 0 5000 3000"
          preserveAspectRatio="xMidYMid meet"
          onClick={handleCanvasClick}
          onDoubleClick={handleCanvasDoubleClick}
          style={{
            transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
            cursor: (tool === 'drag' || isMiddleMouseDown || isSpacePressed) ? 
              (isPanning ? 'grabbing' : 'grab') : 'default'
          }}
        >
          {/* 时间轴主线 */}
          {nodePositions.length > 0 && (
            <TimelineAxis 
              nodes={nodePositions} 
              virtualCanvasWidth={5000}
              virtualCanvasHeight={3000}
            />
          )}
          
          {/* 时间轴节点 */}
          {nodePositions.map((node, index) => (
            <TimelineNode
              key={node.id}
              node={node}
              index={index}
              mode={mode}
              isFocused={node.isFocused}
              isSelected={node.isSelected}
              isSearchMatch={searchTerm && node.name.toLowerCase().includes(searchTerm.toLowerCase())}
            />
          ))}
        </svg>
      </div>

      {/* 右下角控制器 */}
      <div className="bottom-right-controls">
        <div className="zoom-controls">
          <button onClick={handleZoomOut}>−</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button onClick={handleZoomIn}>+</button>
        </div>
        
        <div className="view-controls">
          <button 
            className={tool === 'drag' ? 'active' : ''}
            onClick={() => handleToolChange('drag')}
            title="拖动模式"
          >
            ✋
          </button>
          <button 
            className={tool === 'select' ? 'active' : ''}
            onClick={() => handleToolChange('select')}
            title="选择模式"
          >
            🖱️
          </button>
          <button 
            onClick={() => handleFocusNode(selectedNode)}
            disabled={!selectedNode}
            title="聚焦到选中节点"
            className={!selectedNode ? 'disabled' : ''}
          >
            🎯
          </button>
          <button 
            onClick={handleFitToView}
            title="适合画布显示整个时间轴"
            className="fit-to-view-btn"
          >
            📐
          </button>
        </div>
      </div>

      {/* 底部滚动条 */}
      <TimelineScrollbar 
        containerRef={containerRef}
        nodePositions={nodePositions}
        panOffset={panOffset}
        setPanOffset={setPanOffset}
        zoom={zoom}
      />

      {/* 节点编辑模态框 */}
      {showNodeModal && editingNode && (
        <NodeEditModal
          node={editingNode}
          isOpen={showNodeModal}
          isTemplate={false}
          onSave={handleNodeSave}
          onDelete={editingNode.id ? () => handleNodeDelete(editingNode.id) : null}
          onClose={() => {
            setShowNodeModal(false);
            setEditingNode(null);
          }}
        />
      )}
    </div>
  );
};

// 底部时间轴滚动条组件
const TimelineScrollbar = ({ containerRef, nodePositions, panOffset, setPanOffset, zoom }) => {
  const [isDragging, setIsDragging] = useState(false);
  const scrollbarRef = useRef(null);
  
  // 计算时间轴的内容范围
  const getContentBounds = useCallback(() => {
    if (nodePositions.length === 0) {
      return { minX: -1000, maxX: 1000, totalWidth: 2000 };
    }
    
    const nodeXPositions = nodePositions.map(n => n.x).filter(x => isFinite(x));
    const minX = Math.min(...nodeXPositions) - 500; // 添加边距
    const maxX = Math.max(...nodeXPositions) + 500;
    const totalWidth = maxX - minX;
    
    return { minX, maxX, totalWidth };
  }, [nodePositions]);
  
  // 获取当前视图信息
  const getViewInfo = useCallback(() => {
    const containerWidth = containerRef.current?.clientWidth || 1200;
    const containerHeight = containerRef.current?.clientHeight || 800;
    const virtualScaleX = containerWidth / 5000;  // 虚拟画布宽度5000
    const { minX, maxX, totalWidth } = getContentBounds();
    
    // 计算当前视图在内容中的位置
    const viewLeft = (-panOffset.x / virtualScaleX - minX) / totalWidth;
    const viewWidth = (containerWidth / virtualScaleX) / totalWidth / zoom;
    
    return {
      viewLeft: Math.max(0, Math.min(1 - viewWidth, viewLeft)),
      viewWidth: Math.min(1, viewWidth),
      containerWidth,
      virtualScaleX,
      contentBounds: { minX, maxX, totalWidth }
    };
  }, [containerRef, panOffset, zoom, getContentBounds]);
  
  // 处理滚动条拖动
  const handleScrollbarMouseDown = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
    
    const handleMouseMove = (e) => {
      if (!scrollbarRef.current) return;
      
      const rect = scrollbarRef.current.getBoundingClientRect();
      const clickRatio = (e.clientX - rect.left) / rect.width;
      const { containerWidth, virtualScaleX, contentBounds } = getViewInfo();
      
      // 计算新的pan offset
      const newViewLeft = Math.max(0, Math.min(1 - getViewInfo().viewWidth, clickRatio));
      const newContentX = contentBounds.minX + newViewLeft * contentBounds.totalWidth;
      const newPanOffsetX = -newContentX * virtualScaleX;
      
      setPanOffset(prev => ({ ...prev, x: newPanOffsetX }));
    };
    
    const handleMouseUp = () => {
      setIsDragging(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    
    // 立即处理第一次点击
    handleMouseMove(e);
  }, [getViewInfo, setPanOffset]);
  
  const viewInfo = getViewInfo();
  
  // 如果视图宽度覆盖了整个内容，不显示滚动条
  if (viewInfo.viewWidth >= 0.99) {
    return null;
  }
  
  return (
    <div className="timeline-scrollbar-container">
      <div className="timeline-scrollbar-track" ref={scrollbarRef} onMouseDown={handleScrollbarMouseDown}>
        <div className="timeline-scrollbar-content-indicator" />
        <div 
          className={`timeline-scrollbar-thumb ${isDragging ? 'dragging' : ''}`}
          style={{
            left: `${viewInfo.viewLeft * 100}%`,
            width: `${viewInfo.viewWidth * 100}%`
          }}
        />
      </div>
      <div className="timeline-scrollbar-info">
        <small>时间轴导航 • 拖拽滚动条或使用触摸板上下滑动</small>
      </div>
    </div>
  );
};

// 时间轴主线组件
const TimelineAxis = ({ nodes, virtualCanvasWidth, virtualCanvasHeight }) => {
  if (nodes.length === 0) return null;
  
  const centerY = virtualCanvasHeight / 2;
  const startX = 300;  // 与节点计算保持一致的边距
  const endX = virtualCanvasWidth - 300;
  
  return (
    <g className="timeline-axis">
      {/* 主轴线 */}
      <line
        x1={startX}
        y1={centerY}
        x2={endX}
        y2={centerY}
        stroke="#3498db"
        strokeWidth="3"
        className="main-axis"
      />
      
      {/* 节点间连接线 */}
      {nodes.map((node, index) => {
        if (index === nodes.length - 1) return null;
        
        const nextNode = nodes[index + 1];
        const timeDiff = new Date(nextNode.due_date) - new Date(node.due_date);
        const isLongGap = timeDiff > 30 * 24 * 60 * 60 * 1000; // 30天
        
        return (
          <line
            key={`connector-${index}`}
            x1={node.x}
            y1={centerY}
            x2={nextNode.x}
            y2={centerY}
            stroke="#bdc3c7"
            strokeWidth="2"
            strokeDasharray={isLongGap ? "5,5" : "none"}
            className="node-connector"
          />
        );
      })}
    </g>
  );
};

// 时间轴节点组件
const TimelineNode = ({ node, index, mode, isFocused, isSelected, isSearchMatch }) => {
  const getNodeColor = () => {
    if (node.status === 'completed') return '#27ae60';
    if (new Date(node.due_date) < new Date()) return '#e74c3c';
    if (node.is_hard_deadline) return '#f39c12';
    return '#3498db';
  };

  const getStrokeColor = () => {
    if (isFocused) return '#f39c12';
    if (isSelected) return '#9b59b6';
    if (isSearchMatch) return '#e74c3c';
    return 'white';
  };

  const getStrokeWidth = () => {
    if (isFocused) return 4;
    if (isSelected || isSearchMatch) return 3;
    return 2;
  };

  const getRadius = () => {
    if (isFocused) return 25;
    if (isSelected || isSearchMatch) return 22;
    return 20;
  };

  // 动态计算文本显示和卡片尺寸
  const getTextAndCardDimensions = () => {
    const nodeName = node.name || '';
    const nodeDate = new Date(node.due_date).toLocaleDateString();
    
    // 估算文本宽度（中文字符约12px，英文字符约7px）
    const estimateTextWidth = (text, fontSize = 12) => {
      let width = 0;
      for (let char of text) {
        if (/[\u4e00-\u9fa5]/.test(char)) {
          // 中文字符
          width += fontSize;
        } else {
          // 英文字符和数字
          width += fontSize * 0.6;
        }
      }
      return width;
    };

    const nameWidth = estimateTextWidth(nodeName, 12);
    const dateWidth = estimateTextWidth(nodeDate, 10);
    const maxContentWidth = Math.max(nameWidth, dateWidth);
    
    // 🔧 改进卡片尺寸计算 - 更好地适应内容
    const cardWidth = Math.min(Math.max(maxContentWidth + 24, 140), 280); // 增加最小和最大宽度
    
    // 🔧 改进文本截断逻辑 - 更精确的字符宽度计算
    let displayName = nodeName;
    const availableTextWidth = cardWidth - 24; // 减去padding
    const estimatedDisplayWidth = estimateTextWidth(nodeName, 12);
    
    if (estimatedDisplayWidth > availableTextWidth) {
      // 二分法找到最佳截断点
      let left = 0, right = nodeName.length;
      let bestFit = '';
      
      while (left <= right) {
        const mid = Math.floor((left + right) / 2);
        const testString = nodeName.substring(0, mid) + '...';
        const testWidth = estimateTextWidth(testString, 12);
        
        if (testWidth <= availableTextWidth) {
          bestFit = testString;
          left = mid + 1;
        } else {
          right = mid - 1;
        }
      }
      
      displayName = bestFit || nodeName.substring(0, 1) + '...';
    }
    
    return {
      cardWidth,
      displayName,
      cardHeight: 50 // 稍微增加高度以容纳更多内容
    };
  };

  const { cardWidth, displayName, cardHeight } = getTextAndCardDimensions();
  const centerY = 1500; // 虚拟画布的主轴Y位置（3000/2）

  return (
    <g className={`timeline-node ${isFocused ? 'focused' : ''} ${isSelected ? 'selected' : ''} ${isSearchMatch ? 'search-match' : ''}`}>
      {/* 连接线到主轴 */}
      <line
        x1={node.x}
        y1={node.y}
        x2={node.x}
        y2={centerY}
        stroke="#bdc3c7"
        strokeWidth="2"
        className="axis-connector"
      />
      
      {/* 选中状态的外圈 */}
      {(isSelected || isSearchMatch) && (
        <circle
          cx={node.x}
          cy={node.y}
          r={getRadius() + 5}
          fill="none"
          stroke={isSearchMatch ? '#e74c3c' : '#9b59b6'}
          strokeWidth="2"
          strokeDasharray="5,5"
          className="selection-ring"
        />
      )}
      
      {/* 节点圆圈 */}
      <circle
        cx={node.x}
        cy={node.y}
        r={getRadius()}
        fill={getNodeColor()}
        stroke={getStrokeColor()}
        strokeWidth={getStrokeWidth()}
        className="node-circle"
        style={{ 
          filter: isFocused ? 'drop-shadow(0 0 10px rgba(243, 156, 18, 0.6))' : 
                  isSelected ? 'drop-shadow(0 0 8px rgba(155, 89, 182, 0.6))' :
                  isSearchMatch ? 'drop-shadow(0 0 8px rgba(231, 76, 60, 0.6))' : 'none'
        }}
      />
      
      {/* 节点序号或状态图标 */}
      <text
        x={node.x}
        y={node.y + 5}
        textAnchor="middle"
        fill="white"
        fontSize="12"
        fontWeight="bold"
        className="node-text"
      >
        {node.status === 'completed' ? '✓' : index + 1}
      </text>
      
      {/* 节点信息卡片 */}
      <g className="node-info">
        <rect
          x={node.x - cardWidth / 2}
          y={node.y + (node.y < centerY ? 35 : -cardHeight - 10)}
          width={cardWidth}
          height={cardHeight}
          rx="8"
          fill="white"
          stroke={isSelected ? '#9b59b6' : isSearchMatch ? '#e74c3c' : '#e0e6ed'}
          strokeWidth={isSelected || isSearchMatch ? 2 : 1}
          className="info-card"
        />
        
        <text
          x={node.x}
          y={node.y + (node.y < centerY ? 55 : -cardHeight + 15)}
          textAnchor="middle"
          fontSize="12"
          fontWeight="600"
          fill="#2c3e50"
          className="node-name"
        >
          {displayName}
        </text>
        
        <text
          x={node.x}
          y={node.y + (node.y < centerY ? 72 : -cardHeight + 32)}
          textAnchor="middle"
          fontSize="10"
          fill="#7f8c8d"
          className="node-date"
        >
          {new Date(node.due_date).toLocaleDateString()}
        </text>
      </g>
    </g>
  );
};

export default CanvasTimelineEditor;