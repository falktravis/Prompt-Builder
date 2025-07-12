'use client';

/**
 * ActionBar component
 * Copy buttons and actions for prompt output
 */

import React from "react";
import { Button, Typography } from "antd";
import { CopyOutlined, PlusOutlined } from "@ant-design/icons";
import { usePromptContext } from "@/contexts/PromptContext";

interface ActionBarProps {
  activePromptId: string | null; // Changed from number
  systemPrompt: string;
  markdownEnabled: boolean;
}

const ActionBar: React.FC<ActionBarProps> = ({ 
  activePromptId, 
  systemPrompt,
  markdownEnabled 
}) => {
  const { getCompiledPromptText, addNewSectionForEditing } = usePromptContext();

  // Copy prompt to clipboard
  const copyPrompt = () => {
    if (!activePromptId) return;
    
    let promptText = getCompiledPromptText(activePromptId); // activePromptId is now string

    if (markdownEnabled && systemPrompt) {
      // If markdown is enabled, format the prompt text accordingly
      promptText = systemPrompt + "\\n\\n" + promptText;
    }

    navigator.clipboard.writeText(promptText);
  };

  // Handle adding a new section
  const handleAddNewSection = () => {
    if (activePromptId) {
      addNewSectionForEditing(activePromptId);
    }
  };

  return (
    <div className="action-bar-container"> {/* Added a container div */}
      <div className="action-bar-buttons"> {/* Group buttons for styling if needed */}
        <Button
          type="default"
          icon={<CopyOutlined />}
          onClick={copyPrompt}
          title="Copy Prompt"
        >
          <Typography.Text>Copy Prompt</Typography.Text>
        </Button>

        <Button
          type="default"
          icon={<PlusOutlined />}
          onClick={handleAddNewSection}
          title="Add New Section"
        >
          <Typography.Text>New Section</Typography.Text>
        </Button>
      </div>
    </div>
  );
};

export default ActionBar;