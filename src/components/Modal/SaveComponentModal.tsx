"use client";

/**
 * SaveComponentModal
 * Saves a prompt section into the component library as a new component,
 * either into an existing folder or a brand-new one.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import ModalBase from "./ModalBase";
import { useTreeContext } from "../../contexts/TreeContext";
import { ComponentType, FolderType, TreeNode } from "../../types";
import { getTypeLabel, SectionTypeValue } from "../../lib/frameworks";

const NEW_FOLDER_VALUE = "__new_folder__";

type FolderOption = { id: string; path: string };

/** Flattens the folder tree into "Parent / Child" paths for the dropdown */
const collectFolders = (nodes: TreeNode[], prefix = ""): FolderOption[] => {
  const folders: FolderOption[] = [];
  nodes.forEach(node => {
    if (node.type !== "folder") return;
    const path = prefix ? `${prefix} / ${node.name}` : node.name;
    folders.push({ id: node.id, path });
    folders.push(...collectFolders(node.children, path));
  });
  return folders;
};

interface SaveComponentModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Prefilled component name */
  defaultName: string;
  content: string;
  componentType: SectionTypeValue;
  /** Called with the newly created library component */
  onSaved: (component: ComponentType) => void;
}

const SaveComponentModal: React.FC<SaveComponentModalProps> = ({
  isOpen,
  onClose,
  defaultName,
  content,
  componentType,
  onSaved,
}) => {
  const { treeData, createComponentInLibrary } = useTreeContext();

  const folders = useMemo(() => collectFolders(treeData as FolderType[]), [treeData]);

  const [name, setName] = useState(defaultName);
  const [folderValue, setFolderValue] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [error, setError] = useState("");

  // `folders` is read only to pick an initial selection. Through a ref, so that
  // a library change while the dialog is open cannot reset a folder the user has
  // already chosen.
  const foldersRef = useRef(folders);
  foldersRef.current = folders;

  // Reset the form each time the dialog opens
  useEffect(() => {
    if (isOpen) {
      setName(defaultName);
      setFolderValue(foldersRef.current[0]?.id ?? "");
      setNewFolderName("");
      setError("");
    }
  }, [isOpen, defaultName]);

  const isNewFolder = folderValue === NEW_FOLDER_VALUE;

  const handleSave = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Give the component a name.");
      return;
    }
    if (isNewFolder && !newFolderName.trim()) {
      setError("Give the new folder a name.");
      return;
    }

    const created = createComponentInLibrary({
      component: { name: trimmedName, content, componentType },
      folderId: isNewFolder ? undefined : folderValue,
      newFolderName: isNewFolder ? newFolderName : undefined,
    });

    if (!created) {
      setError("Could not save to the library. Try again.");
      return;
    }

    onSaved(created);
    onClose();
  };

  return (
    <ModalBase isOpen={isOpen} onClose={onClose} title="Save component to library">
      <div className="save-component-modal">
        {error && <div className="error-message">{error}</div>}

        <div className="form-group">
          <label htmlFor="save-component-name">Name</label>
          <input
            id="save-component-name"
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); setError(""); }}
            placeholder="Component name"
          />
        </div>

        <div className="form-group">
          <label htmlFor="save-component-folder">Folder</label>
          <select
            id="save-component-folder"
            value={folderValue}
            onChange={(e) => { setFolderValue(e.target.value); setError(""); }}
          >
            {folders.map(folder => (
              <option key={folder.id} value={folder.id}>{folder.path}</option>
            ))}
            <option value={NEW_FOLDER_VALUE}>＋ New folder…</option>
          </select>
        </div>

        {isNewFolder && (
          <div className="form-group">
            <label htmlFor="save-component-new-folder">New folder name</label>
            <input
              id="save-component-new-folder"
              type="text"
              value={newFolderName}
              onChange={(e) => { setNewFolderName(e.target.value); setError(""); }}
              placeholder="Folder name"
            />
            <span className="field-hint">Created at the top level of the library.</span>
          </div>
        )}

        <p className="save-component-summary">
          Saving as <strong>{getTypeLabel(componentType)}</strong>
        </p>

        <div className="form-actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="button" className="primary" onClick={handleSave}>Save</button>
        </div>
      </div>
    </ModalBase>
  );
};

export default SaveComponentModal;
