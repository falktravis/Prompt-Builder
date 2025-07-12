"use client";

/**
 * SettingsModal
 * Modal for managing application settings
 */

import React, { useState, useEffect } from "react";
import { Button, Switch, Typography } from "antd";
import ModalBase from "./ModalBase";
import { useAppContext } from "../../contexts/AppContext";

const SettingsModal: React.FC = () => {
  const { 
    settings,
    updateSettings,
    isSettingsModalOpen,
    setSettingsModalOpen
  } = useAppContext();

  const [formData, setFormData] = useState({
    autoSave: true,
    defaultPromptName: "",
    defaultSectionType: "instruction" as "instruction" | "role" | "context" | "format" | "style",
    theme: "dark" as "dark" | "light",
    markdownPromptingEnabled: false,
    systemPrompt: ""
  });

  // Update form data when settings change or modal opens
  useEffect(() => {
    if (isSettingsModalOpen) {
      setFormData({ ...settings });
    }
  }, [settings, isSettingsModalOpen]);

  // Reset system prompt to default
  const handleResetSystemPrompt = () => {
    setFormData(prev => ({
      ...prev,
      systemPrompt: "# Prompt Structure/System Guide\n\nThis document outlines a structured request format for the following prompt. Each section of the prompt is clearly marked with a markdown heading that indicates both the section type and title.\n\n## Section Types\n\n### **Role** \nDefines the expertise, perspective, or character you will adopt. You will embody this role completely while processing and responding to the prompt.\n\n### **Context** \nProvides essential background information and situational details needed for you to understand the task. All context is critical for generating an appropriate response.\n\n### **Instructions** \nSpecifies the exact deliverables and actions required. This section defines success criteria and should be followed precisely.\n\n### **Style** \nEstablishes guidelines for your style in formulating a response. Your response should consistently adhere to these stylistic guidelines.\n\n### **Format** \nDetails the structural requirements for the output, including organization, layout, and presentation specifications.\n\n## Implementation\n\n- Each section begins with a level-1 markdown heading: `# [Type]: [Title]`\n- You will thoroughly process all sections before producing a response\n- You must prioritize following instructions precisely while maintaining the specified role, context awareness, style, and format\n\nWhat follows is the prompt using the outlined system and formatting."
    }));
  };

  // Submit handler
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(formData);
    setSettingsModalOpen(false);
  };

  return (
    <ModalBase
      isOpen={isSettingsModalOpen}
      onClose={() => setSettingsModalOpen(false)}
      title="Settings"
      className="settings-modal"
    >
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <Typography.Title level={4}>Markdown Component Prompting System</Typography.Title>
          <Typography.Paragraph>Systematic method for structuring sectioned prompts for increased understanding. See a more in depth explanation <Typography.Link href="https://github.com/falktravis/Prompt-Builder/discussions/1" target="_blank">here</Typography.Link>.</Typography.Paragraph>
          <label className="settings-toggle">
            <Typography.Text>Markdown Component Prompting System</Typography.Text>
            <Switch
              checked={formData.markdownPromptingEnabled}
              onChange={(checked) => setFormData({ ...formData, markdownPromptingEnabled: checked })}
            />
          </label>
        </div>

        <div className="form-group">
          <div className="system-prompt-header">
            <label htmlFor="systemPrompt">System Prompt:</label>
            <Button type="text" size="small" onClick={handleResetSystemPrompt}>Reset to Default</Button>
          </div>
          <textarea
            id="systemPrompt"
            name="systemPrompt"
            value={formData.systemPrompt}
            onChange={(e) => setFormData({ ...formData, systemPrompt: e.target.value })}
            rows={5}
            placeholder="Optional system prompt to include..."
          />
        </div>

        <div className="form-actions">
          <Button type="default" onClick={() => setSettingsModalOpen(false)}>Cancel</Button>
          <Button type="primary" htmlType="submit">Save Changes</Button>
        </div>
      </form>
    </ModalBase>
  );
};

export default SettingsModal;