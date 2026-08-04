'use client';

/**
 * SectionHeader component
 * Header for an individual prompt section
 */

import React, { useState, useRef, useEffect } from "react";
import { Section } from "@/types";
import { usePromptContext } from "@/contexts/PromptContext";
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import CloseIcon from '@mui/icons-material/Close';
import {
  FRAMEWORKS,
  getFramework,
  getFrameworkForType,
  getTypeLabel,
  SectionTypeValue
} from "@/lib/frameworks";

interface SectionHeaderProps {
  section: Section;
  promptId: string;
  onToggle: () => void;
  onDelete: () => void;
  nameInputRefCallback?: (el: HTMLInputElement | null) => void; // Added for focusing
}

const SectionHeader: React.FC<SectionHeaderProps> = ({ 
  section, 
  promptId, 
  onToggle, 
  onDelete, 
  nameInputRefCallback, // Added for focusing
}) => {
  const { updateSection } = usePromptContext();
  const [isEditing, setIsEditing] = useState(section.editingHeader || false); // Initialize with section.editingHeader
  const [editName, setEditName] = useState(section.name);
  const [editType, setEditType] = useState(section.type);
  const [editFrameworkId, setEditFrameworkId] = useState(getFrameworkForType(section.type).id);
  const nameInputRef = useRef<HTMLInputElement>(null); // Ref for the name input
  const editZoneRef = useRef<HTMLDivElement>(null); // Ref for the section-edit div
  const headerInfoRef = useRef<HTMLDivElement>(null); // Ref for the section-info div

  // Effect to manage the nameInputRef callback.
  // `isEditing` stands in for "the input has mounted or unmounted" — reading
  // nameInputRef.current as a dependency does not work, because mutating a ref
  // does not re-render.
  useEffect(() => {
    if (nameInputRefCallback) {
      nameInputRefCallback(nameInputRef.current);
    }
  }, [nameInputRefCallback, isEditing]);

  // Effect to handle initial editing state based on section.editingHeader
  useEffect(() => {
    if (section.editingHeader) {
      setIsEditing(true);
      setEditName(section.editingHeaderTempName !== undefined ? section.editingHeaderTempName : section.name);
      const initialType = section.editingHeaderTempType !== undefined ? section.editingHeaderTempType : section.type;
      setEditType(initialType);
      setEditFrameworkId(getFrameworkForType(initialType).id);
      // Reset the editingHeader flag in the context once editing is initiated
      // Also clear temp names/types
      updateSection(promptId, section.id, { 
        editingHeader: false,
        editingHeaderTempName: undefined,
        editingHeaderTempType: undefined
      });
    }
  }, [section.editingHeader, section.id, promptId, section.name, section.type, updateSection, section.editingHeaderTempName, section.editingHeaderTempType]);
  
  // Effect for dynamic input width adjustment
  useEffect(() => {
    if (isEditing && nameInputRef.current) {
      nameInputRef.current.style.minWidth = '100px'; // Or from SCSS
      nameInputRef.current.style.width = 'auto'; // Reset width to allow shrinkage
      
      // Ensure styles are applied and measurements can be taken
      requestAnimationFrame(() => {
        if (nameInputRef.current) {
          const scrollWidth = nameInputRef.current.scrollWidth;
          nameInputRef.current.style.width = `${scrollWidth}px`;

          if (headerInfoRef.current) {
            const containerWidth = headerInfoRef.current.offsetWidth;
            const maxWidth = containerWidth * 0.7;
            nameInputRef.current.style.maxWidth = `${maxWidth}px`;
          }
        }
      });
    }
  }, [isEditing, editName]);

  // Effect for click outside to save.
  // saveEdit is read through a ref so the listener always sees the latest edit
  // values without the effect re-subscribing on every keystroke.
  const saveEditRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!isEditing) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (editZoneRef.current && !editZoneRef.current.contains(event.target as Node)) {
        saveEditRef.current();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isEditing]);

  // Start editing header
  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
    setEditName(section.name);
    setEditType(section.type);
    setEditFrameworkId(getFrameworkForType(section.type).id);
  };

  // Switch framework while editing; keep the type if the new framework shares it
  const handleFrameworkChange = (id: string) => {
    const framework = getFramework(id);
    setEditFrameworkId(framework.id);
    if (!framework.types.includes(editType)) {
      setEditType(framework.types[0]);
    }
  };
  
  // Save header edit
  const saveEdit = () => {
    // Only update if there are actual changes to name or type
    if (editName.trim() !== section.name || editType !== section.type) {
      if (editName.trim()) { // Ensure name is not just whitespace
        updateSection(promptId, section.id, {
          name: editName.trim(),
          type: editType
        });
      } else if (section.name !== "") { // If original name was not empty, allow saving empty name
         updateSection(promptId, section.id, {
          name: "", // Save as empty
          type: editType
        });
      }
    }
    setIsEditing(false);
  };

  saveEditRef.current = saveEdit;

  // Handle key press in edit mode
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      saveEdit();
    } else if (e.key === "Escape") {
      setIsEditing(false);
    }
  };

  return (
    <div 
      className="section-header"
      onClick={onToggle} 
    >
      <div className="section-info" ref={headerInfoRef}>
        <div className="section-toggle">
          {section.open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        </div>
        {isEditing ? (
          <div className="section-edit" ref={editZoneRef} onClick={(e) => e.stopPropagation()}>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onKeyDown={handleKeyDown}
              autoFocus
              ref={nameInputRef}
            />
            <select
              value={editFrameworkId}
              onChange={(e) => handleFrameworkChange(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              title="Framework"
            >
              {FRAMEWORKS.map((framework) => (
                <option key={framework.id} value={framework.id}>{framework.label}</option>
              ))}
            </select>
            •
            <select
              value={editType}
              onChange={(e) => {setEditType(e.target.value as SectionTypeValue)}}
              onClick={(e) => e.stopPropagation()}
              title="Type"
            >
              {getFramework(editFrameworkId).types.map((type) => (
                <option key={type} value={type}>{getTypeLabel(type)}</option>
              ))}
            </select>
          </div>
        ) : (
            <div onClick={(e) => {if(section.open){startEdit(e)}}} className="section-display">
            {section.name} • {section.type ? getTypeLabel(section.type) : 'Section'}
            </div>
        )}
      </div>

      {!isEditing && (
        <div className="section-actions" onClick={(e) => e.stopPropagation()}>
          <button className="action-btn delete-btn" onClick={onDelete} title="Delete Section">
            <CloseIcon fontSize="small" />
          </button>
        </div>
      )}
    </div>
  );
};

export default SectionHeader;