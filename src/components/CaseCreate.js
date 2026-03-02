import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import TemplateService from '../services/templateService';
import CaseService from '../services/caseService';
import LoadingScreen from './LoadingScreen';
import TemplateEditor from './TemplateEditor';
import './CaseCreate.css';

const CaseCreate = () => {
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // 步骤1：模板选择
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  
  // 步骤2：案件信息
  const [caseInfo, setCaseInfo] = useState({
    case_name: '',
    case_number: '',
    client_info: '',
    assigned_to: '默认用户',
    tags: []
  });

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      setLoading(true);
      const templateList = await TemplateService.getTemplates();
      setTemplates(templateList);
      setError(null);
    } catch (err) {
      console.error('加载模板失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTemplateSelect = (template) => {
    setSelectedTemplate(template);
  };

  const handleNextStep = () => {
    if (currentStep === 1 && selectedTemplate) {
      setCurrentStep(2);
    }
  };

  const handlePrevStep = () => {
    if (currentStep === 2) {
      setCurrentStep(1);
    }
  };

  const handleCaseInfoChange = (field, value) => {
    setCaseInfo(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleTagsChange = (tagsString) => {
    const tags = tagsString.split(',').map(tag => tag.trim()).filter(tag => tag);
    setCaseInfo(prev => ({
      ...prev,
      tags
    }));
  };

  const handleCreateCase = async () => {
    try {
      setLoading(true);
      
      const newCaseData = {
        ...caseInfo,
        case_type: selectedTemplate.case_type,
        template_id: selectedTemplate.id
      };
      
      const caseId = await CaseService.createCase(newCaseData);
      
      // 创建成功后跳转到案件详情页
      navigate(`/cases/${caseId}`);
    } catch (err) {
      console.error('创建案件失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading && templates.length === 0) {
    return <LoadingScreen message="加载模板中..." />;
  }

  return (
    <div className="case-create">
      {/* 页面头部 */}
      <div className="case-create-header">
        <div className="header-left">
          <button onClick={() => navigate('/cases')} className="btn btn-secondary">
            ← 返回列表
          </button>
          <div className="create-title">
            <h2>新建案件</h2>
            <div className="step-indicator">
              <span className={`step ${currentStep >= 1 ? 'active' : ''}`}>1</span>
              <span className="step-divider"></span>
              <span className={`step ${currentStep >= 2 ? 'active' : ''}`}>2</span>
            </div>
          </div>
        </div>
      </div>

      <div className="case-create-content">
        {error && (
          <div className="error-banner">
            <span>⚠️ {error}</span>
            <button onClick={() => setError(null)} className="error-close">✕</button>
          </div>
        )}

        {currentStep === 1 && (
          <TemplateSelection
            templates={templates}
            selectedTemplate={selectedTemplate}
            onSelect={handleTemplateSelect}
            onNext={handleNextStep}
          />
        )}

        {currentStep === 2 && (
          <CaseInfoForm
            caseInfo={caseInfo}
            selectedTemplate={selectedTemplate}
            onChange={handleCaseInfoChange}
            onTagsChange={handleTagsChange}
            onPrev={handlePrevStep}
            onCreate={handleCreateCase}
            loading={loading}
          />
        )}
      </div>
    </div>
  );
};

// 模板选择组件
const TemplateSelection = ({ templates, selectedTemplate, onSelect, onNext }) => {
  const systemTemplates = templates.filter(t => t.is_system_preset);
  const userTemplates = templates.filter(t => !t.is_system_preset);
  const [templateFileInfo, setTemplateFileInfo] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);

  // 获取模板文件信息
  useEffect(() => {
    loadTemplateFileInfo();
  }, []);

  const loadTemplateFileInfo = async () => {
    try {
      const result = await window.electronAPI.getTemplateFileInfo();
      if (result.success) {
        setTemplateFileInfo(result.data);
      }
    } catch (error) {
      console.error('获取模板文件信息失败:', error);
    }
  };

  // 导出模板配置
  const handleExportTemplates = async () => {
    try {
      setIsExporting(true);
      
      // 显示保存对话框
      const result = await window.electronAPI.showSaveDialog({
        title: '导出模板配置',
        defaultPath: 'case-templates-export.yaml',
        filters: [
          { name: 'YAML文件', extensions: ['yaml', 'yml'] },
          { name: '所有文件', extensions: ['*'] }
        ]
      });

      if (!result.canceled && result.filePath) {
        // 导出所有模板
        const exportResult = await window.electronAPI.exportTemplatesYaml(
          templates, 
          result.filePath,
          {
            version: '1.0',
            description: '律运 One 模板配置导出',
            exported_at: new Date().toISOString()
          }
        );

        if (exportResult.success) {
          await window.electronAPI.showMessageBox({
            type: 'info',
            title: '导出成功',
            message: '模板配置已成功导出',
            detail: `文件保存至: ${result.filePath}`,
            buttons: ['确定']
          });
        } else {
          throw new Error(exportResult.error);
        }
      }
    } catch (error) {
      console.error('导出模板失败:', error);
      await window.electronAPI.showMessageBox({
        type: 'error',
        title: '导出失败',
        message: '导出模板配置时发生错误',
        detail: error.message,
        buttons: ['确定']
      });
    } finally {
      setIsExporting(false);
    }
  };

  // 导入模板配置
  const handleImportTemplates = async () => {
    try {
      setIsImporting(true);
      
      // 显示打开对话框
      const result = await window.electronAPI.showOpenDialog({
        title: '导入模板配置',
        filters: [
          { name: 'YAML文件', extensions: ['yaml', 'yml'] },
          { name: '所有文件', extensions: ['*'] }
        ],
        properties: ['openFile']
      });

      if (!result.canceled && result.filePaths.length > 0) {
        const filePath = result.filePaths[0];
        
        // 先备份当前配置
        const backupResult = await window.electronAPI.backupTemplateConfig();
        
        if (backupResult.success) {
          // 导入新配置
          const importResult = await window.electronAPI.importYamlTemplates(filePath);
          
          if (importResult.success) {
            // 重新加载模板到数据库
            const reloadResult = await window.electronAPI.reloadTemplatesFromYaml();
            
            if (reloadResult.success) {
              await window.electronAPI.showMessageBox({
                type: 'info',
                title: '导入成功',
                message: '模板配置已成功导入',
                detail: `当前配置已备份至: ${backupResult.path}\n\n请刷新页面以查看新的模板配置。`,
                buttons: ['确定']
              });
              
              // 刷新页面
              window.location.reload();
            } else {
              throw new Error(reloadResult.error);
            }
          } else {
            throw new Error(importResult.error);
          }
        } else {
          throw new Error('备份当前配置失败: ' + backupResult.error);
        }
      }
    } catch (error) {
      console.error('导入模板失败:', error);
      await window.electronAPI.showMessageBox({
        type: 'error',
        title: '导入失败',
        message: '导入模板配置时发生错误',
        detail: error.message,
        buttons: ['确定']
      });
    } finally {
      setIsImporting(false);
    }
  };

  // 打开可视化模板编辑器
  const handleOpenEditor = () => {
    if (!selectedTemplate) {
      alert('请先选择一个模板进行编辑');
      return;
    }
    
    // 转换模板数据格式用于编辑器
    const editorTemplate = {
      ...selectedTemplate,
      nodes_definition: selectedTemplate.nodes_definition || [],
      nodes: selectedTemplate.nodes_definition || [] // 编辑器兼容性
    };
    
    setEditingTemplate(editorTemplate);
    setShowTemplateEditor(true);
  };

  // 保存模板更改
  const handleSaveTemplate = async (updatedTemplate) => {
    try {
      // 更新YAML配置文件
      const result = await window.electronAPI.exportTemplatesYaml(
        templates.map(t => t.id === updatedTemplate.id ? updatedTemplate : t),
        null, // 使用默认路径
        {
          version: '1.0',
          description: '律运 One 模板配置 - 可视化编辑器更新',
          updated_at: new Date().toISOString()
        }
      );

      if (result.success) {
        // 重新加载模板到数据库
        const reloadResult = await window.electronAPI.reloadTemplatesFromYaml();
        
        if (reloadResult.success) {
          await window.electronAPI.showMessageBox({
            type: 'info',
            title: '保存成功',
            message: '模板已成功保存',
            detail: '模板配置已更新，请刷新页面查看最新内容。',
            buttons: ['确定']
          });
          
          // 关闭编辑器并刷新页面
          setShowTemplateEditor(false);
          setEditingTemplate(null);
          window.location.reload();
        } else {
          throw new Error('重新加载模板失败: ' + reloadResult.error);
        }
      } else {
        throw new Error('保存模板失败: ' + result.error);
      }
    } catch (error) {
      console.error('保存模板失败:', error);
      await window.electronAPI.showMessageBox({
        type: 'error',
        title: '保存失败',
        message: '保存模板时发生错误',
        detail: error.message,
        buttons: ['确定']
      });
    }
  };

  // 关闭模板编辑器
  const handleCloseTemplateEditor = () => {
    setShowTemplateEditor(false);
    setEditingTemplate(null);
  };

  // 重新加载模板
  const handleReloadTemplates = async () => {
    try {
      const result = await window.electronAPI.reloadTemplatesFromYaml();
      if (result.success) {
        await window.electronAPI.showMessageBox({
          type: 'info',
          title: '重新加载成功',
          message: '模板配置已重新加载',
          detail: '请刷新页面以查看最新的模板配置。',
          buttons: ['确定']
        });
        window.location.reload();
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('重新加载模板失败:', error);
      await window.electronAPI.showMessageBox({
        type: 'error',
        title: '重新加载失败',
        message: '重新加载模板配置时发生错误',
        detail: error.message,
        buttons: ['确定']
      });
    }
  };

  return (
    <div className="template-selection">
      <div className="selection-header">
        <div className="header-content">
          <div className="header-text">
            <h3>选择案件模板</h3>
            <p>选择一个合适的模板来快速创建案件时间轴</p>
          </div>
          
          {/* 模板管理工具栏 */}
          <div className="template-toolbar">
            <div className="template-file-info">
              {templateFileInfo && templateFileInfo.exists && (
                <span className="file-info-text">
                  配置文件: {templateFileInfo.modified ? new Date(templateFileInfo.modified).toLocaleString('zh-CN') : '未知时间'}
                </span>
              )}
            </div>
            
            <div className="template-actions">
              <button 
                className="btn btn-secondary btn-small"
                onClick={handleExportTemplates}
                disabled={isExporting}
                title="导出当前模板配置为YAML文件"
              >
                {isExporting ? '导出中...' : '📤 导出'}
              </button>
              
              <button 
                className="btn btn-secondary btn-small"
                onClick={handleImportTemplates}
                disabled={isImporting}
                title="从YAML文件导入模板配置"
              >
                {isImporting ? '导入中...' : '📥 导入'}
              </button>
              
              <button 
                className="btn btn-outline btn-small"
                onClick={handleOpenEditor}
                title="打开可视化编辑器编辑选中的模板"
                disabled={!selectedTemplate}
              >
                ✏️ 编辑模板
              </button>
              
              <button 
                className="btn btn-outline btn-small"
                onClick={handleReloadTemplates}
                title="重新加载模板配置文件"
              >
                🔄 重新加载
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 系统预设模板 */}
      {systemTemplates.length > 0 && (
        <div className="template-section">
          <h4>系统预设模板</h4>
          <div className="template-grid">
            {systemTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                isSelected={selectedTemplate?.id === template.id}
                onSelect={onSelect}
              />
            ))}
          </div>
        </div>
      )}

      {/* 用户自定义模板 */}
      {userTemplates.length > 0 && (
        <div className="template-section">
          <h4>我的模板</h4>
          <div className="template-grid">
            {userTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                isSelected={selectedTemplate?.id === template.id}
                onSelect={onSelect}
              />
            ))}
          </div>
        </div>
      )}

      {templates.length === 0 && (
        <div className="empty-templates">
          <div className="empty-icon">📋</div>
          <h4>暂无可用模板</h4>
          <p>请联系管理员添加案件模板</p>
        </div>
      )}

      <div className="selection-actions">
        <button 
          className="btn btn-primary"
          onClick={onNext}
          disabled={!selectedTemplate}
        >
          下一步 →
        </button>
      </div>

      {/* 可视化模板编辑器 */}
      <TemplateEditor
        template={editingTemplate}
        isOpen={showTemplateEditor}
        onClose={handleCloseTemplateEditor}
        onSave={handleSaveTemplate}
      />
    </div>
  );
};

