'use client';

/**
 * Section component
 * Individual section within a prompt
 */

import React, { useState, useEffect, useRef } from "react";
import { Section as SectionType, ComponentType } from "@/types";
import { usePromptContext } from "@/contexts/PromptContext";
import { useTreeContext } from "@/contexts/TreeContext";
import SectionHeader from "./SectionHeader";
import HighlightedTextarea from "@/components/HighlightedTextarea";
import SaveComponentModal from "@/components/Modal/SaveComponentModal";
import { usePrompts } from "@/hooks/usePrompts"; // Added
import { getTypeColor } from "@/lib/frameworks";

interface SectionProps {
  section: SectionType;
  promptId: string;
  nameInputRefCallback?: (el: HTMLInputElement | null) => void; // Added for focusing
  index: number; // Added: index of the section
}

const findComponentById = (treeData: any[], id: string): ComponentType | null => {
  for (const node of treeData) {
    if (node.id === id && node.type === "component") {
      return node as ComponentType;
    }
    
    if (node.type === "folder" && node.children) {
      const found = findComponentById(node.children, id);
      if (found) return found;
    }
  }
  
  return null;
};

const Section: React.FC<SectionProps> = ({ section, promptId, nameInputRefCallback, index }) => {
  const {
    updateSection,
    deleteSection,
    toggleSectionOpen,
    updateSectionFromLinkedComponent,
    addSectionFromComponent,
  } = usePromptContext();
  
  const { treeData } = useTreeContext();
  const { saveSectionToComponentLibrary } = usePrompts(); 
  
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isSaveModalOpen, setSaveModalOpen] = useState(false);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  // Saving as a new library component: the section then tracks the new
  // component, leaving the original untouched at its previous wording
  const handleSavedAsNewComponent = (component: ComponentType) => {
    updateSection(promptId, section.id, {
      name: component.name,
      linkedComponentId: component.id,
      originalContent: component.content,
      dirty: false,
    });
  };

  useEffect(() => {
    if (section.linkedComponentId) {
      const linkedComponent = findComponentById(treeData, section.linkedComponentId);

      if (linkedComponent &&
          (linkedComponent.content !== section.originalContent ||
           linkedComponent.componentType !== section.type ||
           linkedComponent.name !== section.name)) {
        updateSectionFromLinkedComponent(promptId, section.id, linkedComponent);
      }
    }
  }, [treeData, section.linkedComponentId, section.originalContent, section.type, section.name, promptId, updateSectionFromLinkedComponent]);

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    updateSection(promptId, section.id, { 
      content: e.target.value
    });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(true);
  };
  
  const handleDragLeave = () => {
    setIsDraggingOver(false);
  };
  
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);

    try {
      const data = e.dataTransfer.getData("application/json");
      const dragData = JSON.parse(data);

      if (!dragData) return;

      // Handle folder drop with multiple components
      if (dragData.dragType === "folder" && dragData.components && Array.isArray(dragData.components)) {
        const components = dragData.components;

        if (components.length === 0) return;

        console.log('[Folder Drop] Components:', components);

        // Update current section with first component
        const firstComponent = components[0];
        console.log('[Folder Drop] First component:', firstComponent);

        updateSection(promptId, section.id, {
          content: firstComponent.content,
          type: firstComponent.componentType || 'instruction',
          name: firstComponent.name,
          linkedComponentId: firstComponent.id,
          originalContent: firstComponent.content,
        });

        // Add remaining components as new sections after the current one
        components.slice(1).forEach((component: ComponentType, idx: number) => {
          console.log(`[Folder Drop] Adding component ${idx + 1}:`, component);
          // Add each component at index + 1 + idx to insert them sequentially after current section
          addSectionFromComponent(promptId, component, index + 1 + idx);
        });
      }
      // Handle standard component drop (original format)
      else if (dragData.type === "component" && dragData.componentType) {
        updateSection(promptId, section.id, {
          content: dragData.content,
          type: dragData.componentType,
          name: dragData.name,
          linkedComponentId: dragData.id,
          originalContent: dragData.content,
        });
      }
    } catch (error) {
      console.error("Error handling drop:", error);
    }
  };

  const handleSectionDragStart = (e: React.DragEvent) => {
    e.stopPropagation(); 
    const dragData = {
      dragType: "existingSection",
      sectionId: section.id,
      promptId: promptId,
      sectionData: section,
      originalIndex: index, // Added: original index of the dragged section
    };
    e.dataTransfer.setData("application/json", JSON.stringify(dragData));
    e.dataTransfer.effectAllowed = "move";
    document.body.classList.add('is-dragging-something');
  };

  const handleSectionDragEnd = (e: React.DragEvent) => {
    e.stopPropagation();
    document.body.classList.remove('is-dragging-something');
  };

  return (
    <div
      className={`section ${section.open ? "open" : "closed"} ${isDraggingOver ? "drag-over" : ""} ${section.type}`}
      style={{ "--section-color": getTypeColor(section.type) } as React.CSSProperties}
    >
      <div 
        className="section-drag-handle"
        draggable={true}
        onDragStart={handleSectionDragStart}
        onDragEnd={handleSectionDragEnd}
        title="Drag to reorder section"
      ></div>

      <SectionHeader 
        section={section}
        promptId={promptId}
        onToggle={() => toggleSectionOpen(promptId, section.id)}
        onDelete={() => deleteSection(promptId, section.id)}
        nameInputRefCallback={nameInputRefCallback}
      />
      
      {section.open && (
        <div
          className="section-content"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          <HighlightedTextarea
            ref={textAreaRef}
            value={section.content}
            onChange={(value) => {
              handleContentChange({ target: { value } } as React.ChangeEvent<HTMLTextAreaElement>);
            }}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            placeholder="Section content..."
            className="section-input"
            autosize={true}
            isOpen={section.open}
          />
          
          {section.linkedComponentId ? (
            <div className="linked-component-indicator">
              <span>Linked to component</span>
              {section.dirty && (
                <>
                  <button
                    className="save-to-library-btn"
                    onClick={() => saveSectionToComponentLibrary(promptId, section.id)}
                    title="Update the linked component with these changes"
                  >
                    Save to Library
                  </button>
                  <button
                    className="save-as-new-btn"
                    onClick={() => setSaveModalOpen(true)}
                    title="Save as a separate component, leaving the original unchanged"
                  >
                    Save as New
                  </button>
                </>
              )}
            </div>
          ) : (
            section.content.trim() && (
              <div className="linked-component-indicator">
                <span>Not in library</span>
                <button
                  className="save-to-library-btn"
                  onClick={() => setSaveModalOpen(true)}
                  title="Save this section to the component library"
                >
                  Save to Library
                </button>
              </div>
            )
          )}
        </div>
      )}

      <SaveComponentModal
        isOpen={isSaveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        defaultName={section.name}
        content={section.content}
        componentType={section.type}
        onSaved={handleSavedAsNewComponent}
      />
    </div>
  );
};

export default Section;