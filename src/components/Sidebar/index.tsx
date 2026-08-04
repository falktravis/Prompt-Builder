'use client';

/**
 * Sidebar component
 * Contains the tree view of folders and components
 */

import React, { useCallback, useRef, useState } from "react";
import { TreeNode, FolderType, ComponentType } from "@/types";
import { findNodeById } from "@/utils/treeUtils";
import { useTreeContext } from "@/contexts/TreeContext";
import { useAppContext } from "@/contexts/AppContext";
import { useToast } from "@/contexts/ToastContext";
import TreeView from "./TreeView";
import FileControls from "./FileControls";
import "./SideBar.scss";
import UploadFileIcon from '@mui/icons-material/UploadFile';

const Sidebar: React.FC = () => {
  const {
    treeData,
    setSelectedNode,
    setComponentBeingEdited,
    setComponentModalOpen,
    handleAddFolder,
    isTreeLoading,
  } = useTreeContext();
  const { setImportPromptPayload } = useAppContext();
  const { showToast } = useToast();

  const [isAddingFolder, setIsAddingFolder] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const newFolderInputRef = useRef<HTMLInputElement>(null);
  const mdInputRef = useRef<HTMLInputElement>(null);

  // Read a picked .md file and hand it to the import modal
  const handleMdFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setImportPromptPayload({ filename: file.name, content });
    } catch (err) {
      console.error("Failed to read markdown file:", err);
      showToast("Could not read the selected file.");
    } finally {
      if (mdInputRef.current) mdInputRef.current.value = "";
    }
  };

  // Focus input when adding a new folder
  React.useEffect(() => {
    if (isAddingFolder !== null && newFolderInputRef.current) {
      newFolderInputRef.current.focus();
    }
  }, [isAddingFolder]);

  // Start adding a new folder
  const startAddFolder = useCallback((folderId: string) => {
    setIsAddingFolder(folderId);
    setNewFolderName("");
  }, []);

  // Submit a new folder
  const submitNewFolder = useCallback(() => {
    const trimmed = newFolderName.trim();
    if (trimmed && isAddingFolder !== null) {
      handleAddFolder(isAddingFolder, trimmed);
    }
    setIsAddingFolder(null);
    setNewFolderName("");
  }, [newFolderName, isAddingFolder, handleAddFolder]);

  // Handle keyboard events when adding a folder
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      submitNewFolder();
    } else if (e.key === "Escape") {
      setIsAddingFolder(null);
    }
  }, [submitNewFolder]);

  // Open the component modal for adding a new component
  const openAddComponentModal = useCallback((folderId: string) => {
    setComponentBeingEdited(null);
    const found = findNodeById(treeData, folderId);

    if (found && found.type === "folder") {
      setSelectedNode(found);
    } else {
      setSelectedNode({ id: folderId, type: "folder", name: "Unknown Folder", children: [], expanded: false } as FolderType);
    }
    setComponentModalOpen(true);
  }, [treeData, setComponentBeingEdited, setSelectedNode, setComponentModalOpen]);

  // Open the component modal for editing an existing component
  const openEditComponentModal = useCallback((component: TreeNode) => {
    if (component.type === "component") {
      setComponentBeingEdited(component as ComponentType);
      setComponentModalOpen(true);
    }
  }, [setComponentBeingEdited, setComponentModalOpen]);

  return (
    <div id="side-bar">
      <header>
        <h2>Library</h2>
      </header>
      <div className="import-controls">
        <input
          type="file"
          accept=".md,.markdown"
          ref={mdInputRef}
          style={{ display: "none" }}
          onChange={handleMdFileChange}
        />
        <button
          className="import-prompt-btn"
          onClick={() => mdInputRef.current?.click()}
          title="Import a Markdown prompt"
        >
          <UploadFileIcon fontSize="inherit" />
          <span>Import Prompt</span>
        </button>
      </div>
      <div className="tree-container">
        {isTreeLoading ? (
          // Placeholder rows rather than an empty pane, so a slow load reads as
          // loading rather than as an empty library
          <div className="skeleton-list" role="status" aria-label="Loading component library">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="skeleton" style={{ width: `${90 - index * 8}%` }} />
            ))}
          </div>
        ) : (
          <TreeView
            isAddingFolder={isAddingFolder}
            newFolderName={newFolderName}
            setNewFolderName={setNewFolderName}
            newFolderInputRef={newFolderInputRef}
            handleKeyDown={handleKeyDown}
            submitNewFolder={submitNewFolder}
            startAddFolder={startAddFolder}
            openAddComponentModal={openAddComponentModal}
            openEditComponentModal={openEditComponentModal}
          />
        )}
      </div>
      <FileControls />
    </div>
  );
};

export default Sidebar;
