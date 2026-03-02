import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import CaseService from '../services/caseService';
import LoadingScreen from './LoadingScreen';
import './CaseList.css';

const CaseList = () => {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('updated_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [selectedCases, setSelectedCases] = useState(new Set());
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [isSearchBarHidden, setIsSearchBarHidden] = useState(true);

  useEffect(() => {
    loadCases();
  }, []);

  // 检测鼠标位置来控制顶部搜索栏显示/隐藏
  useEffect(() => {
    const handleMouseMove = (e) => {
      const triggerZone = 100; // 顶部100像素为触发区域
      
      // 如果鼠标在顶部触发区域，显示搜索栏
      if (e.clientY < triggerZone) {
        setIsSearchBarHidden(false);
      } else if (e.clientY > triggerZone + 50) {
        // 如果鼠标离开顶部区域50像素以上，隐藏搜索栏
        setIsSearchBarHidden(true);
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    return () => document.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // 计算筛选和排序后的案件列表
  const filteredAndSortedCases = useMemo(() => {
    let filtered = [...cases];

    // 搜索过滤
    if (searchKeyword.trim()) {
      const term = searchKeyword.toLowerCase();
      filtered = filtered.filter(caseItem => 
        caseItem.case_name.toLowerCase().includes(term) ||
        (caseItem.case_number && caseItem.case_number.toLowerCase().includes(term)) ||
        (caseItem.client_info && caseItem.client_info.toLowerCase().includes(term)) ||
        (caseItem.assigned_to && caseItem.assigned_to.toLowerCase().includes(term)) ||
        (caseItem.tags && caseItem.tags.some(tag => tag.toLowerCase().includes(term)))
      );
    }

    // 状态筛选
    if (statusFilter !== 'all') {
      filtered = filtered.filter(caseItem => caseItem.status === statusFilter);
    }

    // 类型筛选
    if (typeFilter !== 'all') {
      filtered = filtered.filter(caseItem => caseItem.case_type === typeFilter);
    }

    // 排序
    filtered.sort((a, b) => {
      let aValue, bValue;
      
      switch (sortBy) {
        case 'case_name':
          aValue = a.case_name.toLowerCase();
          bValue = b.case_name.toLowerCase();
          break;
        case 'created_at':
          aValue = new Date(a.created_at);
          bValue = new Date(b.created_at);
          break;
        case 'updated_at':
          aValue = new Date(a.updated_at);
          bValue = new Date(b.updated_at);
          break;
        case 'status':
          aValue = a.status;
          bValue = b.status;
          break;
        default:
          aValue = new Date(a.updated_at);
          bValue = new Date(b.updated_at);
      }

      if (sortOrder === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });

    return filtered;
  }, [cases, searchKeyword, statusFilter, typeFilter, sortBy, sortOrder]);

  // 计算可用的案件类型
  const availableTypes = useMemo(() => {
    const types = [...new Set(cases.map(c => c.case_type).filter(Boolean))];
    return types.sort();
  }, [cases]);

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

  const loadCases = async () => {
    try {
      setLoading(true);
      const caseList = await CaseService.getCases();
      setCases(caseList);
      setError(null);
    } catch (err) {
      console.error('加载案件失败:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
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

  const handleStatusFilter = (status) => {
    setStatusFilter(status);
  };

  const handleTypeFilter = (type) => {
    setTypeFilter(type);
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  const clearFilters = () => {
    setSearchKeyword('');
    setStatusFilter('all');
    setTypeFilter('all');
    setSortBy('updated_at');
    setSortOrder('desc');
  };

  const getSortIcon = (field) => {
    if (sortBy !== field) return '↕️';
    return sortOrder === 'asc' ? '↑' : '↓';
  };

  // 批量操作功能
  const toggleSelectionMode = () => {
    setIsSelectionMode(!isSelectionMode);
    setSelectedCases(new Set());
  };

  const toggleCaseSelection = (caseId) => {
    const newSelected = new Set(selectedCases);
    if (newSelected.has(caseId)) {
      newSelected.delete(caseId);
    } else {
      newSelected.add(caseId);
    }
    setSelectedCases(newSelected);
  };

  const selectAllCases = () => {
    if (selectedCases.size === filteredAndSortedCases.length) {
      setSelectedCases(new Set());
    } else {
      setSelectedCases(new Set(filteredAndSortedCases.map(c => c.id)));
    }
  };

  // 更新案件状态
  const updateCaseStatus = async (caseId, newStatus) => {
    try {
      await CaseService.updateCase(caseId, { status: newStatus });
      loadCases(); // 重新加载案件列表
    } catch (error) {
      console.error('更新案件状态错误:', error);
    }
  };

  // 批量更新状态
  const batchUpdateStatus = async (newStatus) => {
    if (selectedCases.size === 0) return;
    
    try {
      const promises = Array.from(selectedCases).map(caseId => 
        CaseService.updateCase(caseId, { status: newStatus })
      );
      
      await Promise.all(promises);
      loadCases(); // 重新加载案件列表
      setSelectedCases(new Set());
      setIsSelectionMode(false);
    } catch (error) {
      console.error('批量更新状态错误:', error);
    }
  };

  // 批量删除
  const batchDeleteCases = async () => {
    if (selectedCases.size === 0) return;
    
    const confirmed = window.confirm(`确定要删除选中的 ${selectedCases.size} 个案件吗？此操作不可撤销。`);
    if (!confirmed) return;
    
    try {
      const promises = Array.from(selectedCases).map(caseId => 
        CaseService.deleteCase(caseId)
      );
      
      await Promise.all(promises);
      loadCases(); // 重新加载案件列表
      setSelectedCases(new Set());
      setIsSelectionMode(false);
    } catch (error) {
      console.error('批量删除案件错误:', error);
    }
  };

  // 处理导出功能
  const handleExport = async () => {
    try {
      // 选择保存路径
      const result = await window.electronAPI.showSaveDialog({
        title: '导出案件数据',
        defaultPath: `cases_export_${new Date().toISOString().split('T')[0]}.yaml`,
        filters: [
          { name: 'YAML 文件', extensions: ['yaml', 'yml'] },
          { name: '所有文件', extensions: ['*'] }
        ]
      });

      if (result.canceled || !result.filePath) return;

      let exportResult;
      if (selectedCases.size > 0) {
        // 导出选中的案件
        const caseIds = Array.from(selectedCases);
        exportResult = await window.electronAPI.exportCasesBatch(caseIds, result.filePath);
      } else {
        // 导出全部案件
        const confirmed = window.confirm('没有选中案件，是否导出全部案件？');
        if (!confirmed) return;
        
        exportResult = await window.electronAPI.exportAllCases(result.filePath);
      }

      if (exportResult.success) {
        alert(`导出成功！\n文件保存到: ${result.filePath}`);
      } else {
        alert(`导出失败: ${exportResult.error}`);
      }
    } catch (error) {
      console.error('导出案件失败:', error);
      alert(`导出失败: ${error.message}`);
    }
  };

  // 处理导入功能
  const handleImport = async () => {
    try {
      // 选择导入文件
      const result = await window.electronAPI.showOpenDialog({
        title: '选择要导入的案件文件',
        filters: [
          { name: 'YAML 文件', extensions: ['yaml', 'yml'] },
          { name: '所有文件', extensions: ['*'] }
        ],
        properties: ['openFile']
      });

      if (result.canceled || !result.filePaths || result.filePaths.length === 0) return;

      const filePath = result.filePaths[0];
      
      // 询问是否覆盖现有案件
      // 先预检查是否有冲突
      const conflictCheck = await window.electronAPI.precheckYamlConflicts(filePath);
      
      if (!conflictCheck.success) {
        // 为预检查错误提供友好提示
        let errorMessage = conflictCheck.error;
        if (errorMessage.includes('YAML文件不存在')) {
          errorMessage = '文件不存在或无法访问，请检查文件路径';
        } else if (errorMessage.includes('YAML格式')) {
          errorMessage = 'YAML文件格式错误，请检查文件格式是否正确';
        } else if (errorMessage.includes('无效的YAML格式')) {
          errorMessage = 'YAML文件内容格式不正确，请检查文件内容';
        }
        
        alert(`预检查失败: ${errorMessage}`);
        return;
      }

      let overwrite = false;
      
      // 只有在确实存在冲突时才询问用户
      if (conflictCheck.data.hasConflicts) {
        const conflicts = conflictCheck.data.conflicts;
        const conflictList = conflicts.map(c => `• ${c.name} (ID: ${c.id})`).join('\n');
        
        overwrite = window.confirm(
          `发现 ${conflicts.length} 个案件ID冲突：\n\n${conflictList}\n\n` +
          '是否覆盖现有案件？\n\n' +
          '选择"确定"将覆盖现有案件\n' +
          '选择"取消"将跳过已存在的案件'
        );
      } else {
        console.log(`准备导入 ${conflictCheck.data.totalCases} 个案件，无ID冲突`);
      }

      // 执行导入
      const importResult = await window.electronAPI.importCasesBatch(filePath, overwrite);

      if (importResult.success) {
        const stats = importResult.data;
        
        // 根据导入结果确定标题
        let title = '';
        if (stats.success === stats.total) {
          title = '导入完成';
        } else if (stats.success === 0) {
          title = '导入失败';
        } else {
          title = '导入部分失败';
        }
        
        let message = `${title}！\n\n` +
          `总计: ${stats.total} 个案件\n` +
          `成功: ${stats.success} 个\n` +
          `跳过: ${stats.skipped} 个\n` +
          `失败: ${stats.error} 个`;

        if (stats.errors && stats.errors.length > 0) {
          message += '\n\n失败详情:\n' + stats.errors.map(err => 
            `• ${err.caseName}: ${err.error}`
          ).join('\n');
        }

        alert(message);
        
        // 强制重新加载案件列表（无论是否有成功导入的案件）
        console.log('导入完成，重新加载案件列表...');
        await loadCases();
        console.log('案件列表已重新加载，当前案件数量:', cases.length);
      } else {
        alert(`导入失败: ${importResult.error}`);
      }
    } catch (error) {
      console.error('导入案件失败:', error);
      alert(`导入失败: ${error.message}`);
    }
  };

  if (loading) {
    return <LoadingScreen message="加载案件列表中..." />;
  }

  if (error) {
    return (
      <div className="error-container">
        <div className="error-content">
          <h3>加载失败</h3>
          <p>{error}</p>
          <button onClick={loadCases} className="btn btn-primary">重试</button>
        </div>
      </div>
    );
  }

  return (
    <div className="case-list">
      {/* 顶部搜索栏 */}
      <div className={`case-search-bar ${isSearchBarHidden ? 'hidden' : 'visible'}`}>
        <div className="search-left">
          <div className="search-input-container">
            <span className="search-icon">🔍</span>
            <input
              type="text"
              className="search-input"
              placeholder="搜索案件名称、案号、当事人、负责人、标签..."
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
            />
          </div>
        </div>
        
        <div className="search-center">
          <div className="filter-group">
            <select 
              className="filter-select"
              value={statusFilter}
              onChange={(e) => handleStatusFilter(e.target.value)}
            >
              <option value="all">全部状态</option>
              <option value="active">进行中</option>
              <option value="archived">已归档</option>
              <option value="suspended">已暂停</option>
            </select>
            
            <select 
              className="filter-select"
              value={typeFilter}
              onChange={(e) => handleTypeFilter(e.target.value)}
            >
              <option value="all">全部类型</option>
              {availableTypes.map(type => (
                <option key={type} value={type}>{getCaseTypeText(type)}</option>
              ))}
            </select>
            
            {(searchKeyword || statusFilter !== 'all' || typeFilter !== 'all' || sortBy !== 'updated_at' || sortOrder !== 'desc') && (
              <button 
                className="btn btn-secondary btn-small"
                onClick={clearFilters}
                title="清除所有筛选条件"
              >
                ✕ 清除
              </button>
            )}
          </div>
        </div>
        
        <div className="search-right">
          <div className="action-buttons">
            <div className="import-export-group">
              <button 
                className="btn btn-outline btn-small"
                onClick={handleExport}
                title={selectedCases.size > 0 ? `导出选中的 ${selectedCases.size} 个案件` : '导出全部案件'}
              >
                📤 {selectedCases.size > 0 ? `导出(${selectedCases.size})` : '导出'}
              </button>
              <button 
                className="btn btn-outline btn-small"
                onClick={handleImport}
                title="从YAML文件批量导入案件"
              >
                📥 导入
              </button>
            </div>
            
            <button 
              className={`btn ${isSelectionMode ? 'btn-secondary' : 'btn-outline'}`}
              onClick={toggleSelectionMode}
            >
              {isSelectionMode ? '取消选择' : '批量操作'}
            </button>
            
            <Link to="/cases/create" className="btn btn-primary">
              <span>➕</span>
              新建案件
            </Link>
          </div>
        </div>
      </div>

      {/* 简化的状态栏 - 仅在批量选择模式时显示 */}
      {isSelectionMode && (
        <div className="batch-actions-bar">
          <div className="batch-selection">
            <label className="batch-select-all">
              <input 
                type="checkbox"
                checked={selectedCases.size === filteredAndSortedCases.length && filteredAndSortedCases.length > 0}
                onChange={selectAllCases}
              />
              已选择 {selectedCases.size} 个案件
            </label>
          </div>
          
          {selectedCases.size > 0 && (
            <div className="batch-buttons">
              <button 
                className="btn btn-small btn-success"
                onClick={() => batchUpdateStatus('active')}
              >
                设为进行中
              </button>
              <button 
                className="btn btn-small btn-secondary"
                onClick={() => batchUpdateStatus('archived')}
              >
                设为归档
              </button>
              <button 
                className="btn btn-small btn-danger"
                onClick={batchDeleteCases}
              >
                删除
              </button>
            </div>
          )}
        </div>
      )}

      {/* 案件列表 */}
      {filteredAndSortedCases.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📁</div>
          <h3>暂无案件</h3>
          <p>点击"新建案件"按钮创建您的第一个案件</p>
          <Link to="/cases/create" className="btn btn-primary">
            开始创建
          </Link>
        </div>
      ) : (
        <div className="case-grid">
          {filteredAndSortedCases.map((caseItem) => (
            <div
              key={caseItem.id}
              className={`case-card-wrapper ${isSelectionMode && selectedCases.has(caseItem.id) ? 'selected' : ''}`}
            >
              {isSelectionMode && (
                <div className="case-selection">
                  <input 
                    type="checkbox"
                    checked={selectedCases.has(caseItem.id)}
                    onChange={() => toggleCaseSelection(caseItem.id)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              )}
              
              <Link
                to={`/cases/${caseItem.id}`}
                className="case-card"
                onClick={(e) => {
                  if (isSelectionMode) {
                    e.preventDefault();
                    toggleCaseSelection(caseItem.id);
                  }
                }}
              >
                <div className="case-header">
                  <h3 className="case-name">{caseItem.case_name}</h3>
                  <div className="case-status-actions">
                    {!isSelectionMode && (
                      <select 
                        className="status-dropdown"
                        value={caseItem.status}
                        onChange={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          updateCaseStatus(caseItem.id, e.target.value);
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <option value="active">进行中</option>
                        <option value="suspended">已暂停</option>
                        <option value="archived">已归档</option>
                      </select>
                    )}
                    <span
                      className="case-status"
                      style={{ backgroundColor: getStatusColor(caseItem.status) }}
                    >
                      {getStatusText(caseItem.status)}
                    </span>
                  </div>
                </div>

              {caseItem.case_number && (
                <div className="case-info">
                  <span className="info-label">案号:</span>
                  <span className="info-value">{caseItem.case_number}</span>
                </div>
              )}

              <div className="case-info">
                <span className="info-label">类型:</span>
                <span className="info-value">{getCaseTypeText(caseItem.case_type)}</span>
              </div>

              {caseItem.client_info && (
                <div className="case-info">
                  <span className="info-label">当事人:</span>
                  <span className="info-value" title={caseItem.client_info}>
                    {caseItem.client_info.length > 30
                      ? `${caseItem.client_info.substring(0, 30)}...`
                      : caseItem.client_info
                    }
                  </span>
                </div>
              )}

              <div className="case-footer">
                <div className="case-meta">
                  <span className="meta-item">
                    <span className="meta-label">负责人:</span>
                    <span className="meta-value">{caseItem.assigned_to}</span>
                  </span>
                  <span className="meta-item">
                    <span className="meta-label">创建:</span>
                    <span className="meta-value">{formatDate(caseItem.created_at)}</span>
                  </span>
                </div>

                {caseItem.tags && caseItem.tags.length > 0 && (
                  <div className="case-tags">
                    {caseItem.tags.slice(0, 3).map((tag, index) => (
                      <span key={index} className="tag">
                        {tag}
                      </span>
                    ))}
                    {caseItem.tags.length > 3 && (
                      <span className="tag-more">+{caseItem.tags.length - 3}</span>
                    )}
                  </div>
                )}
              </div>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CaseList;