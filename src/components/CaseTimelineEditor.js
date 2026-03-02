import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import UnifiedTimelineEditor from './UnifiedTimelineEditor';
import TimelineService from '../services/timelineService';
import CaseService from '../services/caseService';

const CaseTimelineEditor = () => {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const [caseData, setCaseData] = useState(null);
  const [timelineNodes, setTimelineNodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadCaseData();
  }, [caseId]);

  const loadCaseData = async () => {
    try {
      setLoading(true);
      
      // 并行加载案件信息和时间轴节点
      const [caseInfo, nodes] = await Promise.all([
        CaseService.getCaseById(caseId),
        TimelineService.getTimelineNodes(caseId)
      ]);
      
      setCaseData(caseInfo);
      setTimelineNodes(nodes);
      setError(null);
    } catch (err) {
      console.error('加载案件时间轴数据失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (updatedNodes) => {
    try {
      console.log('🔍 开始保存案件时间轴节点:', {
        totalNodes: updatedNodes.length,
        nodesSample: updatedNodes.slice(0, 2).map(n => ({ id: n.id, name: n.name, due_date: n.due_date }))
      });
      
      // 获取当前已存在的节点ID
      const existingNodeIds = new Set(timelineNodes.map(n => n.id));
      
      // 分别处理新节点和更新节点
      for (const node of updatedNodes) {
        console.log('🔧 处理节点:', { id: node.id, name: node.name, isExisting: existingNodeIds.has(node.id) });
        
        if (existingNodeIds.has(node.id)) {
          // 更新现有节点
          console.log('🔧 更新现有节点:', node.id);
          await TimelineService.updateTimelineNode(node.id, {
            name: node.name,
            description: node.description,
            due_date: node.due_date,
            is_hard_deadline: node.is_hard_deadline,
            status: node.status || 'pending'
          });
        } else {
          // 创建新节点
          console.log('🔧 创建新节点:', node.id);
          await TimelineService.createTimelineNode({
            ...node,
            case_id: caseId
          });
        }
      }
      
      // 重新加载数据
      await loadCaseData();
      
      console.log('✅ 案件时间轴保存成功');
    } catch (error) {
      console.error('❌ 保存案件时间轴失败:', error);
      throw new Error('保存失败: ' + error.message);
    }
  };

  const handleClose = () => {
    navigate(-1);
  };

  if (loading) {
    return (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.8)',
        color: 'white',
        fontSize: '18px'
      }}>
        正在加载案件时间轴...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.8)',
        color: 'white',
        textAlign: 'center',
        padding: '20px'
      }}>
        <h3>加载失败</h3>
        <p>{error}</p>
        <button 
          onClick={loadCaseData}
          style={{
            padding: '8px 16px',
            borderRadius: '4px',
            border: 'none',
            background: '#3b82f6',
            color: 'white',
            cursor: 'pointer',
            marginTop: '16px'
          }}
        >
          重试
        </button>
        <button 
          onClick={handleClose}
          style={{
            padding: '8px 16px',
            borderRadius: '4px',
            border: '1px solid #6b7280',
            background: 'transparent',
            color: 'white',
            cursor: 'pointer',
            marginTop: '8px'
          }}
        >
          返回
        </button>
      </div>
    );
  }

  return (
    <UnifiedTimelineEditor
      mode="case"
      initialData={timelineNodes}
      caseData={caseData}
      caseId={caseId}
      isOpen={true}
      onClose={handleClose}
      onSave={handleSave}
    />
  );
};

export default CaseTimelineEditor;