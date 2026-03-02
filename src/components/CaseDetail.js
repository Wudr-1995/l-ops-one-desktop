import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import CaseService from '../services/caseService';
import LoadingScreen from './LoadingScreen';
import Timeline from './Timeline';
import './CaseDetail.css';

const CaseDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [caseData, setCaseData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    loadCaseDetail();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadCaseDetail = async () => {
    try {
      setLoading(true);
      // 加载案件基本信息
      const caseInfo = await CaseService.getCaseById(id);
      if (!caseInfo) {
        setError('案件不存在');
        return;
      }
      setCaseData(caseInfo);
      
      // 加载时间轴节点（后续实现）
      // const nodes = await TimelineService.getTimelineNodes(id);
      
      setError(null);
    } catch (err) {
      console.error('加载案件详情失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const updateCaseInfo = async (updates) => {
    try {
      await CaseService.updateCase(id, updates);
      await loadCaseDetail(); // 重新加载数据
    } catch (error) {
      console.error('更新案件信息失败:', error);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active':
        return '#27ae60';
      case 'archived':
        return '#95a5a6';
      case 'suspended':
        return '#f39c12';
      default:
        return '#7f8c8d';
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'active':
        return '进行中';
      case 'archived':
        return '已归档';
      case 'suspended':
        return '已暂停';
      default:
        return '未知';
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

  if (loading) {
    return <LoadingScreen message="加载案件详情中..." />;
  }

  if (error) {
    return (
      <div className="error-container">
        <div className="error-content">
          <h3>加载失败</h3>
          <p>{error}</p>
          <div className="error-actions">
            <button onClick={loadCaseDetail} className="btn btn-primary">重试</button>
            <button onClick={() => navigate('/cases')} className="btn btn-secondary">返回列表</button>
          </div>
        </div>
      </div>
    );
  }

  if (!caseData) {
    return (
      <div className="error-container">
        <div className="error-content">
          <h3>案件不存在</h3>
          <p>指定的案件不存在或已被删除</p>
          <button onClick={() => navigate('/cases')} className="btn btn-primary">返回列表</button>
        </div>
      </div>
    );
  }

  return (
    <div className="case-detail">
      {/* 页面头部 */}
      <div className="case-detail-header">
        <div className="header-left">
          <button onClick={() => navigate('/cases')} className="btn btn-secondary">
            ← 返回列表
          </button>
          <div className="case-title">
            <h2>{caseData.case_name}</h2>
            <span 
              className="case-status-badge"
              style={{ backgroundColor: getStatusColor(caseData.status) }}
            >
              {getStatusText(caseData.status)}
            </span>
          </div>
        </div>
        
        <div className="header-actions">
          <select 
            className="status-select"
            value={caseData.status}
            onChange={(e) => updateCaseInfo({ status: e.target.value })}
          >
            <option value="active">进行中</option>
            <option value="suspended">已暂停</option>
            <option value="archived">已归档</option>
          </select>
          <button 
            onClick={() => setIsEditing(!isEditing)}
            className={`btn ${isEditing ? 'btn-secondary' : 'btn-primary'}`}
          >
            {isEditing ? '取消编辑' : '编辑案件'}
          </button>
        </div>
      </div>

      <div className="case-detail-content">
        {/* 案件基本信息卡片 */}
        <div className="info-card">
          <div className="card-header">
            <h3>案件信息</h3>
          </div>
          <div className="card-body">
            {isEditing ? (
              <CaseInfoEditor 
                caseData={caseData}
                onSave={(updates) => {
                  updateCaseInfo(updates);
                  setIsEditing(false);
                }}
                onCancel={() => setIsEditing(false)}
              />
            ) : (
              <CaseInfoDisplay caseData={caseData} getCaseTypeText={getCaseTypeText} />
            )}
          </div>
        </div>

        {/* 时间轴卡片 */}
        <div className="timeline-card">
          <div className="card-header">
            <h3>时间轴</h3>
            <button 
              className="btn btn-outline btn-small"
              onClick={() => navigate(`/timeline/${id}`)}
              title="全屏查看时间轴"
            >
              🔍 展开
            </button>
          </div>
          <div className="card-body">
            <Timeline caseId={id} />
          </div>
        </div>
      </div>
    </div>
  );
};

// 案件信息显示组件
const CaseInfoDisplay = ({ caseData, getCaseTypeText }) => {
  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  return (
    <div className="case-info-display">
      <div className="info-grid">
        <div className="info-item">
          <label>案件名称</label>
          <div className="info-value">{caseData.case_name}</div>
        </div>
        
        {caseData.case_number && (
          <div className="info-item">
            <label>案号</label>
            <div className="info-value">{caseData.case_number}</div>
          </div>
        )}
        
        <div className="info-item">
          <label>案件类型</label>
          <div className="info-value">{getCaseTypeText(caseData.case_type)}</div>
        </div>
        
        <div className="info-item">
          <label>负责人</label>
          <div className="info-value">{caseData.assigned_to}</div>
        </div>
        
        {caseData.client_info && (
          <div className="info-item full-width">
            <label>当事人信息</label>
            <div className="info-value">{caseData.client_info}</div>
          </div>
        )}
        
        <div className="info-item">
          <label>创建时间</label>
          <div className="info-value">{formatDate(caseData.created_at)}</div>
        </div>
        
        <div className="info-item">
          <label>更新时间</label>
          <div className="info-value">{formatDate(caseData.updated_at)}</div>
        </div>
        
        {caseData.tags && caseData.tags.length > 0 && (
          <div className="info-item full-width">
            <label>标签</label>
            <div className="info-value">
              <div className="tags-display">
                {caseData.tags.map((tag, index) => (
                  <span key={index} className="tag">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// 案件信息编辑组件
const CaseInfoEditor = ({ caseData, onSave, onCancel }) => {
  const [formData, setFormData] = useState({
    case_name: caseData.case_name || '',
    case_number: caseData.case_number || '',
    case_type: caseData.case_type || '',
    assigned_to: caseData.assigned_to || '',
    client_info: caseData.client_info || '',
    tags: caseData.tags || []
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  const handleTagsChange = (e) => {
    const tagsString = e.target.value;
    const tags = tagsString.split(',').map(tag => tag.trim()).filter(tag => tag);
    setFormData({ ...formData, tags });
  };

  return (
    <form onSubmit={handleSubmit} className="case-info-editor">
      <div className="form-grid">
        <div className="form-item">
          <label htmlFor="case_name">案件名称 *</label>
          <input
            type="text"
            id="case_name"
            value={formData.case_name}
            onChange={(e) => setFormData({ ...formData, case_name: e.target.value })}
            required
          />
        </div>
        
        <div className="form-item">
          <label htmlFor="case_number">案号</label>
          <input
            type="text"
            id="case_number"
            value={formData.case_number}
            onChange={(e) => setFormData({ ...formData, case_number: e.target.value })}
          />
        </div>
        
        <div className="form-item">
          <label htmlFor="case_type">案件类型</label>
          <input
            type="text"
            id="case_type"
            value={formData.case_type}
            onChange={(e) => setFormData({ ...formData, case_type: e.target.value })}
          />
        </div>
        
        <div className="form-item">
          <label htmlFor="assigned_to">负责人</label>
          <input
            type="text"
            id="assigned_to"
            value={formData.assigned_to}
            onChange={(e) => setFormData({ ...formData, assigned_to: e.target.value })}
          />
        </div>
        
        <div className="form-item full-width">
          <label htmlFor="client_info">当事人信息</label>
          <textarea
            id="client_info"
            value={formData.client_info}
            onChange={(e) => setFormData({ ...formData, client_info: e.target.value })}
            rows="3"
          />
        </div>
        
        <div className="form-item full-width">
          <label htmlFor="tags">标签（用逗号分隔）</label>
          <input
            type="text"
            id="tags"
            value={formData.tags.join(', ')}
            onChange={handleTagsChange}
            placeholder="例如：合同纠纷, 紧急案件"
          />
        </div>
      </div>
      
      <div className="form-actions">
        <button type="submit" className="btn btn-primary">保存</button>
        <button type="button" onClick={onCancel} className="btn btn-secondary">取消</button>
      </div>
    </form>
  );
};

export default CaseDetail;