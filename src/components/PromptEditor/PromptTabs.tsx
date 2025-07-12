'use client';

/**
 * PromptTabs component
 * Tab navigation between different prompts
 */

import React from "react";
import { Button } from "antd";
import { PlusOutlined, CloseOutlined, CopyOutlined } from "@ant-design/icons";
import { Prompt } from "@/types";
import { usePromptContext } from "@/contexts/PromptContext";

interface PromptTabsProps {
  prompts: Prompt[];
  activePromptId: string | null; // Changed from number
  setActivePromptId: (id: string) => void; // Changed from number
  editingPromptName: string | null; // Changed from number
  editingPromptNameValue: string;
  setEditingPromptNameValue: (value: string) => void;
  startEditingPromptName: (id: string, name: string) => void; // Changed from number
  savePromptName: (id: string) => void; // Changed from number
}

const PromptTabs: React.FC<PromptTabsProps> = ({
  prompts,
  activePromptId,
  setActivePromptId,
  editingPromptName,
  editingPromptNameValue,
  setEditingPromptNameValue,
  startEditingPromptName,
  savePromptName,
}) => {
  const { addPrompt, deletePrompt, duplicatePrompt } = usePromptContext(); // Add duplicatePrompt

  // Handle adding a new prompt
  const handleAddPrompt = async () => {
    try {
      const newPrompt = await addPrompt(); // Handle the Promise
      setActivePromptId(newPrompt.id); // newPrompt.id is string
    } catch (error) {
      console.error("Failed to add prompt:", error);
    }
  };

  // Handle deleting a prompt
  const handleDeletePrompt = (promptId: string, e: React.MouseEvent) => { // Changed promptId to string
    e.stopPropagation();
    
    if (prompts.length <= 1) {
      alert("Cannot delete the only prompt. Create another prompt first.");
      return;
    }
    deletePrompt(promptId); // deletePrompt expects string
  };

  // Handle duplicating the current prompt
  const handleDuplicatePrompt = async () => {
    if (activePromptId === null) {
      // This case should ideally be prevented by disabling the button if no prompt is active,
      // but as a fallback, an alert can be shown or it can simply do nothing.
      alert("No active prompt to duplicate."); 
      return;
    }
    try {
      // The duplicatePrompt function in the context now handles setting the new prompt as active.
      await duplicatePrompt(activePromptId); // activePromptId is string | null, duplicatePrompt expects string
    } catch (error) {
      console.error("Failed to duplicate prompt:", error);
    }
  };

  // Handle key presses in prompt name edit input
  const handleKeyDown = (e: React.KeyboardEvent, promptId: string) => { // Changed promptId to string
    if (e.key === "Enter") {
      savePromptName(promptId);
    } else if (e.key === "Escape") {
      // Cancel editing
      startEditingPromptName("", ""); // Pass empty strings or handle appropriately
    }
  };

  return (
    <div className="prompt-tabs">
      {prompts.map((prompt, index) => { // Added index to map
        const activeIndex = prompts.findIndex(p => p.id === activePromptId);
        let tabClassName = "prompt-tab";

        if (activePromptId === prompt.id) {
          tabClassName += " active";
        } else if (activeIndex !== -1 && index === activeIndex + 1) {
          tabClassName += " next-tab";
        }

        return (
          <div
            key={prompt.id}
            className={tabClassName} // Use dynamically constructed class name
            onClick={() => setActivePromptId(prompt.id)}
          >
            {editingPromptName === prompt.id ? (
              <input
                type="text"
                value={editingPromptNameValue}
                onChange={(e) => setEditingPromptNameValue(e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, prompt.id)}
                onBlur={() => savePromptName(prompt.id)}
                onClick={(e) => e.stopPropagation()}
                autoFocus
              />
            ) : (
              <>
                <span className="prompt-name">{prompt.name}</span>
                <div className="tab-actions">
                  <Button
                    type="text"
                    size="small"
                    icon={<CloseOutlined />}
                    className="action-btn delete-btn"
                    onClick={(e) => handleDeletePrompt(prompt.id, e)}
                    title="Delete Prompt"
                  />
                </div>
              </>
            )}
          </div>
        );
      })}
      
      <div className="prompt-tab-actions">
        <Button
          type="text"
          size="small"
          icon={<PlusOutlined />}
          className="add-prompt-tab" 
          onClick={handleAddPrompt} 
          title="Add New Prompt"
        />
        <Button
          type="text"
          size="small"
          icon={<CopyOutlined />}
          className="duplicate-prompt-tab"
          onClick={handleDuplicatePrompt}
          title="Duplicate Current Prompt"
        />
      </div>
    </div>
  );
};

export default PromptTabs;