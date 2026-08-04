'use client';

/**
 * TreeView component
 * Displays the folder/component hierarchy
 *
 * Library data comes from TreeContext; the small amount of view state the nodes
 * share travels through TreeViewContext, so nothing has to be threaded through
 * the recursion.
 */

import React, { useMemo } from "react";
import { useTreeContext } from "@/contexts/TreeContext";
import TreeNodeComponent from "./TreeNode";
import { TreeViewProvider, TreeViewContextValue } from "./TreeViewContext";

type TreeViewProps = TreeViewContextValue;

const TreeView: React.FC<TreeViewProps> = (viewState) => {
  const { treeData } = useTreeContext();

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
  } = viewState;

  // Memoized so the provider value doesn't change identity on every Sidebar
  // render — TreeNode is memoized, and a fresh context value would defeat it
  const contextValue = useMemo<TreeViewContextValue>(() => ({
    isAddingFolder,
    newFolderName,
    setNewFolderName,
    newFolderInputRef,
    handleKeyDown,
    submitNewFolder,
    startAddFolder,
    openAddComponentModal,
    openEditComponentModal,
  }), [
    isAddingFolder,
    newFolderName,
    setNewFolderName,
    newFolderInputRef,
    handleKeyDown,
    submitNewFolder,
    startAddFolder,
    openAddComponentModal,
    openEditComponentModal,
  ]);

  return (
    <TreeViewProvider value={contextValue}>
      <div className="tree-view">
        {treeData.map((node) => (
          <TreeNodeComponent key={node.id} node={node} level={0} />
        ))}
      </div>
    </TreeViewProvider>
  );
};

export default TreeView;
