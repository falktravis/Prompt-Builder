'use client';

/**
 * TreeViewContext
 *
 * The handful of things TreeNode needs that are genuinely view state rather
 * than library data: the inline "new folder" input, and the callbacks that open
 * the component modal. Everything else comes straight from TreeContext.
 *
 * Its reason for existing is the recursion — TreeNode renders TreeNode, so any
 * prop it needs has to be re-passed at every level. This keeps the recursive
 * call to `node` and `level`.
 */

import React, { createContext, useContext } from "react";
import { TreeNode } from "@/types";

export interface TreeViewContextValue {
  /** Id of the folder currently showing the inline new-folder input, or null */
  isAddingFolder: string | null;
  newFolderName: string;
  setNewFolderName: (name: string) => void;
  newFolderInputRef: React.RefObject<HTMLInputElement | null>;
  handleKeyDown: (e: React.KeyboardEvent) => void;
  submitNewFolder: () => void;
  startAddFolder: (folderId: string) => void;
  openAddComponentModal: (folderId: string) => void;
  openEditComponentModal: (component: TreeNode) => void;
}

const TreeViewContext = createContext<TreeViewContextValue | null>(null);

export const TreeViewProvider = TreeViewContext.Provider;

export const useTreeViewContext = (): TreeViewContextValue => {
  const value = useContext(TreeViewContext);
  if (!value) {
    throw new Error("useTreeViewContext must be used inside a TreeView");
  }
  return value;
};