// 模板卡片组件
const TemplateCard = ({ template, isSelected, onSelect }) => {
  return (
    <div 
      className={`template-card ${isSelected ? 'selected' : ''}`}
      onClick={() => onSelect(template)}
    >
      <div className="template-header">
        <h5>{template.name}</h5>
        {template.is_system_preset && (
          <span className="system-badge">系统</span>
        )}
      </div>
      
      {template.description && (
        <p className="template-description">{template.description}</p>
      )}
      
      <div className="template-info">
        <span className="template-type">{template.case_type}</span>
        <span className="template-nodes">
          {template.nodes_definition.length} 个节点
        </span>
      </div>
      
      {isSelected && (
        <div className="selected-indicator">
          ✓ 已选择
        </div>
      )}
    </div>
  );
};

// 案件信息表单组件
const CaseInfoForm = ({ 
  caseInfo, 
  selectedTemplate, 
  onChange, 
  onTagsChange, 
  onPrev, 
  onCreate, 
  loading 
}) => {
  const handleSubmit = (e) => {
    e.preventDefault();
    onCreate();
  };

  return (
    <div className="case-info-form">
      <div className="form-header">
        <h3>录入案件信息</h3>
        <p>使用模板：<strong>{selectedTemplate.name}</strong></p>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="form-item">
            <label htmlFor="case_name">案件名称 *</label>
            <input
              type="text"
              id="case_name"
              value={caseInfo.case_name}
              onChange={(e) => onChange('case_name', e.target.value)}
              placeholder="请输入案件名称"
              required
            />
          </div>
          
          <div className="form-item">
            <label htmlFor="case_number">案号</label>
            <input
              type="text"
              id="case_number"
              value={caseInfo.case_number}
              onChange={(e) => onChange('case_number', e.target.value)}
              placeholder="请输入案号（选填）"
            />
          </div>
          
          <div className="form-item">
            <label htmlFor="assigned_to">负责人</label>
            <input
              type="text"
              id="assigned_to"
              value={caseInfo.assigned_to}
              onChange={(e) => onChange('assigned_to', e.target.value)}
              placeholder="请输入负责人"
            />
          </div>
          
          <div className="form-item full-width">
            <label htmlFor="client_info">当事人信息</label>
            <textarea
              id="client_info"
              value={caseInfo.client_info}
              onChange={(e) => onChange('client_info', e.target.value)}
              placeholder="请输入当事人相关信息（选填）"
              rows="3"
            />
          </div>
          
          <div className="form-item full-width">
            <label htmlFor="tags">标签</label>
            <input
              type="text"
              id="tags"
              value={caseInfo.tags.join(', ')}
              onChange={(e) => onTagsChange(e.target.value)}
              placeholder="请输入标签，用逗号分隔（选填）"
            />
          </div>
        </div>

        <div className="form-actions">
          <button type="button" onClick={onPrev} className="btn btn-secondary">
            ← 上一步
          </button>
          <button 
            type="submit" 
            className="btn btn-primary"
            disabled={loading || !caseInfo.case_name.trim()}
          >
            {loading ? '创建中...' : '完成创建'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CaseCreate;