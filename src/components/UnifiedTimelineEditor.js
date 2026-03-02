import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import NodeEditModal from './NodeEditModal';
import './UnifiedTimelineEditor.css';

const UnifiedTimelineEditor = ({ 
  mode = 'case', // 'template' | 'case'
  initialData = null,
  caseData = null, // 案件数据，包含开始日期等信息
  caseId = null,
  isOpen = true, 
  onClose = () => {}, 
  onSave = () => {} 
}) => {
  const timelineRef = useRef(null);
  const [nodes, setNodes] = useState([]);
  const [selectedNode, setSelectedNode] = useState(null);
  const [showNodeModal, setShowNodeModal] = useState(false);
  const [editingNode, setEditingNode] = useState(null);
  const [timelineScale, setTimelineScale] = useState(1);
  const [timelineOffset, setTimelineOffset] = useState(150); // 🔧 初始偏移确保"今天"节点完全可见
  const [viewMode, setViewMode] = useState('month'); // day, week, month, year
  const [baseDate] = useState(new Date());
  const [isDirty, setIsDirty] = useState(false);
  const [draggedNode, setDraggedNode] = useState(null);
  const [focusedEventId, setFocusedEventId] = useState(null);

  // 🔧 统一的日期处理工具函数
  const createLocalDate = useCallback((dateInput) => {
    if (!dateInput) return null;
    if (typeof dateInput === 'string' && !dateInput.includes('T')) {
      // 如果是 "YYYY-MM-DD" 格式，添加本地时间
      return new Date(dateInput + 'T00:00:00');
    }
    return new Date(dateInput);
  }, []);

  const formatLocalDateForInput = useCallback((date) => {
    if (!date) return '';
    const d = createLocalDate(date);
    return d.toISOString().split('T')[0];
  }, [createLocalDate]);

  // 🔧 获取案件开始日期
  const getCaseStartDate = useCallback(() => {
    if (mode === 'template') return baseDate;
    
    // 案件模式：优先使用案件的开始日期
    if (caseData?.case_start_date) {
      return new Date(caseData.case_start_date);
    } else if (caseData?.created_at) {
      return new Date(caseData.created_at);
    } else {
      // 如果没有案件数据，使用当前日期
      console.warn('案件开始日期未找到，使用当前日期');
      return new Date();
    }
  }, [mode, caseData, baseDate]);

  // 初始化数据
  useEffect(() => {
    console.log('🔍 UnifiedTimelineEditor 数据初始化:', {
      mode,
      isOpen,
      initialDataLength: initialData?.length || 0,
      caseData: caseData ? {
        id: caseData.id,
        case_name: caseData.case_name,
        case_start_date: caseData.case_start_date,
        created_at: caseData.created_at
      } : null,
      hasInitialData: !!initialData
    });

    if (initialData && isOpen) {
      let processedNodes = [];
      
      if (mode === 'template') {
        // 模板模式：使用days_from_start
        const templateNodes = initialData.nodes_definition || initialData.nodes || [];
        processedNodes = templateNodes.map((node, index) => ({
          ...node,
          id: node.id || `node_${index}`,
          name: node.name || '',
          description: node.description || '',
          days_from_start: node.days_from_start || 0,
          is_hard_deadline: Boolean(node.is_hard_deadline),
          default_reminder_days: node.default_reminder_days || 1,
          order: node.order || (index + 1)
        }));
        processedNodes.sort((a, b) => a.order - b.order);
      } else {
        // 案件模式：使用due_date并转换为days_from_start
        const caseNodes = Array.isArray(initialData) ? initialData : [];
        const caseStartDate = getCaseStartDate();
        
        console.log('🔍 案件节点处理:', {
          caseNodesLength: caseNodes.length,
          caseStartDate: caseStartDate.toISOString(),
          sampleNode: caseNodes[0] ? {
            id: caseNodes[0].id,
            name: caseNodes[0].name,
            due_date: caseNodes[0].due_date,
            status: caseNodes[0].status
          } : null
        });
        
        processedNodes = caseNodes.map((node, index) => {
          // 🔧 修复日期处理 - 使用统一的日期工具函数
          const dueDate = createLocalDate(node.due_date);
          
          console.log('🔍 日期初始化处理:', {
            nodeId: node.id,
            nodeName: node.name,
            原始due_date: node.due_date,
            解析后的Date对象: dueDate,
            本地日期字符串: dueDate.toLocaleDateString('zh-CN')
          });
          
          const timeDiff = dueDate - caseStartDate;
          const daysFromStart = Math.round(timeDiff / (1000 * 60 * 60 * 24));
          
          return {
            ...node,
            id: node.id || `node_${index}`,
            name: node.name || '',
            description: node.description || '',
            days_from_start: daysFromStart,
            due_date: node.due_date,
            is_hard_deadline: Boolean(node.is_hard_deadline),
            status: node.status || 'pending',
            order: index + 1
          };
        });
        processedNodes.sort((a, b) => a.days_from_start - b.days_from_start);
      }
      
      console.log('🔍 处理后的节点:', {
        processedNodesLength: processedNodes.length,
        nodes: processedNodes.map(n => ({
          id: n.id,
          name: n.name,
          days_from_start: n.days_from_start,
          due_date: n.due_date,
          position: n.days_from_start * 6 // 月视图像素
        }))
      });
      
      // 🔧 增加关键调试信息
      if (processedNodes.length > 0) {
        console.log('🔍 节点位置计算示例:', {
          firstNode: processedNodes[0],
          calculatedPosition: calculateNodePosition ? calculateNodePosition(processedNodes[0].days_from_start) : '计算函数未准备',
          pixelsPerDay: 6, // 月视图默认值
          timelineScale: timelineScale
        });
      }
      
      setNodes(processedNodes);
      setIsDirty(false);
    } else if (isOpen) {
      console.log('🔍 没有初始数据或数据为空');
      setNodes([]);
    }
  }, [initialData, isOpen, mode, caseData, getCaseStartDate]);

  // 🔧 临时移除自动适合视图 - 避免循环依赖问题
  // 用户可手动点击"适合视图"按钮
  /*
  useEffect(() => {
    if (nodes.length > 0 && isOpen) {
      const timer = setTimeout(() => {
        handleFitToView();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [nodes.length, isOpen, handleFitToView]);
  */

  // 🔧 优化：更稳定的手势识别算法
  useEffect(() => {
    const handleWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        // 缩放功能
        e.preventDefault();
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        setTimelineScale(prev => Math.max(0.5, Math.min(calculateMaxSafeScale(), prev * delta)));
      } else {
        // 🔧 优化：更严格的手势检测阈值
        const deltaX = Math.abs(e.deltaX);
        const deltaY = Math.abs(e.deltaY);
        const horizontalThreshold = 8; // 水平手势需要更明显的偏移
        const verticalThreshold = 15; // 垂直滚动的最小阈值
        const mixedGestureThreshold = 3; // 混合手势的容忍度
        
        // 明确的水平手势检测：水平偏移明显大于垂直偏移
        const isDefiniteHorizontalGesture = deltaX > deltaY + horizontalThreshold;
        
        // 明确的垂直滚动检测：垂直偏移大且水平偏移很小
        const isDefiniteVerticalScroll = deltaY > verticalThreshold && deltaX < mixedGestureThreshold;
        
        if (isDefiniteHorizontalGesture) {
          // 明确的水平手势：控制时间轴水平移动
          e.preventDefault();
          const sensitivity = 1.2;
          setTimelineOffset(prev => prev - e.deltaX * sensitivity);
          console.log('🔍 水平手势:', { deltaX: e.deltaX, deltaY: e.deltaY });
        } else if (isDefiniteVerticalScroll) {
          // 明确的垂直滚动：允许原生滚动
          console.log('🔍 垂直滚动:', { deltaX: e.deltaX, deltaY: e.deltaY });
          // 不preventDefault，允许原生滚动
        } else {
          // 🔧 模糊手势或小幅移动：根据主要方向判断
          if (deltaX > deltaY && deltaX > 5) {
            // 主要是水平移动：转为时间轴移动
            e.preventDefault();
            const sensitivity = 1.0; // 降低敏感度
            setTimelineOffset(prev => prev - e.deltaX * sensitivity);
          } else if (deltaY > 8) {
            // 主要是垂直移动但不够明确：仍允许原生滚动
            console.log('🔍 模糊垂直滚动:', { deltaX: e.deltaX, deltaY: e.deltaY });
          }
          // 其他小幅移动：忽略
        }
      }
    };

    const timeline = timelineRef.current;
    if (timeline && isOpen) {
      timeline.addEventListener('wheel', handleWheel, { passive: false });
      return () => timeline.removeEventListener('wheel', handleWheel);
    }
  }, [isOpen]);

  // 🔧 修复：计算节点的绝对位置（恢复原始逻辑）
  const getPixelsPerDay = useCallback(() => {
    const basePx = {
      day: 200, // 增大日视图像素密度，支持更精细查看
      week: 30, // 适度增加周视图密度
      month: 8,  // 轻微增加月视图密度
      year: 2
    };
    return basePx[viewMode] * timelineScale;
  }, [viewMode, timelineScale]);

  const calculateNodePosition = useCallback((daysFromStart) => {
    const pixelsPerDay = getPixelsPerDay();
    const position = daysFromStart * pixelsPerDay;
    // console.log(`🔍 位置计算: day=${daysFromStart}, pixelsPerDay=${pixelsPerDay}, position=${position}px`);
    return position;
  }, [getPixelsPerDay]);

  // 🔧 简化：适合视图函数 - 减少依赖和安全检查
  const handleFitToView = useCallback(() => {
    console.log('🔍 执行适合视图:', { nodesCount: nodes.length });
    
    // 安全检查
    if (!timelineRef.current || nodes.length === 0) {
      console.log('🔍 跳过适合视图：无容器或无节点');
      return;
    }
    
    try {
      // 简化的范围计算 - 避免函数调用
      const days = nodes.map(n => n.days_from_start);
      const minDay = Math.min(...days, -30) - 30;
      const maxDay = Math.max(...days, 365) + 30;
      
      // 简化的像素计算 - 直接计算
      const basePx = viewMode === 'day' ? 200 : viewMode === 'week' ? 30 : viewMode === 'month' ? 8 : 2;
      const pixelsPerDay = basePx * timelineScale;
      
      const containerWidth = timelineRef.current.clientWidth;
      const contentWidth = (maxDay - minDay) * pixelsPerDay;
      
      console.log('🔍 简化视图计算:', { 
        minDay, maxDay, pixelsPerDay, containerWidth, contentWidth
      });
      
      // 计算合适的缩放和偏移
      const optimalScale = Math.min(containerWidth * 0.8 / contentWidth, 2);
      const newScale = Math.max(0.5, optimalScale);
      const newPixelsPerDay = basePx * newScale;
      
      setTimelineScale(newScale);
      
      // 计算居中偏移
      const newContentWidth = (maxDay - minDay) * newPixelsPerDay;
      const centerOffset = (containerWidth - newContentWidth) / 2;
      const newOffset = -minDay * newPixelsPerDay + centerOffset;
      
      setTimelineOffset(newOffset);
      
      console.log('🔍 视图调整完成:', { newScale, newOffset });
    } catch (error) {
      console.error('🔍 适合视图计算失败:', error);
    }
  }, [nodes, timelineScale, viewMode]); // 最小化依赖

  // 🔧 优化：紧凑的时间轴范围，减少无关的空白区域
  const getTimelineRange = useCallback(() => {
    if (nodes.length === 0) {
      // 无事件时：显示紧凑的默认范围
      return { min: -5, max: 15 };
    }
    
    const days = nodes.map(n => n.days_from_start);
    const minEventDay = Math.min(...days);
    const maxEventDay = Math.max(...days);
    
    // 🔧 减少边距，只保留必要的视觉缓冲
    const leftPadding = Math.min(7, Math.abs(minEventDay) * 0.1 + 3); // 左边距：最少3天，最多7天
    const rightPadding = Math.min(10, maxEventDay * 0.1 + 5); // 右边距：最少5天，最多10天
    
    const calculatedMin = minEventDay - leftPadding;
    const calculatedMax = maxEventDay + rightPadding;
    
    // 🔧 确保包含今天 (day=0) 但不过度扩展
    const finalMin = Math.min(calculatedMin, -3); // 至少显示今天前3天
    const finalMax = Math.max(calculatedMax, 10); // 至少显示今天后10天
    
    console.log('🔍 时间轴范围计算（紧凑模式）:', {
      eventRange: { min: minEventDay, max: maxEventDay },
      padding: { left: leftPadding, right: rightPadding },
      final: { min: finalMin, max: finalMax }
    });
    
    return {
      min: finalMin,
      max: finalMax
    };
  }, [nodes]);

  // 🔧 改进：更强的防重叠布局算法
  const intelligentEventLayout = useMemo(() => {
    const grouped = {};
    const cardHeight = 80; // 与CSS height: 80px 保持一致
    const cardMinWidth = 200; // 最小宽度
    const cardMaxWidth = 400; // 最大宽度
    const verticalSpacing = 50; // 增大垂直间距，避免重叠
    const pixelsPerDay = getPixelsPerDay();
    
    console.log('🔍 开始改进布局计算:', { totalNodes: nodes.length, pixelsPerDay });
    console.log('📋 nodes数据详情:', nodes.map(n => ({
      id: n.id,
      name: n.name?.substring(0, 20),
      days_from_start: n.days_from_start,
      is_hard_deadline: n.is_hard_deadline
    })));
    
    // 第1步：按日期分组
    nodes.forEach(node => {
      const day = node.days_from_start;
      if (!grouped[day]) {
        grouped[day] = [];
      }
      grouped[day].push(node);
    });
    
    // 第2步：对每天的事件按优先级排序
    Object.values(grouped).forEach(dayNodes => {
      dayNodes.sort((a, b) => {
        if (a.is_hard_deadline && !b.is_hard_deadline) return -1;
        if (!a.is_hard_deadline && b.is_hard_deadline) return 1;
        return (a.order || 0) - (b.order || 0);
      });
    });
    
    // 第3步：全局布局计算 - 防止所有重叠
    const layoutData = {};
    const allPositions = []; // 记录所有已占用的矩形区域
    
    // 按日期顺序处理，确保布局的连续性
    const sortedDays = Object.keys(grouped).map(d => parseInt(d)).sort((a, b) => a - b);
    
    sortedDays.forEach(dayInt => {
      const dayNodes = grouped[dayInt];
      const dueDatePosition = calculateNodePosition ? calculateNodePosition(dayInt) : dayInt * pixelsPerDay;
      
      layoutData[dayInt] = dayNodes.map((node, index) => {
        // 🔧 新架构：简化宽度计算 - 使用固定合理宽度
        const cardWidth = 250; // 固定宽度，避免计算复杂性
        
        // 🔧 调试：记录事件信息
        console.log(`📏 事件定位 - "${node.name?.substring(0, 20)}", 截止日期: Day ${dayInt}, 虚线位置: ${dueDatePosition}px`);
        
        // 🔧 新架构：右边沿与垂直虚线精确对齐
        let finalX = dueDatePosition - cardWidth;
        let finalY = index * (cardHeight + verticalSpacing);
        
        // 🔧 改进：强化防重叠算法
        let attempts = 0;
        const maxAttempts = 100; // 🔧 大幅增加尝试次数
        let foundValidPosition = false;
        
        while (attempts < maxAttempts && !foundValidPosition) {
          const currentRect = {
            left: finalX,
            top: finalY,
            right: finalX + cardWidth,
            bottom: finalY + cardHeight,
            width: cardWidth
          };
          
          // 🔧 增强：更严格的冲突检测（添加安全边距）
          const safetyMargin = 10;
          const hasCollision = allPositions.some(pos => 
            !(currentRect.right + safetyMargin <= pos.left || 
              currentRect.left >= pos.right + safetyMargin || 
              currentRect.bottom + safetyMargin <= pos.top || 
              currentRect.top >= pos.bottom + safetyMargin)
          );
          
          if (!hasCollision) {
            // 没有冲突，记录位置
            allPositions.push(currentRect);
            foundValidPosition = true;
            console.log(`✅ 节点布局成功: Day ${dayInt}, Node ${node.name?.substring(0, 15)}, 位置: (${finalX}, ${finalY}), 尝试: ${attempts}`);
          } else {
            // 🔧 优化策略：针对右对齐长条形卡片的位置调整
            if (attempts < 50) {
              // 前50次：优先垂直排列
              finalY += cardHeight + verticalSpacing;
            } else if (attempts < 80) {
              // 51-80次：水平向左偏移 + 垂直重新开始
              const horizontalOffset = Math.floor((attempts - 50) / 10) * 40;
              finalX = dueDatePosition - cardWidth - horizontalOffset; // 允许负数位置
              finalY = (attempts % 10) * (cardHeight + verticalSpacing);
            } else {
              // 最后20次：大幅度偏移
              const leftOffset = (attempts - 80) * 50;
              finalX = dueDatePosition - cardWidth - leftOffset; // 允许负数位置
              finalY = ((attempts - 80) % 5) * (cardHeight + verticalSpacing);
            }
            attempts++;
            
            if (attempts % 10 === 0) {
              console.log(`⚠️ 节点布局冲突: Day ${dayInt}, Node ${node.name?.substring(0, 15)}, 尝试 ${attempts}次`);
            }
          }
        }
        
        if (!foundValidPosition) {
          console.error(`❌ 节点布局失败: Day ${dayInt}, Node ${node.name}, 达到最大尝试次数`);
        }
        
        console.log(`🔍 节点布局: Day ${dayInt}, Node ${node.name}, X: ${finalX}, Y: ${finalY}, 尝试次数: ${attempts}`);
        
        // 🔧 调试：记录最终位置计算结果
        const cardRightEdge = finalX + cardWidth;
        const alignment = Math.abs(cardRightEdge - dueDatePosition) < 1 ? '✅精确对齐' : '❌未对齐';
        console.log(`📍 最终位置 - 事件: "${node.name?.substring(0, 15)}", X: ${finalX}px, 宽度: ${cardWidth}px, 右边沿: ${cardRightEdge}px, 虚线位置: ${dueDatePosition}px, 偏差: ${Math.abs(cardRightEdge - dueDatePosition)}px ${alignment}`);
        
        return {
          ...node,
          layoutPosition: {
            left: finalX,
            top: finalY,
            width: cardWidth, // 使用固定宽度
            zIndex: node.is_hard_deadline ? 20 : 10 + index
          }
        };
      });
    });
    
    // 🔧 计算所需的最小高度 - 包含时间轴标记区域
    const timelineHeaderHeight = 120; // 时间轴标记区域高度
    const maxEventBottom = Math.max(
      ...allPositions.map(pos => pos.bottom),
      200 // 默认最小事件区域高度
    );
    const totalRequiredHeight = timelineHeaderHeight + maxEventBottom + 100; // 总高度 = 头部 + 事件区域 + 底部边距
    
    // 🔧 计算单个时间点的最大同时事件数（用于后续优化）
    const maxSimultaneousEvents = Math.max(
      ...Object.values(layoutData).map(dayEvents => dayEvents.length),
      1
    );
    
    console.log('🔍 统一布局结果:', {
      groupsCount: Object.keys(layoutData).length,
      totalPositions: allPositions.length,
      maxSimultaneousEvents,
      timelineHeaderHeight,
      maxEventBottom,
      totalRequiredHeight,
      layoutSample: Object.entries(layoutData).slice(0, 2).map(([day, events]) => ({
        day: parseInt(day),
        eventsCount: events.length,
        positions: events.map(e => ({
          id: e.id,
          name: e.name?.substring(0, 10) + '...',
          left: e.layoutPosition.left,
          top: e.layoutPosition.top
        }))
      }))
    });
    
    return { 
      layoutData, 
      requiredHeight: totalRequiredHeight,
      maxSimultaneousEvents,
      headerHeight: timelineHeaderHeight
    };
  }, [nodes, calculateNodePosition, getPixelsPerDay]);

  // 🔧 新增：文本宽度测量函数
  const measureTextWidth = useCallback((text, fontSize = '11px', fontWeight = '500', fontFamily = 'system-ui') => {
    // 创建临时canvas用于测量文本宽度
    if (!measureTextWidth.canvas) {
      measureTextWidth.canvas = document.createElement('canvas');
      measureTextWidth.context = measureTextWidth.canvas.getContext('2d');
    }
    
    const ctx = measureTextWidth.context;
    ctx.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    const metrics = ctx.measureText(text);
    
    // 添加一些边距用于padding和border
    return Math.ceil(metrics.width) + 16; // 12px padding + 4px border
  }, []);

  // 🔧 新增：计算最大安全缩放倍数
  const calculateMaxSafeScale = useCallback(() => {
    try {
      // 第一步：找到数据中最小的时间间隔
      if (nodes.length < 2) {
        // 节点太少时，基于单个标签的最小间距计算合理默认值
        const sampleLabels = ['8天前', '今天', '1天后'];
        const maxLabelWidth = Math.max(...sampleLabels.map(label => measureTextWidth(label, '11px', '500')));
        const minPixelSpacing = maxLabelWidth + 20;
        const basePx = { day: 200, week: 30, month: 8, year: 2 };
        const basePixelsPerDay = basePx[viewMode];
        // 假设最小间隔为1天
        return Math.max(0.5, minPixelSpacing / (1 * basePixelsPerDay));
      }
      
      const sortedDays = nodes.map(n => n.days_from_start).sort((a, b) => a - b);
      let minInterval = Infinity;
      
      for (let i = 1; i < sortedDays.length; i++) {
        const interval = sortedDays[i] - sortedDays[i - 1];
        if (interval > 0) { // 忽略相同日期的节点
          minInterval = Math.min(minInterval, interval);
        }
      }
      
      // 如果没有找到有效间隔，假设最小间隔为1天
      if (minInterval === Infinity) {
        minInterval = 1;
        console.log('🔍 所有节点在同一天，假设最小间隔为1天');
      }
      
      // 第二步：计算逾期标签的最大宽度
      const sampleLabels = ['8天前', '10天前', '30天前', '今天', '1天后', '5天后'];
      const maxLabelWidth = Math.max(...sampleLabels.map(label => measureTextWidth(label, '11px', '500')));
      
      // 第三步：设置最小间距要求（标签宽度 + 安全边距）
      const minPixelSpacing = maxLabelWidth + 20; // 20px安全边距
      
      // 第四步：计算基础像素密度
      const basePx = {
        day: 200, week: 30, month: 8, year: 2
      };
      const basePixelsPerDay = basePx[viewMode];
      
      // 第五步：计算最大安全缩放
      // 最小时间间隔 * 基础像素密度 * 缩放倍数 >= 最小像素间距
      // 缩放倍数 <= 最小像素间距 / (最小时间间隔 * 基础像素密度)
      const maxSafeScale = minPixelSpacing / (minInterval * basePixelsPerDay);
      
      console.log('🔍 最大安全缩放计算:', {
        viewMode,
        nodeCount: nodes.length,
        minInterval,
        maxLabelWidth: Math.round(maxLabelWidth),
        minPixelSpacing,
        basePixelsPerDay,
        calculatedMaxScale: maxSafeScale,
        finalMaxScale: maxSafeScale, // 使用实际计算值
        '说明': `${minPixelSpacing}px / (${minInterval}天 × ${basePixelsPerDay}px/天) = ${maxSafeScale.toFixed(2)}`
      });
      
      // 返回计算结果，确保不小于最小值0.5
      return Math.max(0.5, maxSafeScale);
      
    } catch (error) {
      console.error('🔍 计算最大缩放失败:', error);
      // 出错时基于当前视图模式计算保守的默认值
      const basePx = { day: 200, week: 30, month: 8, year: 2 };
      const basePixelsPerDay = basePx[viewMode] || 8;
      // 假设最小间隔1天，标签宽度50px + 20px边距
      return Math.max(0.5, 70 / (1 * basePixelsPerDay));
    }
  }, [nodes, viewMode, measureTextWidth]);

  // 🔧 新增：逾期事件检测函数
  const isOverdueEvent = useCallback((event, todayOffset) => {
    // 检查事件是否逾期：截止日期 < 今天 且 状态不是已完成
    const isOverdue = event.days_from_start < todayOffset;
    const isNotCompleted = event.status !== 'completed';
    
    return isOverdue && isNotCompleted;
  }, []);


  // 🔧 新架构：事件驱动的时间轴生成 + 动态今天计算
  const generateTimelineMarks = () => {
    const marks = [];
    
    console.log('🔄 开始事件驱动时间轴生成...');
    
    // 🔧 新增：计算真实今天相对于基准日期的位置
    const realToday = new Date();
    const caseStartDate = getCaseStartDate();
    const diffTime = realToday.getTime() - caseStartDate.getTime();
    const todayOffset = Math.round(diffTime / (1000 * 60 * 60 * 24)); // 转换为天数
    
    console.log('📅 日期计算:', {
      真实今天: realToday.toLocaleDateString('zh-CN'),
      基准日期: caseStartDate.toLocaleDateString('zh-CN'),
      今天偏移: todayOffset + '天'
    });
    
    // 第一步：收集所有事件的截止日期
    const eventDays = [...new Set(nodes.map(n => n.days_from_start))].sort((a, b) => a - b);
    console.log('📅 事件日期列表:', eventDays);
    
    // 第二步：始终包含真实今天的位置
    if (!eventDays.includes(todayOffset)) {
      eventDays.push(todayOffset);
      eventDays.sort((a, b) => a - b);
    }
    
    // 第三步：始终包含基准点（案件开始）
    if (!eventDays.includes(0)) {
      eventDays.push(0);
      eventDays.sort((a, b) => a - b);
    }
    
    // 第四步：为每个重要日期生成时间轴刻度
    eventDays.forEach(day => {
      // 🔧 临时位置计算，用于分析间距，实际位置将在渲染时重新计算
      const tempPosition = calculateNodePosition(day);
      const date = new Date(caseStartDate);
      date.setDate(date.getDate() + day);
      
      // 🔧 新增：格式化标签 - 区分今天、基准点和其他事件
      let label;
      let isRealToday = false;
      let isCaseStart = false;
      
      if (day === todayOffset) {
        label = '今天';
        isRealToday = true;
      } else if (day === 0) {
        label = mode === 'template' ? '模板开始' : '案件开始';
        isCaseStart = true;
      } else if (day > todayOffset) {
        const daysFromToday = day - todayOffset;
        label = `${daysFromToday}天后`;
      } else {
        const daysFromToday = todayOffset - day;
        label = `${daysFromToday}天前`;
      }
      
      // 🔧 新增：检查该日期是否有逾期事件
      const overdueEventsOnThisDay = nodes.filter(event => 
        event.days_from_start === day && isOverdueEvent(event, todayOffset)
      );
      const hasOverdueEvent = overdueEventsOnThisDay.length > 0;
      
      // 🔧 新增：计算标签显示宽度
      const labelWidth = measureTextWidth(label);
      const badgeText = hasOverdueEvent ? `${overdueEventsOnThisDay.length}逾期` : '';
      const badgeWidth = badgeText ? measureTextWidth(badgeText, '10px', '600') : 0;
      const totalWidth = Math.max(labelWidth, badgeWidth);
      
      marks.push({
        day,
        position: tempPosition, // 临时位置，渲染时重新计算
        date,
        label,
        isRealToday, // 真实今天标记
        isCaseStart, // 案件开始标记
        hasEvent: eventDays.includes(day), // 是否有事件
        hasOverdueEvent, // 🔧 新增：是否有逾期事件
        overdueCount: overdueEventsOnThisDay.length, // 逾期事件数量
        labelWidth: totalWidth // 🔧 新增：标签总宽度
      });
      
      console.log(`📍 生成刻度 - Day ${day}: 位置=${tempPosition}px, 标签="${label}", 今天=${isRealToday}, 案件开始=${isCaseStart}, 逾期事件=${hasOverdueEvent ? overdueEventsOnThisDay.length : 0}`);
    });
    
    // 第五步：根据密度添加辅助刻度（可选）
    const shouldAddIntermediateMarks = eventDays.length < 10; // 事件少时添加中间刻度
    if (shouldAddIntermediateMarks) {
      const minDay = Math.min(...eventDays);
      const maxDay = Math.max(...eventDays);
      const totalSpan = maxDay - minDay;
      
      // 根据总跨度确定辅助刻度间隔
      let interval = 30; // 默认月
      if (totalSpan <= 30) interval = 7;  // 周
      if (totalSpan <= 14) interval = 1;  // 天
      
      for (let day = Math.ceil(minDay / interval) * interval; day <= maxDay; day += interval) {
        if (!eventDays.includes(day)) {
          const position = calculateNodePosition(day);
          const date = new Date(caseStartDate);
          date.setDate(date.getDate() + day);
          
          // 辅助刻度标签相对于今天
          let helperLabel;
          if (day > todayOffset) {
            helperLabel = `+${day - todayOffset}天`;
          } else if (day < todayOffset) {
            helperLabel = `${day - todayOffset}天`;
          } else {
            helperLabel = '今天';
          }
          
          const helperLabelWidth = measureTextWidth(helperLabel);
          
          marks.push({
            day,
            position,
            date,
            label: helperLabel,
            isRealToday: day === todayOffset,
            isCaseStart: day === 0,
            hasEvent: false, // 辅助刻度
            hasOverdueEvent: false, // 辅助刻度不会有逾期事件
            overdueCount: 0,
            labelWidth: helperLabelWidth
          });
        }
      }
    }
    
    // 第六步：按位置排序并返回
    marks.sort((a, b) => a.position - b.position);
    
    console.log(`✅ 时间轴生成完成，共 ${marks.length} 个刻度`);
    return { marks, todayOffset }; // 🔧 简化返回值
  };

  // 格式化日期标签 - 只显示日期，不显示相对时间
  const formatDateLabel = (date, daysFromStart) => {
    // 基准点标签特殊处理
    if (daysFromStart === 0) return mode === 'template' ? '案件开始' : '今天';
    
    // 只显示具体日期，不显示相对天数
    const dateStr = date.toLocaleDateString('zh-CN', { 
      month: 'short', 
      day: 'numeric' 
    });
    
    return dateStr;
  };

  // 🔧 计算due_date从days_from_start
  const calculateDueDateFromDays = useCallback((daysFromStart) => {
    const startDate = getCaseStartDate();
    const dueDate = new Date(startDate.getTime() + daysFromStart * 24 * 60 * 60 * 1000);
    return dueDate.toISOString();
  }, [getCaseStartDate]);

  // 添加新节点
  const handleAddNode = (daysFromStart = 0) => {
    console.log('🔍 添加新节点:', { daysFromStart, mode, caseId });
    
    const newNode = {
      id: `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: '',
      description: '',
      days_from_start: daysFromStart,
      is_hard_deadline: false,
      order: nodes.length + 1,
      ...(mode === 'template' ? {
        default_reminder_days: 1
      } : {
        due_date: calculateDueDateFromDays(daysFromStart),
        status: 'pending',
        case_id: caseId
      })
    };
    
    console.log('🔍 新节点数据:', newNode);
    
    setEditingNode(newNode);
    setShowNodeModal(true);
  };

  // 编辑节点
  const handleEditNode = (node) => {
    console.log('🔍 编辑节点函数调用:', { 
      nodeId: node.id, 
      nodeName: node.name,
      functionName: 'handleEditNode',
      timestamp: Date.now()
    });
    setEditingNode(node);
    setShowNodeModal(true);
  };

  // 保存节点
  const handleSaveNode = (nodeData) => {
    console.log('🔍 handleSaveNode 调用:', { 
      editingNode: editingNode ? { id: editingNode.id, name: editingNode.name } : null,
      nodeData: { id: nodeData.id, name: nodeData.name, due_date: nodeData.due_date },
      existingNodesIds: nodes.map(n => n.id)
    });
    
    // 🔧 如果是案件模式且有due_date，重新计算days_from_start以保持数据一致性
    if (mode === 'case' && nodeData.due_date) {
      const caseStartDate = getCaseStartDate();
      const dueDate = createLocalDate(nodeData.due_date);
      
      const timeDiff = dueDate - caseStartDate;
      const calculatedDaysFromStart = Math.round(timeDiff / (1000 * 60 * 60 * 24));
      
      console.log('🔍 重新计算days_from_start:', {
        nodeId: nodeData.id,
        due_date: nodeData.due_date,
        dueDate: dueDate.toLocaleDateString('zh-CN'),
        caseStartDate: caseStartDate.toLocaleDateString('zh-CN'),
        原始days_from_start: nodeData.days_from_start,
        计算后days_from_start: calculatedDaysFromStart
      });
      
      // 更新nodeData中的days_from_start
      nodeData = {
        ...nodeData,
        days_from_start: calculatedDaysFromStart
      };
    }
    
    // 检查是否为更新现有节点
    const existingNodeIndex = nodes.findIndex(n => n.id === nodeData.id);
    
    if (existingNodeIndex >= 0) {
      // 更新现有节点
      console.log('🔧 更新现有节点:', nodeData.id);
      setNodes(prev => prev.map(n => 
        n.id === nodeData.id ? { ...nodeData } : n
      ));
    } else {
      // 添加新节点
      console.log('🔧 添加新节点:', nodeData.id);
      setNodes(prev => [...prev, nodeData]);
    }
    
    setEditingNode(null);
    setShowNodeModal(false);
    setIsDirty(true);
    
    console.log('🔍 节点保存后状态:', {
      totalNodes: nodes.length + (existingNodeIndex >= 0 ? 0 : 1),
      isDirty: true
    });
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
    console.log('🔍 拖拽开始:', { 
      nodeId: node.id, 
      nodeName: node.name,
      eventType: 'dragstart',
      timestamp: Date.now()
    });
    setDraggedNode(node);
    e.dataTransfer.effectAllowed = 'move';
  };

  // 处理拖拽结束
  const handleNodeDragEnd = () => {
    console.log('🔍 拖拽结束:', { 
      eventType: 'dragend',
      timestamp: Date.now()
    });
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
    
    setNodes(prev => prev.map(n => 
      n.id === draggedNode.id 
        ? { 
            ...n, 
            days_from_start: newDaysFromStart,
            ...(mode === 'case' ? {
              due_date: new Date(baseDate.getTime() + newDaysFromStart * 24 * 60 * 60 * 1000).toISOString()
            } : {})
          }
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

  // 保存数据
  const handleSave = async () => {
    try {
      if (mode === 'template') {
        const updatedTemplate = {
          ...initialData,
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
      } else {
        // 案件模式保存
        await onSave(nodes);
        
        // 🔧 新增：案件模式保存后自动同步到YAML文件
        if (caseId && window.electronAPI && window.electronAPI.syncCaseToYaml) {
          try {
            await window.electronAPI.syncCaseToYaml(caseId);
            console.log(`案件 ${caseId} 已自动同步到YAML文件`);
          } catch (yamlError) {
            console.warn('YAML同步失败，但不影响数据保存:', yamlError.message);
          }
        }
      }
      setIsDirty(false);
    } catch (error) {
      console.error('保存失败:', error);
      alert('保存失败: ' + error.message);
    }
  };

  // 关闭编辑器
  const handleClose = () => {
    if (isDirty && window.confirm('有未保存的更改，确定要关闭吗？')) {
      onClose();
      setIsDirty(false);
    } else if (!isDirty) {
      onClose();
    }
  };

  // 🔧 简化：统一时间轴不需要同步滚动
  const handleTimelineScroll = useCallback((e) => {
    // 统一区域内不需要同步滚动
  }, []);

  // 🔧 迁移Canvas功能：聚焦到选中节点
  const handleFocusToNode = () => {
    if (!selectedNode) return;
    
    const nodePosition = calculateNodePosition(selectedNode.days_from_start);
    const containerWidth = timelineRef.current?.clientWidth || 1200;
    const centerX = containerWidth / 2;
    
    // 计算偏移使节点居中 - 修复双重缩放问题
    setTimelineOffset(-nodePosition + centerX);
    
    console.log('🔍 聚焦到节点:', { 
      nodeName: selectedNode.name,
      daysFromStart: selectedNode.days_from_start,
      nodePosition, 
      centerX, 
      newOffset: -nodePosition + centerX
    });
  };

  // 🔧 新增：回到今天位置功能
  const handleReturnToStart = () => {
    // 获取真实今天的位置偏移
    const { todayOffset } = generateTimelineMarks();
    const todayPosition = calculateNodePosition(todayOffset);
    const containerWidth = timelineRef.current?.clientWidth || 1200;
    const centerX = containerWidth / 2;
    
    // 将今天位置居中显示
    setTimelineOffset(-todayPosition + centerX);
    
    console.log('🔍 回到今天位置:', { 
      todayOffset,
      todayPosition, 
      centerX, 
      newOffset: -todayPosition + centerX 
    });
  };



  // 🔧 智能导航功能：节点排序和相邻节点查找
  const getSortedNodes = useCallback(() => {
    return [...nodes].sort((a, b) => a.days_from_start - b.days_from_start);
  }, [nodes]);

  const findAdjacentNode = useCallback((currentNode, direction) => {
    const sortedNodes = getSortedNodes();
    const currentIndex = sortedNodes.findIndex(node => node.id === currentNode.id);
    
    if (currentIndex === -1) return null;
    
    if (direction === 'left') {
      return currentIndex > 0 ? sortedNodes[currentIndex - 1] : null;
    } else {
      return currentIndex < sortedNodes.length - 1 ? sortedNodes[currentIndex + 1] : null;
    }
  }, [getSortedNodes]);

  const getTodayReferenceNode = useCallback(() => {
    const { todayOffset } = generateTimelineMarks();
    const sortedNodes = getSortedNodes();
    
    // 查找今天最近的节点
    let closestNode = null;
    let closestDistance = Infinity;
    
    sortedNodes.forEach(node => {
      const distance = Math.abs(node.days_from_start - todayOffset);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestNode = node;
      }
    });
    
    return closestNode;
  }, [getSortedNodes, generateTimelineMarks]);

  const handleNavigateLeft = useCallback(() => {
    const currentNode = selectedNode || getTodayReferenceNode();
    if (!currentNode) return;
    
    const previousNode = findAdjacentNode(currentNode, 'left');
    if (previousNode) {
      setSelectedNode(previousNode);
      // 聚焦到新选中的节点
      const nodePosition = calculateNodePosition(previousNode.days_from_start);
      const containerWidth = timelineRef.current?.clientWidth || 1200;
      const centerX = containerWidth / 2;
      setTimelineOffset(-nodePosition + centerX);
      
      console.log('🔍 向左导航:', { 
        from: currentNode.name,
        to: previousNode.name,
        daysFromStart: previousNode.days_from_start
      });
    } else {
      // 没有更左的节点，聚焦当前节点
      const nodePosition = calculateNodePosition(currentNode.days_from_start);
      const containerWidth = timelineRef.current?.clientWidth || 1200;
      const centerX = containerWidth / 2;
      setTimelineOffset(-nodePosition + centerX);
    }
  }, [selectedNode, getTodayReferenceNode, findAdjacentNode, calculateNodePosition]);

  const handleNavigateRight = useCallback(() => {
    const currentNode = selectedNode || getTodayReferenceNode();
    if (!currentNode) return;
    
    const nextNode = findAdjacentNode(currentNode, 'right');
    if (nextNode) {
      setSelectedNode(nextNode);
      // 聚焦到新选中的节点
      const nodePosition = calculateNodePosition(nextNode.days_from_start);
      const containerWidth = timelineRef.current?.clientWidth || 1200;
      const centerX = containerWidth / 2;
      setTimelineOffset(-nodePosition + centerX);
      
      console.log('🔍 向右导航:', { 
        from: currentNode.name,
        to: nextNode.name,
        daysFromStart: nextNode.days_from_start
      });
    } else {
      // 没有更右的节点，聚焦当前节点
      const nodePosition = calculateNodePosition(currentNode.days_from_start);
      const containerWidth = timelineRef.current?.clientWidth || 1200;
      const centerX = containerWidth / 2;
      setTimelineOffset(-nodePosition + centerX);
    }
  }, [selectedNode, getTodayReferenceNode, findAdjacentNode, calculateNodePosition]);

  // 如果编辑器未打开，不渲染
  if (!isOpen) return null;

  const { marks: timelineMarks, todayOffset } = generateTimelineMarks();
  const range = getTimelineRange();
  const timelineWidth = (range.max - range.min) * getPixelsPerDay();
  
  // 🔧 调试：记录时间轴宽度计算
  console.log('📐 时间轴宽度计算:', { 
    range, 
    pixelsPerDay: getPixelsPerDay(), 
    timelineWidth,
    包含负数范围: range.min < 0 ? '是' : '否'
  });

  return (
    <div className={`unified-timeline-editor-overlay ${mode}`}>
      <div className="unified-timeline-editor">
        {/* 编辑器头部 */}
        <div className="editor-header">
          <div className="header-left">
            <h2>
              {mode === 'template' ? 
                `编辑模板: ${initialData?.name || '未命名模板'}` : 
                `案件时间轴: ${initialData?.case_name || '未命名案件'}`}
            </h2>
            <span className="timeline-info">
              {nodes.length} 个节点 • {mode === 'template' ? initialData?.case_type : '案件管理'}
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
                onClick={() => setTimelineScale(prev => Math.min(calculateMaxSafeScale(), prev * 1.25))}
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
              className="btn btn-outline"
              onClick={handleFocusToNode}
              disabled={!selectedNode}
              title="聚焦到选中节点"
            >
              🎯 聚焦
            </button>
            
            <button 
              className="btn btn-outline"
              onClick={handleReturnToStart}
              title="回到今天"
            >
              🏠 回到今天
            </button>
            
            
            <button 
              className="btn btn-primary"
              onClick={handleSave}
              disabled={!isDirty}
            >
              {isDirty ? '保存更改' : '已保存'}
            </button>
            
            <button className="btn btn-outline" onClick={handleClose}>
              关闭
            </button>
          </div>
        </div>

        {/* 🔧 合并：统一的时间轴和事件区域 */}
        <div 
          className="unified-timeline-area"
          ref={timelineRef}
          onDrop={handleTimelineDrop}
          onDragOver={handleTimelineDragOver}
          onScroll={handleTimelineScroll}
        >
          <div 
            className="unified-timeline-content"
            style={{
              width: `${timelineWidth}px`,
              height: `${intelligentEventLayout.requiredHeight || 800}px`,
              transform: `translateX(${timelineOffset}px)`
            }}
          >
            {/* 🔧 新架构：时间轴刻度 + 垂直对齐线 */}
            <div className="timeline-marks">
              {timelineMarks.map((mark, index) => (
                <div
                  key={index}
                  className={`timeline-mark ${mark.isRealToday ? 'today-mark' : ''} ${mark.isCaseStart ? 'case-start-mark' : ''} ${mark.hasOverdueEvent ? 'overdue-mark' : ''} ${mark.hasEvent ? 'has-event' : 'helper-mark'}`}
                  style={{ left: `${calculateNodePosition(mark.day)}px` }}
                >
                  {/* 时间轴上的刻度线 */}
                  <div className="mark-line"></div>
                  {/* 时间标签 */}
                  <div className="mark-label">
                    {mark.label}
                    {/* 🔧 新增：逾期事件数量提示 */}
                    {mark.hasOverdueEvent && (
                      <span className="overdue-badge">{mark.overdueCount}逾期</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
            
            {/* 🔧 新增：垂直对齐虚线 - 从时间轴向下延伸 */}
            <div className="vertical-guidelines">
              {timelineMarks.map((mark, index) => (
                <div
                  key={`guideline-${index}`}
                  className={`vertical-guideline ${mark.isRealToday ? 'today-guideline' : ''} ${mark.isCaseStart ? 'case-start-guideline' : ''} ${mark.hasOverdueEvent ? 'overdue-guideline' : ''} ${mark.hasEvent ? 'event-guideline' : 'helper-guideline'}`}
                  style={{ 
                    left: `${calculateNodePosition(mark.day)}px`,
                    top: '60px', // 从时间轴底部开始
                    height: `${(intelligentEventLayout.requiredHeight || 800) - 60}px` // 延伸到内容区底部
                  }}
                >
                  <div className="guideline-line"></div>
                </div>
              ))}
            </div>

            {/* 🔧 移除主轴线 - 避免与事件卡片重叠，时间轴刻度已足够清晰 */}

            

            {/* 🔧 移除基准节点连接线，保持界面简洁 */}

            {/* 统一渲染：时间节点和对应的事件卡片 */}
            {Object.entries(intelligentEventLayout.layoutData || {}).map(([day, dayEvents]) => {
              const dayInt = parseInt(day);
              const position = calculateNodePosition(dayInt);
              const maxEventBottom = Math.max(...dayEvents.map(e => e.layoutPosition.top + 100), 150);
              
              // 🔧 调试：记录每日事件渲染 (已优化，减少日志输出)
              
              return (
                <React.Fragment key={`unified-${day}`}>
                  {/* 🔧 移除多余的时间节点显示，只保留时间轴上方的刻度 */}

                  {/* 该时间点的所有事件卡片和连接线 */}
                  {dayEvents.map((eventNode) => {
                    const scaleFactor = Math.min(timelineScale, 1);
                    const timelineNodeX = position; // 时间节点的X位置
                    const timelineNodeY = 90; // 时间节点标记的Y位置
                    
                    // 🔧 调试：记录单个事件卡片渲染
                    console.log(`🎴 渲染事件卡片: "${eventNode.name?.substring(0, 20)}"`, {
                      layoutX: eventNode.layoutPosition.left,
                      layoutWidth: eventNode.layoutPosition.width,
                      timelineNodeX,
                      rightEdge: eventNode.layoutPosition.left + eventNode.layoutPosition.width,
                      scaleFactor
                    });
                    const eventCardX = eventNode.layoutPosition.left;
                    const eventCardY = eventNode.layoutPosition.top + 80; // 调整Y偏移适配新高度
                    const eventCardCenterX = eventCardX + (eventNode.layoutPosition.width / 2); // 动态宽度的中心点
                    
                    return (
                      <React.Fragment key={eventNode.id}>
                        {/* 🔧 移除所有连接线，通过卡片右对齐和颜色来表达时间关系 */}

                        {/* 事件卡片 */}
                        <div
                          className={`timeline-event-card ${dayInt === 0 ? 'today' : ''} ${
                            selectedNode?.id === eventNode.id ? 'selected' : ''
                          } ${eventNode.is_hard_deadline ? 'hard-deadline' : ''}`}
                          style={{
                            position: 'absolute',
                            left: `${eventCardX}px`,
                            top: `${eventCardY}px`,
                            width: `${eventNode.layoutPosition.width}px !important`, // 使用动态计算的宽度，强制优先级
                            zIndex: eventNode.layoutPosition.zIndex,
                            transform: `scale(${scaleFactor})`,
                            transformOrigin: 'top left'
                          }}
                          onClick={(e) => {
                            e.stopPropagation(); // 防止事件冒泡
                            console.log('🔍 单击事件卡片:', { 
                              nodeId: eventNode.id, 
                              nodeName: eventNode.name,
                              eventType: 'click',
                              timestamp: Date.now()
                            });
                            setSelectedNode(eventNode);
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation(); // 防止事件冒泡
                            e.preventDefault(); // 防止默认行为
                            console.log('🔍 双击事件卡片:', { 
                              nodeId: eventNode.id, 
                              nodeName: eventNode.name,
                              eventType: 'doubleclick',
                              timestamp: Date.now()
                            });
                            handleEditNode(eventNode);
                          }}
                        >
                          <div className="event-title">
                            {eventNode.name || '未命名事件'}
                          </div>
                          <div className="event-description">
                            {eventNode.description || '暂无描述'}
                          </div>
                          <div className="event-meta">
                            <span className="event-days">
                              {dayInt > 0 ? `+${dayInt}天` : dayInt < 0 ? `${dayInt}天` : '今天'}
                            </span>
                            <span className="event-absolute-date">
                              {eventNode.due_date ? 
                                (() => {
                                  const displayDate = createLocalDate(eventNode.due_date);
                                  console.log('🔍 卡片日期显示:', {
                                    nodeId: eventNode.id,
                                    原始due_date: eventNode.due_date,
                                    显示日期: displayDate.toLocaleDateString('zh-CN')
                                  });
                                  return displayDate.toLocaleDateString('zh-CN', { 
                                    year: 'numeric', 
                                    month: 'short', 
                                    day: 'numeric' 
                                  });
                                })() : 
                                new Date(getCaseStartDate().getTime() + dayInt * 24 * 60 * 60 * 1000)
                                  .toLocaleDateString('zh-CN', { 
                                    year: 'numeric', 
                                    month: 'short', 
                                    day: 'numeric' 
                                  })
                              }
                            </span>
                          </div>
                          <div className="event-badges">
                            {eventNode.is_hard_deadline && (
                              <>
                                {console.log('🔧 渲染硬性截止标签:', eventNode.name, 'className: hard-deadline-badge')}
                                <span className="hard-deadline-badge">硬性截止</span>
                              </>
                            )}
                            {mode === 'case' && (
                              <>
                                {console.log('🔧 渲染状态标签:', eventNode.name, 'status:', eventNode.status, 'className:', `status-badge status-${eventNode.status || 'pending'}`)}
                                <span className={`status-badge status-${eventNode.status || 'pending'}`}>
                                  {eventNode.status === 'completed' ? '已完成' : 
                                   eventNode.status === 'in_progress' ? '进行中' : '待处理'}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </div>
          
        </div>

        {/* 底部信息栏 */}
        <div className="editor-footer">
          <div className="footer-info">
            <span>💡 单击选择 • 双击编辑 • 滚轮缩放 • 箭头导航</span>
            {isDirty && <span className="unsaved-indicator">⚠️ 未保存</span>}
          </div>
          <div className="footer-navigation">
            <span className="stats-item">📊 {nodes.length} 个节点</span>
            <span className="stats-item">📅 {Math.abs(range.max - range.min)} 天跨度</span>
            <button
              className="nav-arrow nav-arrow-left"
              onClick={handleNavigateLeft}
              title="向左导航 - 选择上一个节点"
            >
              ◀
            </button>
            <button
              className="nav-arrow nav-arrow-right"  
              onClick={handleNavigateRight}
              title="向右导航 - 选择下一个节点"
            >
              ▶
            </button>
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
          onDelete={editingNode?.id ? () => handleDeleteNode(editingNode.id) : null}
          isTemplate={mode === 'template'}
          caseStartDate={baseDate}
        />
      </div>
    </div>
  );
};

// 🔧 已移除DayColumn组件 - 使用新的分离式布局架构

export default UnifiedTimelineEditor;