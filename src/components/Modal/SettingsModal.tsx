"use client";

/**
 * SettingsModal
 * Modal for managing application settings
 */

import React, { useState, useEffect } from "react";
import ModalBase from "./ModalBase";
import { useAppContext } from "../../contexts/AppContext";
import Switch from "@mui/material/Switch";
import { Settings } from "@/types";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/defaults";

/**
 * Only the settings this form actually edits. It used to mirror the whole
 * Settings object, including four fields (autoSave, defaultPromptName,
 * defaultSectionType, theme) that had no control — they were read in and
 * written back unchanged, which read as if the form owned them.
 * `updateSettings` merges, so leaving them out leaves them alone.
 */
type SettingsFormData = Pick<Settings, "markdownPromptingEnabled" | "systemPrompt">;

const SettingsModal: React.FC = () => {
  const {
    settings,
    updateSettings,
    isSettingsModalOpen,
    setSettingsModalOpen
  } = useAppContext();

  const [formData, setFormData] = useState<SettingsFormData>({
    markdownPromptingEnabled: false,
    systemPrompt: "",
  });

  // Update form data when settings change or modal opens
  useEffect(() => {
    if (isSettingsModalOpen) {
      setFormData({
        markdownPromptingEnabled: settings.markdownPromptingEnabled,
        systemPrompt: settings.systemPrompt,
      });
    }
  }, [settings, isSettingsModalOpen]);

  // Reset system prompt to default
  const handleResetSystemPrompt = () => {
    setFormData(prev => ({ ...prev, systemPrompt: DEFAULT_SYSTEM_PROMPT }));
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
          <h4>Markdown Component Prompting System</h4>
          <p>Systematic method for structuring sectioned prompts for increased understanding. See a more in depth explanation <a href="https://github.com/falktravis/Prompt-Builder/discussions/1">here</a>.</p>
          <label className="settings-toggle">
            <span>Markdown Component Prompting System</span>
            <Switch
              checked={formData.markdownPromptingEnabled}
              onChange={(e) => setFormData({ ...formData, markdownPromptingEnabled: e.target.checked })}
              color="primary"
            />
          </label>
        </div>

        <div className="form-group">
          <div className="system-prompt-header">
            <label htmlFor="systemPrompt">System Prompt:</label>
            <button className="reset-default-btn" type="button" onClick={handleResetSystemPrompt}>Reset to Default</button>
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
          <button type="button" onClick={() => setSettingsModalOpen(false)}>Cancel</button>
          <button type="submit" className="primary">Save Changes</button>
        </div>
      </form>
    </ModalBase>
  );
};

export default SettingsModal;