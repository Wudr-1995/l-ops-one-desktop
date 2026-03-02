import React from 'react';
import UnifiedTimelineEditor from './UnifiedTimelineEditor';

const TemplateEditor = ({ 
  template, 
  isOpen, 
  onClose, 
  onSave 
}) => {
  const handleSave = async (updatedTemplate) => {
    // 调用原有的保存逻辑
    await onSave(updatedTemplate);
  };

  return (
    <UnifiedTimelineEditor
      mode="template"
      initialData={template}
      isOpen={isOpen}
      onClose={onClose}
      onSave={handleSave}
    />
  );
};

export default TemplateEditor;