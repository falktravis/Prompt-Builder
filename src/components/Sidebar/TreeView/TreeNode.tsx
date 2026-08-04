'use client';

/**
 * TreeNode component
 * Renders an individual node (folder or component) in the tree view
 *
 * Everything except the node itself comes from TreeContext or from the small
 * add-folder context below. It used to arrive as ~14 props threaded through
 * Sidebar → TreeView → TreeNode and then recursively down every level.
 */

import React, { useState } from "react";
import { FolderType, TreeNode, ComponentType } from "@/types";
import { getAllComponentsFromFolder } from "@/utils/treeUtils";
import { getTypeColor } from "@/lib/frameworks";
import { useTreeContext } from "@/contexts/TreeContext";
import ConfirmModal from "@/components/Modal/ConfirmModal";
import FolderIcon from '@mui/icons-material/Folder';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import DeleteIcon from '@mui/icons-material/Delete';
import CreateNewFolderIcon from '@mui/icons-material/CreateNewFolder';
import NoteAddIcon from '@mui/icons-material/NoteAdd';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ComponentIcon from "./ComponentIcon";
import { useTreeViewContext } from "./TreeViewContext";

// Constants
const INDENT = 20;

interface TreeNodeProps {
  node: TreeNode;
  level: number;
}

const TreeNodeComponent: React.FC<TreeNodeProps> = ({ node, level }) => {
  const {
    selectedNode,
    setSelectedNode,
    handleDeleteNode,
    handleToggleFolderExpand,
    handleMoveNodeUp,
    handleMoveNodeDown,
  } = useTreeContext();

  const {
    isAddingFolder,
    newFolderName,
    setNewFolderName,
    newFolderInputRef,
    handleKeyDown,
    submitNewFolder,
    startAddFolder,
    openAddComponentModal,
    openEditComponentModal,
  } = useTreeViewContext();

  const isFolder = node.type === "folder";
  const isComponent = node.type === "component";
  const isExpanded = isFolder && (node as FolderType).expanded; // Changed
  const isSelected = selectedNode && selectedNode.id === node.id;
  const [isHovering, setIsHovering] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  // Toggle folder expansion
  const toggleExpand = () => {
    if (!isFolder) return;
    handleToggleFolderExpand(node.id); // Changed
  };

  // Handle node selection
  const handleNodeClick = () => {
    setSelectedNode(node);

    if (node.type === "folder") {
      toggleExpand();
    }
    else if (node.type === "component") {
      openEditComponentModal(node);
    }
  };

  // Handle drag start
  const handleDragStart = (e: React.DragEvent) => {
    if (isComponent) {
      // Single component drag - keep original format for backward compatibility
      e.stopPropagation();
      const component = node as ComponentType;
      e.dataTransfer.setData("application/json", JSON.stringify(component));
      e.dataTransfer.effectAllowed = "move";
      document.body.classList.add('is-dragging-something');

      // Custom drag preview for component
      const dragPreview = document.createElement("div");
      // Colour comes from the frameworks registry, so a component of any type
      // (including ones added after this code was written) gets its real colour
      // instead of falling back to nothing
      dragPreview.className = "dragging-component";
      dragPreview.style.setProperty("--drag-color", getTypeColor(component.componentType));
      dragPreview.textContent = node.name;
      document.body.appendChild(dragPreview);
      e.dataTransfer.setDragImage(dragPreview, 0, 0);
      setTimeout(() => {
        document.body.removeChild(dragPreview);
      }, 0);
    } else {
      // Folder drag - collect all components recursively
      const allComponents = getAllComponentsFromFolder(node);

      if (allComponents.length === 0) {
        // No components in folder, prevent drag
        e.preventDefault();
        return;
      }

      e.stopPropagation();
      e.dataTransfer.setData("application/json", JSON.stringify({
        dragType: "folder",
        folderName: node.name,
        components: allComponents
      }));
      e.dataTransfer.effectAllowed = "move";
      document.body.classList.add('is-dragging-something');

      // Custom drag preview for folder
      const dragPreview = document.createElement("div");
      dragPreview.className = "dragging-component dragging-component-folder";
      dragPreview.textContent = `${node.name} (${allComponents.length} component${allComponents.length !== 1 ? 's' : ''})`;
      document.body.appendChild(dragPreview);
      e.dataTransfer.setDragImage(dragPreview, 0, 0);
      setTimeout(() => {
        document.body.removeChild(dragPreview);
      }, 0);
    }
  };

  const handleDragEnd = (e: React.DragEvent) => {
    e.stopPropagation();
    document.body.classList.remove('is-dragging-something'); // Remove global cursor style
    // Clean up drag preview if it was created and not removed by timeout (though timeout should handle it)
    const existingPreview = document.querySelector('.dragging-component');
    if (existingPreview && existingPreview.parentNode === document.body) {
      document.body.removeChild(existingPreview);
    }
  };

  // Handle drag over
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isFolder) return;

    e.dataTransfer.dropEffect = "move";
    setIsHovering(true);
  };

  // Handle drag leave
  const handleDragLeave = () => {
    setIsHovering(false);
  };

  // Handle drop
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsHovering(false);
    if (isFolder) {
      // Data might be stringified JSON or just the ID. Assuming ID for now.
      const draggedData = e.dataTransfer.getData("application/json") || e.dataTransfer.getData("text/plain");
      let draggedNodeId: string | null = null;
      try {
        const parsedData = JSON.parse(draggedData);
        draggedNodeId = parsedData.id || parsedData; // Handle if it's an object with id or just the id string
      } catch {
        draggedNodeId = draggedData; // Fallback if not JSON
      }

      if (!draggedNodeId || draggedNodeId === node.id) return;

      // Dispatch custom event with string IDs; typed via src/types/events.ts
      window.dispatchEvent(new CustomEvent("node-dropped", {
        detail: { draggedNodeId, targetNodeId: node.id }, // node.id is already string
      }));
    }
  };

  // Delete confirmation — the app's own dialog rather than window.confirm, which
  // blocked the thread and ignored the app's styling
  const requestDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsConfirmingDelete(true);
  };

  return (
    <div>
      <div
        className={`tree-node ${isSelected ? "selected" : ""} ${
          isHovering ? "hover" : ""
        }`}
        style={{ paddingLeft: `${level * INDENT}px` }}
        onClick={handleNodeClick}
        onDragStart={handleDragStart} // Both components and folders can be dragged to sections
        onDragEnd={handleDragEnd} // Both components and folders need drag end
        onDragOver={handleDragOver} // Keep for folder reordering if used
        onDragLeave={handleDragLeave} // Keep for folder reordering if used
        onDrop={isFolder ? handleDrop : undefined} // Keep for folder reordering if used
        draggable={true} // Both components and folders are draggable
      >
        <div className="node-content">
          {isFolder ? (
            <div className="node-icon">
              {isExpanded ? <FolderOpenIcon /> : <FolderIcon />}
            </div>
          ) : (
            <div className="node-icon">
              <ComponentIcon componentType={(node as ComponentType).componentType} />
            </div>
          )}
          <span className="node-name">{node.name}</span>

          {/* Move actions (up/down) */}
          <div className="node-move-actions">
            <button
              className="action-btn move-up-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleMoveNodeUp(node.id);
              }}
              title="Move Up"
            >
              <ArrowUpwardIcon sx={{fontSize: 16}} />
            </button>
            <button
              className="action-btn move-down-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleMoveNodeDown(node.id);
              }}
              title="Move Down"
            >
              <ArrowDownwardIcon sx={{fontSize: 16}} />
            </button>
          </div>

          {/* Folder actions */}
          {isFolder && (
            <div className="node-actions">
              <button
                className="action-btn add-folder-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  startAddFolder(node.id);
                }}
                title="Add Folder"
              >
                <CreateNewFolderIcon sx={{fontSize: 16}} />
              </button>
              <button
                className="action-btn add-component-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  openAddComponentModal(node.id);
                }}
                title="Add Component"
              >
                <NoteAddIcon sx={{fontSize: 16}} />
              </button>
              <button
                className="action-btn delete-btn"
                onClick={requestDelete}
                title="Delete Folder"
              >
                <DeleteIcon sx={{fontSize: 16}} />
              </button>
            </div>
          )}

          {/* Component actions */}
          {!isFolder && (
            <div className="node-actions">
              <button
                className="action-btn delete-btn"
                onClick={requestDelete}
                title="Delete Component"
              >
                <DeleteIcon sx={{fontSize: 16}} />
              </button>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={isConfirmingDelete}
        title={isFolder ? "Delete folder" : "Delete component"}
        message={
          isFolder
            ? <>Delete <strong>{node.name}</strong> and everything inside it? This cannot be undone.</>
            : <>Delete <strong>{node.name}</strong>? This cannot be undone.</>
        }
        onConfirm={() => {
          setIsConfirmingDelete(false);
          handleDeleteNode(node.id);
        }}
        onCancel={() => setIsConfirmingDelete(false)}
      />

      {/* New folder input */}
      {isAddingFolder === node.id && (
        <div
          className="new-folder-input-container"
          style={{ paddingLeft: `${(level + 1) * INDENT}px` }}
        >
          <input
            ref={newFolderInputRef}
            type="text"
            className="new-folder-input"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={submitNewFolder}
            placeholder="Folder name..."
          />
        </div>
      )}

      {/* Render children if expanded */}
      {isFolder && isExpanded && (node as FolderType).children.map((child) => (
        <TreeNodeComponent key={child.id} node={child} level={level + 1} />
      ))}
    </div>
  );
};

export default React.memo(TreeNodeComponent);
