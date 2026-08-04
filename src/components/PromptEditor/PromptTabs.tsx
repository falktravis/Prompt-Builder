'use client';

/**
 * PromptTabs component
 * Tab navigation between different prompts
 */

import React, { useState } from "react";
import { Prompt } from "@/types";
import { usePromptContext } from "@/contexts/PromptContext";
import { useToast } from "@/contexts/ToastContext";
import ConfirmModal from "@/components/Modal/ConfirmModal";
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy'; // Add this line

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
  const { showToast } = useToast();

  /** The prompt awaiting delete confirmation, or null */
  const [promptPendingDelete, setPromptPendingDelete] = useState<Prompt | null>(null);

  // Handle adding a new prompt (no blank starter section)
  const handleAddPrompt = async () => {
    try {
      const newPrompt = await addPrompt(undefined, { sections: [] });
      setActivePromptId(newPrompt.id); // newPrompt.id is string
    } catch {
      // addPrompt has already rolled back its optimistic insert
      showToast("Could not create the prompt. Check that the server is running.");
    }
  };

  // Closing a tab used to delete the prompt outright; it now asks first, with
  // the same dialog the library uses
  const handleDeletePrompt = (prompt: Prompt, e: React.MouseEvent) => {
    e.stopPropagation();

    if (prompts.length <= 1) {
      showToast("Cannot delete the only prompt. Create another prompt first.", "info");
      return;
    }
    setPromptPendingDelete(prompt);
  };

  // Handle duplicating the current prompt
  const handleDuplicatePrompt = async () => {
    if (activePromptId === null) {
      showToast("No active prompt to duplicate.", "info");
      return;
    }
    try {
      // The duplicatePrompt function in the context handles setting the new prompt as active.
      await duplicatePrompt(activePromptId);
    } catch {
      showToast("Could not duplicate the prompt. Check that the server is running.");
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
                  <button
                    className="action-btn delete-btn"
                    onClick={(e) => handleDeletePrompt(prompt, e)}
                    title="Delete Prompt"
                  >
                    <CloseIcon fontSize="small" />
                  </button>
                </div>
              </>
            )}
          </div>
        );
      })}
      
      <div className="prompt-tab-actions">
        <div 
          className="add-prompt-tab" 
          onClick={handleAddPrompt} 
          title="Add New Prompt" // Added title
        >
          <AddIcon />
        </div>
        <div 
          className="duplicate-prompt-tab" // New class for styling
          onClick={handleDuplicatePrompt}
          title="Duplicate Current Prompt" // Added title
        >
          <ContentCopyIcon />
        </div>
      </div>

      <ConfirmModal
        isOpen={promptPendingDelete !== null}
        title="Delete prompt"
        message={
          <>Delete <strong>{promptPendingDelete?.name}</strong> and all of its sections? This cannot be undone.</>
        }
        onConfirm={() => {
          if (promptPendingDelete) deletePrompt(promptPendingDelete.id);
          setPromptPendingDelete(null);
        }}
        onCancel={() => setPromptPendingDelete(null)}
      />
    </div>
  );
};

export default PromptTabs;