"use client"; // Mark as a Client Component

/**
 * App component
 * Main application entry point that orchestrates contexts and components
 */

import React, { useEffect } from "react";
import { AppProvider, useAppContext } from "@/contexts/AppContext";
import { TreeProvider, useTreeContext } from "@/contexts/TreeContext";
import { PromptProvider } from "@/contexts/PromptContext";
import { ToastProvider } from "@/contexts/ToastContext";
import type { NodeDroppedDetail } from "@/types/events";
import Sidebar from "@/components/Sidebar";
import PromptEditor from "@/components/PromptEditor";
import VariablesPane from "@/components/VariablesPane";
import ComponentModal from "@/components/Modal/ComponentModal";
import SettingsModal from "@/components/Modal/SettingsModal";
import CommunityComponentsModal from "@/components/Modal/CommunityComponentsModal";
import ImportPromptModal from "@/components/Modal/ImportPromptModal";
import MenuBar from '@/components/MenuBar'; 
import "./App.scss";

// Inner App component that uses the contexts
const AppContent: React.FC = () => {
  const { settings, setSettingsModalOpen, setCommunityModalOpen } = useAppContext(); // Added setCommunityModalOpen
  const { handleNodeDrop } = useTreeContext();

  // Set up event listeners for drag and drop operations between tree and sections
  useEffect(() => {
    // TreeNode dispatches this on window rather than calling the context
    // directly, because the drop target is rendered outside its subtree
    const handleNodeDropped = (e: Event) => {
      const { draggedNodeId, targetNodeId } = (e as CustomEvent<NodeDroppedDetail>).detail ?? {};
      if (draggedNodeId && targetNodeId) {
        handleNodeDrop(draggedNodeId, targetNodeId);
      }
    };

    window.addEventListener('node-dropped', handleNodeDropped);

    return () => {
      window.removeEventListener('node-dropped', handleNodeDropped);
    };
  }, [handleNodeDrop]);

  // Apply theme from settings
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  return (
    <main>
      <Sidebar />
      <PromptEditor />
      <VariablesPane />
      <MenuBar 
        openSettings={() => setSettingsModalOpen(true)} 
        openCommunityLibrary={() => setCommunityModalOpen(true)} // Pass openCommunityLibrary prop
      />
      <ComponentModal />
      <SettingsModal />
      <CommunityComponentsModal />
      <ImportPromptModal />
    </main>
  );
};

// Root App component with context providers.
// ToastProvider is outermost so the data contexts can report failed mutations.
const App: React.FC = () => {
  return (
    <ToastProvider>
      <AppProvider>
        <TreeProvider>
          <PromptProvider>
            <AppContent />
          </PromptProvider>
        </TreeProvider>
      </AppProvider>
    </ToastProvider>
  );
};

export default App;