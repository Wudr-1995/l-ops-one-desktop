import React, { useState, useEffect } from 'react';
import './NodeEditModal.css';

const NodeEditModal = ({ 
  node, 
  isOpen, 
  onClose, 
  onSave, 
  isTemplate = false,
  caseStartDate = null 
}) => {
  const [formData, setFormData] = useState({
    id: '',
    name: '',
    description: '',
    days_from_start: 0,
    is_hard_deadline: false,
    default_reminder_days: 1,
    order: 1,
    // 案件节点特有字段
    due_date: '',
    status: 'pending',
    priority: 'medium',
    notes: ''
  });
  
  const [errors, setErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);

  // 初始化表单数据
  useEffect(() => {
    if (node) {
      setFormData({
        id: node.id || '',
        name: node.name || '',
        description: node.description || '',
        days_from_start: node.days_from_start || 0,
        is_hard_deadline: Boolean(node.is_hard_deadline),
        default_reminder_days: node.default_reminder_days || 1,
        order: node.order || 1,
        // 案件节点字段
        due_date: node.due_date ? formatDateForInput(node.due_date) : '',
        status: node.status || 'pending',
        priority: node.priority || 'medium',
        notes: node.notes || ''
      });
      setIsDirty(false);
    } else {
      // 新建节点
      setFormData({
        id: `node_${Date.now()}`,
        name: '',
        description: '',
        days_from_start: 0,
        is_hard_deadline: false,
        default_reminder_days: 1,
        order: 1,
        due_date: '',
        status: 'pending',
        priority: 'medium',
        notes: ''
      });
      setIsDirty(false);
    }
    setErrors({});
  }, [node, isOpen]);

  // 格式化日期为input[type="date"]格式
  const formatDateForInput = (date) => {
    if (!date) return '';
    const d = new Date(date);
    return d.toISOString().split('T')[0];
  };

  // 根据相对天数计算绝对日期
  const calculateAbsoluteDate = (daysFromStart) => {
    if (!caseStartDate || !isTemplate) return null;
    const startDate = new Date(caseStartDate);
    const absoluteDate = new Date(startDate);
    absoluteDate.setDate(startDate.getDate() + daysFromStart);
    return absoluteDate;
  };

  // 处理表单字段变化
  const handleFieldChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
    setIsDirty(true);
    
    // 清除相关错误
    if (errors[field]) {
      setErrors(prev => ({
        ...prev,
        [field]: null
      }));
    }
    
    // 特殊处理：当相对天数改变时，更新绝对日期（仅模板模式）
    if (field === 'days_from_start' && isTemplate && caseStartDate) {
      const absoluteDate = calculateAbsoluteDate(value);
      if (absoluteDate) {
        setFormData(prev => ({
          ...prev,
          due_date: formatDateForInput(absoluteDate)
        }));
      }
    }
  };

  // 验证表单数据
  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.name.trim()) {
      newErrors.name = '节点名称不能为空';
    }
    
    if (formData.name.length > 100) {
      newErrors.name = '节点名称不能超过100个字符';
    }
    
    if (formData.description.length > 500) {
      newErrors.description = '描述不能超过500个字符';
    }
    
    if (isTemplate) {
      if (typeof formData.days_from_start !== 'number') {
        newErrors.days_from_start = '相对天数必须是数字';
      }
      
      if (formData.default_reminder_days < 0 || formData.default_reminder_days > 365) {
        newErrors.default_reminder_days = '提醒天数必须在0-365之间';
      }
      
      if (formData.order < 1) {
        newErrors.order = '排序序号必须大于0';
      }
    } else {
      // 案件节点验证
      if (!formData.due_date && formData.is_hard_deadline) {
        newErrors.due_date = '硬性截止日期节点必须设置到期日期';
      }
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 保存节点
  const handleSave = () => {
    if (!validateForm()) {
      return;
    }
    
    const dueDate = formData.due_date ? new Date(formData.due_date + 'T00:00:00') : null;
    
    console.log('🔍 NodeEditModal保存日期:', {
      输入日期字符串: formData.due_date,
      创建的Date对象: dueDate,
      本地日期字符串: dueDate ? dueDate.toLocaleDateString('zh-CN') : null,
      ISO字符串: dueDate ? dueDate.toISOString() : null
    });

    const nodeData = {
      ...formData,
      // 确保数值类型正确
      days_from_start: parseInt(formData.days_from_start) || 0,
      default_reminder_days: parseInt(formData.default_reminder_days) || 1,
      order: parseInt(formData.order) || 1,
      is_hard_deadline: Boolean(formData.is_hard_deadline),
      // 处理日期 - 修复时区问题，使用本地时间
      due_date: dueDate
    };
    
    onSave(nodeData);
    setIsDirty(false);
  };

  // 关闭模态框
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

  // 如果模态框未打开，不渲染
  if (!isOpen) return null;

  const absoluteDate = isTemplate ? calculateAbsoluteDate(formData.days_from_start) : null;

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="node-edit-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{node ? '编辑节点' : '新建节点'}</h3>
          <button className="modal-close" onClick={handleClose}>×</button>
        </div>
        
        <div className="modal-body">
          <div className="form-section">
            <h4>基本信息</h4>
            
            <div className="form-group">
              <label htmlFor="name">节点名称 *</label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={e => handleFieldChange('name', e.target.value)}
                placeholder="例如：起诉材料准备完毕"
                className={errors.name ? 'error' : ''}
              />
              {errors.name && <span className="error-text">{errors.name}</span>}
            </div>
            
            <div className="form-group">
              <label htmlFor="description">节点描述</label>
              <textarea
                id="description"
                value={formData.description}
                onChange={e => handleFieldChange('description', e.target.value)}
                placeholder="详细描述这个节点的具体内容和要求"
                rows={3}
                className={errors.description ? 'error' : ''}
              />
              {errors.description && <span className="error-text">{errors.description}</span>}
            </div>
          </div>

          <div className="form-section">
            <h4>时间设置</h4>
            
            {isTemplate ? (
              <>
                <div className="form-group">
                  <label htmlFor="days_from_start">相对天数</label>
                  <input
                    type="number"
                    id="days_from_start"
                    value={formData.days_from_start}
                    onChange={e => handleFieldChange('days_from_start', parseInt(e.target.value) || 0)}
                    placeholder="相对于案件开始日期的天数（可为负数）"
                    className={errors.days_from_start ? 'error' : ''}
                  />
                  {errors.days_from_start && <span className="error-text">{errors.days_from_start}</span>}
                  <small className="help-text">
                    负数表示案件开始前的准备工作，正数表示案件开始后的步骤
                  </small>
                  {absoluteDate && (
                    <small className="calculated-date">
                      预计日期：{absoluteDate.toLocaleDateString('zh-CN')}
                    </small>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="form-group">
                  <label htmlFor="due_date">到期日期</label>
                  <input
                    type="date"
                    id="due_date"
                    value={formData.due_date}
                    onChange={e => handleFieldChange('due_date', e.target.value)}
                    className={errors.due_date ? 'error' : ''}
                  />
                  {errors.due_date && <span className="error-text">{errors.due_date}</span>}
                </div>
              </>
            )}
            
            <div className="form-group checkbox-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={formData.is_hard_deadline}
                  onChange={e => handleFieldChange('is_hard_deadline', e.target.checked)}
                />
                <span className="checkbox-text">硬性截止日期</span>
              </label>
              <small className="help-text">
                硬性截止日期不可延期，会有特殊的提醒和显示
              </small>
            </div>
          </div>

          <div className="form-section">
            <h4>提醒设置</h4>
            
            <div className="form-group">
              <label htmlFor="default_reminder_days">默认提醒天数</label>
              <input
                type="number"
                id="default_reminder_days"
                value={formData.default_reminder_days}
                onChange={e => handleFieldChange('default_reminder_days', parseInt(e.target.value) || 1)}
                min="0"
                max="365"
                className={errors.default_reminder_days ? 'error' : ''}
              />
              {errors.default_reminder_days && <span className="error-text">{errors.default_reminder_days}</span>}
              <small className="help-text">
                提前多少天开始提醒
              </small>
            </div>
          </div>

          {isTemplate && (
            <div className="form-section">
              <h4>排序设置</h4>
              
              <div className="form-group">
                <label htmlFor="order">排序序号</label>
                <input
                  type="number"
                  id="order"
                  value={formData.order}
                  onChange={e => handleFieldChange('order', parseInt(e.target.value) || 1)}
                  min="1"
                  className={errors.order ? 'error' : ''}
                />
                {errors.order && <span className="error-text">{errors.order}</span>}
                <small className="help-text">
                  控制节点在时间轴中的显示顺序
                </small>
              </div>
            </div>
          )}

          {!isTemplate && (
            <>
              <div className="form-section">
                <h4>状态设置</h4>
                
                <div className="form-group">
                  <label htmlFor="priority">优先级</label>
                  <select
                    id="priority"
                    value={formData.priority}
                    onChange={e => handleFieldChange('priority', e.target.value)}
                  >
                    <option value="low">低</option>
                    <option value="medium">中</option>
                    <option value="high">高</option>
                    <option value="urgent">紧急</option>
                  </select>
                </div>
                
                <div className="form-group">
                  <label htmlFor="status">状态</label>
                  <select
                    id="status"
                    value={formData.status}
                    onChange={e => handleFieldChange('status', e.target.value)}
                  >
                    <option value="pending">待处理</option>
                    <option value="in_progress">进行中</option>
                    <option value="completed">已完成</option>
                    <option value="cancelled">已取消</option>
                  </select>
                </div>
              </div>

              <div className="form-section">
                <h4>备注</h4>
                
                <div className="form-group">
                  <label htmlFor="notes">执行备注</label>
                  <textarea
                    id="notes"
                    value={formData.notes}
                    onChange={e => handleFieldChange('notes', e.target.value)}
                    placeholder="记录执行过程中的重要信息"
                    rows={3}
                  />
                </div>
              </div>
            </>
          )}
        </div>
        
        <div className="modal-footer">
          <button className="btn btn-outline" onClick={handleClose}>
            取消
          </button>
          <button className="btn btn-primary" onClick={handleSave}>
            保存
          </button>
        </div>
      </div>
    </div>
  );
};

export default NodeEditModal;