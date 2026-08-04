/**
 * PromptContext
 * Manages prompts and their sections
 */

import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback, useMemo, useRef } from "react";
import { v4 as uuidv4 } from 'uuid';
import { Prompt, Section, ComponentType, Settings } from "@/types";
import { useAppContext } from './AppContext';
import { useToast } from './ToastContext';
import { debounce, debounceByKey } from "@/utils/debounce";
import { extractVariablesFromSections, extractVariableSpecsFromSections, VariableSpec } from "@/utils/variableUtils";
import { compilePrompt } from "@/utils/compilePrompt";

// Context type definition
type PromptContextType = {
  prompts: Prompt[];
  setPrompts: React.Dispatch<React.SetStateAction<Prompt[]>>;
  activePromptId: string | null;
  setActivePromptId: React.Dispatch<React.SetStateAction<string | null>>;
  addPrompt: (name?: string, options?: { sections?: Section[]; variables?: Record<string, string> }) => Promise<Prompt>;
  duplicatePrompt: (promptIdToDuplicate: string) => Promise<Prompt | null>;
  addSectionToPrompt: (promptId: string, type?: Settings['defaultSectionType']) => string | undefined;
  updateSection: (promptId: string, sectionId: string, updates: Partial<Omit<Section, "id">>) => void;
  deleteSection: (promptId: string, sectionId: string) => void;
  moveSectionUp: (promptId: string, sectionId: string) => void;
  moveSectionDown: (promptId: string, sectionId: string) => void;
  moveSectionToIndex: (promptId: string, sectionId: string, newIndex: number) => void;
  toggleSectionOpen: (promptId: string, sectionId: string) => void;
  deletePrompt: (promptId: string) => void;
  updateSectionFromLinkedComponent: (promptId: string, sectionId: string, component: ComponentType) => void;
  getCompiledPromptText: (promptId: string) => string;
  addSectionAtIndex: (promptId: string, section: Section, index: number) => void;
  addSectionFromComponent: (promptId: string, componentData: ComponentType, index: number) => void;
  addNewSectionForEditing: (promptId: string) => void;
  newlyAddedSectionIdForFocus: string | null;
  clearNewlyAddedSectionIdForFocus: () => void;
  updatePromptName: (promptId: string, newName: string) => void;
  updatePromptVariables: (promptId: string, variables: Record<string, string>) => void;
  getPromptVariables: (promptId: string) => Record<string, string>;
  getPromptVariableNames: (promptId: string) => string[];
  getPromptVariableSpecs: (promptId: string) => VariableSpec[];
  isPromptsLoading: boolean;
  /** Non-null when the initial load failed; rendered by the editor */
  promptsLoadError: string | null;
};

// Create context with default values
const PromptContext = createContext<PromptContextType>({
  prompts: [],
  setPrompts: () => {},
  activePromptId: null,
  setActivePromptId: () => {},
  addPrompt: () => Promise.resolve({ id: uuidv4(), num: 0, name: "", sections: [] }),
  duplicatePrompt: () => Promise.resolve(null),
  addSectionToPrompt: () => undefined,
  updateSection: () => {},
  deleteSection: () => {},
  moveSectionUp: () => {},
  moveSectionDown: () => {},
  moveSectionToIndex: () => {},
  toggleSectionOpen: () => {},
  deletePrompt: () => {},
  updateSectionFromLinkedComponent: () => {},
  getCompiledPromptText: () => "",
  addSectionAtIndex: () => {},
  addSectionFromComponent: () => {},
  addNewSectionForEditing: () => {},
  newlyAddedSectionIdForFocus: null,
  clearNewlyAddedSectionIdForFocus: () => {},
  updatePromptName: () => {},
  updatePromptVariables: () => {},
  getPromptVariables: () => ({}),
  getPromptVariableNames: () => [],
  getPromptVariableSpecs: () => [],
  isPromptsLoading: true, // Default to true
  promptsLoadError: null,
});

// Hook for using this context
export const usePromptContext = () => useContext(PromptContext);

// Provider component
type PromptProviderProps = {
  children: ReactNode;
};

export const PromptProvider = ({ children }: PromptProviderProps) => {
  const [prompts, setPromptsState] = useState<Prompt[]>([]);
  const [activePromptId, setActivePromptIdState] = useState<string | null>(null);
  const [newlyAddedSectionIdForFocus, setNewlyAddedSectionIdForFocus] = useState<string | null>(null);
  const { settings, appInitialized } = useAppContext();
  const { showToast } = useToast();
  const [isPromptsLoading, setIsPromptsLoading] = useState<boolean>(true);
  /** Set when the initial load fails, so the editor can say so instead of looking empty */
  const [loadError, setLoadError] = useState<string | null>(null);

  /**
   * Mirrors of the state above that are correct *immediately*, not one render
   * later.
   *
   * The mutators below have to read the current prompts synchronously: they
   * compute the next value and hand it straight to the debounced save. Keeping
   * these in sync from an effect meant any read in the same tick as a write saw
   * stale data — which is how a reorder came to be persisted as if it had never
   * happened (A2), and how a mutation dispatched on the same tick as the
   * initial load silently did nothing. Every write goes through the setters
   * below, so the ref can never fall behind.
   */
  const promptsRef = useRef(prompts);
  const activePromptIdRef = useRef(activePromptId);
  const activePromptIdChangeIsFromAddPrompt = useRef(false);

  const setPrompts = useCallback<React.Dispatch<React.SetStateAction<Prompt[]>>>(value => {
    promptsRef.current = typeof value === 'function'
      ? (value as (prev: Prompt[]) => Prompt[])(promptsRef.current)
      : value;
    setPromptsState(promptsRef.current);
  }, []);

  const setActivePromptId = useCallback<React.Dispatch<React.SetStateAction<string | null>>>(value => {
    activePromptIdRef.current = typeof value === 'function'
      ? (value as (prev: string | null) => string | null)(activePromptIdRef.current)
      : value;
    setActivePromptIdState(activePromptIdRef.current);
  }, []);

  // Load prompts and activePromptId from API on mount and when appInitialized changes
  useEffect(() => {
    if (appInitialized && settings) {
      const fetchInitialData = async () => {
        setIsPromptsLoading(true);
        setLoadError(null);
        try {
          const promptsResponse = await fetch('/api/prompts');
          if (!promptsResponse.ok) throw new Error('Failed to fetch prompts');
          const fetchedPrompts = await promptsResponse.json();
          setPrompts(fetchedPrompts);

          // active_prompt_id lives on the app_config row, served by /api/settings
          const settingsResponse = await fetch('/api/settings');
          if (!settingsResponse.ok) {
            // If not found or error, don't throw, just proceed without an active ID or set to first.
            console.warn('Failed to fetch active prompt ID or none set.');
            setActivePromptId(fetchedPrompts.length > 0 ? fetchedPrompts[0].id : null);
          } else {
            const settingsData = await settingsResponse.json();
            setActivePromptId(settingsData.activePromptId ?? null);
          }

        } catch (error) {
          console.error("Error loading initial data:", error);
          setPrompts([]);
          setActivePromptId(null);
          setLoadError('Could not load your prompts. Check that the server is running, then reload.');
        } finally {
          setIsPromptsLoading(false);
        }
      };
      fetchInitialData();
    }
  }, [appInitialized, settings, setPrompts, setActivePromptId]);

  // Effect to set first prompt as active if activePromptId is null and prompts are loaded
  useEffect(() => {
    if (!isPromptsLoading && prompts.length > 0 && !prompts.find(p => p.id === activePromptId)) {
        setActivePromptId(prompts[0].id);
    } else if (!isPromptsLoading && prompts.length === 0) {
        setActivePromptId(null);
    }
  }, [prompts, activePromptId, isPromptsLoading, setActivePromptId]);

  // Read through a ref so the debouncers below can be created once and keep a
  // stable identity — re-creating them would drop their pending timers.
  const appInitializedRef = useRef(appInitialized);
  useEffect(() => {
    appInitializedRef.current = appInitialized;
  }, [appInitialized]);

  // Same reason: the debouncers must keep a stable identity, so they reach the
  // toast through a ref rather than closing over it
  const showToastRef = useRef(showToast);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const saveActivePromptIdToApi = useMemo(() => debounce(async (currentActivePromptId: string | null) => {
    if (!appInitializedRef.current || activePromptIdChangeIsFromAddPrompt.current) return;
    try {
      // active_prompt_id is persisted on the app_config row via /api/settings,
      // which merges it without touching settings_json
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activePromptId: currentActivePromptId }),
      });
    } catch (error) {
      console.error('Failed to save active prompt ID:', error);
    }
  }, 1000), []);

  useEffect(() => {
    if (appInitialized && !isPromptsLoading) {
        saveActivePromptIdToApi(activePromptId);
    }
  }, [activePromptId, appInitialized, isPromptsLoading, saveActivePromptIdToApi]);


  // Keyed by prompt id: a single shared timer meant that editing prompt A then
  // prompt B inside the debounce window cancelled A's save entirely.
  const updatePromptInApi = useMemo(() => debounceByKey(async (promptToUpdate: Prompt) => {
    if (!appInitializedRef.current) return;
    try {
      // Ensure sections sent to API are clean if necessary (e.g. no UI-only state like 'editingHeader')
      // For now, sending the whole prompt object as is.
      const { sections, ...restOfPrompt } = promptToUpdate;
      const sectionsForApi = sections.map(({ editingHeader, editingHeaderTempName, editingHeaderTempType, ...section }) => section);

      const response = await fetch(`/api/prompts/${promptToUpdate.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...restOfPrompt, sections: sectionsForApi }),
        // Lets a save flushed during unload finish after the page is gone
        keepalive: true,
      });

      if (!response.ok) throw new Error(`Server responded ${response.status}`);
    } catch (error) {
      console.error(`Failed to update prompt ${promptToUpdate.id}:`, error);
      showToastRef.current(`Could not save "${promptToUpdate.name}". Your changes are still on screen but not stored.`);
    }
  }, 1000, (promptToUpdate: Prompt) => promptToUpdate.id), []);

  // Don't lose a save that is still sitting in the debounce window on unload
  useEffect(() => {
    const flushPendingSaves = () => updatePromptInApi.flush();
    window.addEventListener('beforeunload', flushPendingSaves);
    return () => {
      window.removeEventListener('beforeunload', flushPendingSaves);
      flushPendingSaves();
    };
  }, [updatePromptInApi]);

  const addPrompt = useCallback(async (name?: string, options?: { sections?: Section[]; variables?: Record<string, string> }): Promise<Prompt> => {
    activePromptIdChangeIsFromAddPrompt.current = true;
    const tempClientId = uuidv4();

    const newPromptName = name || settings.defaultPromptName || `Prompt ${promptsRef.current.length + 1}`;
    const initialSections: Section[] = options?.sections
      ? options.sections
      : settings.defaultSectionType
        ? [{
            id: uuidv4(),
            name: 'Section 1',
            content: '',
            type: settings.defaultSectionType,
            open: true,
            dirty: false,
          }]
        : [];
    const initialVariables: Record<string, string> = options?.variables ?? {};

    // Data for the API - ensure it matches what the backend expects for a new prompt.
    // 'open' and 'dirty' are primarily UI concerns but might be stored if desired.
    // For now, let's assume the backend can handle the full Section object or ignore extra fields.
    const promptDataForApi = {
      name: newPromptName,
      sections: initialSections, // Sending full initial sections
      variables: initialVariables,
      num: promptsRef.current.length + 1, // Or other logic for 'num'
    };

    const tempPrompt: Prompt = {
      id: tempClientId,
      name: newPromptName,
      sections: initialSections,
      variables: initialVariables,
      num: promptDataForApi.num,
    };

    setPrompts(prevPrompts => [...prevPrompts, tempPrompt]);
    setActivePromptId(tempPrompt.id);

    try {
      const response = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(promptDataForApi),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: response.statusText }));
        console.error('Failed to create prompt:', response.status, errorData);
        setPrompts(prevPrompts => prevPrompts.filter(p => p.id !== tempClientId));
        if (activePromptIdRef.current === tempClientId) {
          const remainingPrompts = promptsRef.current.filter(p => p.id !== tempClientId);
          setActivePromptId(remainingPrompts.length > 0 ? remainingPrompts[0].id : null);
        }
        throw new Error(`Failed to create prompt: ${errorData.message || response.statusText}`);
      }

      const createdPrompt: Prompt = await response.json();

      setPrompts(prevPrompts =>
        prevPrompts.map(p => (p.id === tempClientId ? createdPrompt : p))
      );
      setActivePromptId(createdPrompt.id);

      return createdPrompt;
    } catch (error) {
      console.error("Error in addPrompt:", error);
      setPrompts(prevPrompts => prevPrompts.filter(p => p.id !== tempClientId));
      if (activePromptIdRef.current === tempClientId) {
        const remainingPrompts = promptsRef.current.filter(p => p.id !== tempClientId);
        setActivePromptId(remainingPrompts.length > 0 ? remainingPrompts[0].id : null);
      }
      throw error;
    } finally {
      activePromptIdChangeIsFromAddPrompt.current = false;
    }
  }, [settings.defaultPromptName, settings.defaultSectionType, setPrompts, setActivePromptId]);

  const duplicatePrompt = useCallback(async (promptIdToDuplicate: string): Promise<Prompt | null> => {
    const promptToDuplicate = promptsRef.current.find(p => p.id === promptIdToDuplicate);
    if (!promptToDuplicate) {
      console.error("Prompt to duplicate not found");
      return null;
    }

    // Create a deep copy of sections with new IDs
    const newSections: Section[] = promptToDuplicate.sections.map(section => ({
      ...section,
      id: uuidv4(),
      // Reset UI-specific states if necessary
      dirty: false,
      editingHeader: false,
      editingHeaderTempName: undefined,
      editingHeaderTempType: undefined,
    }));

    const newPromptName = `${promptToDuplicate.name} (Copy)`;
    
    // Use a structure similar to addPrompt for API interaction
    activePromptIdChangeIsFromAddPrompt.current = true; // Manage flag if it becomes active immediately
    const tempClientId = uuidv4();

    const promptDataForApi = {
      name: newPromptName,
      sections: newSections, // Send new sections
      variables: promptToDuplicate.variables || {}, // Copy variables from original prompt
      num: promptsRef.current.length + 1, // Or determine num differently
    };

    const tempPrompt: Prompt = {
      id: tempClientId,
      name: newPromptName,
      sections: newSections,
      variables: promptToDuplicate.variables || {},
      num: promptDataForApi.num,
    };
    
    setPrompts(prevPrompts => [...prevPrompts, tempPrompt]);
    setActivePromptId(tempPrompt.id); // Optionally make the new duplicate active

    try {
      const response = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(promptDataForApi),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: response.statusText }));
        console.error('Failed to create duplicated prompt:', errorData);
        // Revert optimistic updates for duplicate
        setPrompts(prevPrompts => prevPrompts.filter(p => p.id !== tempClientId));
        // Potentially revert activePromptId if it was set to tempClientId
        throw new Error(`Failed to create duplicated prompt: ${errorData.message || response.statusText}`);
      }
      const createdPrompt: Prompt = await response.json();
      setPrompts(prevPrompts => prevPrompts.map(p => (p.id === tempClientId ? createdPrompt : p)));
      setActivePromptId(createdPrompt.id); // Ensure active ID is the server one
      return createdPrompt;
    } catch (error) {
      console.error("Error duplicating prompt:", error);
      // Revert optimistic updates if not already done
       setPrompts(prevPrompts => prevPrompts.filter(p => p.id !== tempClientId));
      // Potentially revert activePromptId
      throw error;
    } finally {
      activePromptIdChangeIsFromAddPrompt.current = false;
    }
  }, [setPrompts, setActivePromptId]);

  const deletePrompt = useCallback(async (promptId: string) => {
    // Snapshot for the revert below: a delete the server rejects used to be
    // swallowed, leaving the prompt gone from the UI but still in the database.
    const deletedPrompt = promptsRef.current.find(p => p.id === promptId);
    const deletedIndex = promptsRef.current.findIndex(p => p.id === promptId);
    const previousActiveId = activePromptIdRef.current;

    setPrompts(prevPrompts => prevPrompts.filter(p => p.id !== promptId));
    if (activePromptIdRef.current === promptId) {
      // promptsRef still contains the prompt being deleted, so filter it out first —
      // otherwise the "next" active prompt can be the one just removed
      const remainingPrompts = promptsRef.current.filter(p => p.id !== promptId);
      setActivePromptId(remainingPrompts.length > 0 ? remainingPrompts[0].id : null);
      // No need to call saveActivePromptIdToApi here if useEffect for activePromptId handles it
    }

    const revert = () => {
      if (!deletedPrompt) return;
      setPrompts(prevPrompts => {
        if (prevPrompts.some(p => p.id === promptId)) return prevPrompts;
        const restored = [...prevPrompts];
        restored.splice(deletedIndex < 0 ? restored.length : deletedIndex, 0, deletedPrompt);
        return restored;
      });
      setActivePromptId(previousActiveId);
    };

    try {
      const response = await fetch(`/api/prompts/${promptId}`, { method: 'DELETE' });
      // A 404 means it is already gone server-side, which is the outcome we
      // wanted — only a real failure should be undone.
      if (!response.ok && response.status !== 404) {
        throw new Error(`Server responded ${response.status}`);
      }
    } catch (error) {
      console.error(`Failed to delete prompt ${promptId}:`, error);
      revert();
      showToast(`Could not delete "${deletedPrompt?.name ?? 'prompt'}". It has been restored.`);
    }
  }, [setPrompts, setActivePromptId, promptsRef, activePromptIdRef, showToast]);

  /**
   * The single write path for a prompt: replaces it in local state and
   * persists the *result*.
   *
   * `setPrompts` keeps promptsRef in step synchronously, so two mutations
   * dispatched from the same handler compose instead of the second silently
   * overwriting the first.
   */
  const commitPrompt = useCallback((updatedPrompt: Prompt) => {
    setPrompts(prev => prev.map(p => (p.id === updatedPrompt.id ? updatedPrompt : p)));
    updatePromptInApi(updatedPrompt);
  }, [setPrompts, updatePromptInApi]);

  const updatePromptName = useCallback((promptId: string, newName: string) => {
    const prompt = promptsRef.current.find(p => p.id === promptId);
    if (!prompt) return;

    commitPrompt({ ...prompt, name: newName });
  }, [commitPrompt]);

  /**
   * Applies a transform to one prompt's sections.
   *
   * Every mutator used to re-read `promptsRef.current` after calling setPrompts
   * and hand that to updatePromptInApi. The ref is only refreshed in an effect,
   * so within the same handler it still held pre-mutation state — reorders and
   * inserts were persisted as if they had never happened. Routing them all
   * through here makes it structurally impossible to repeat.
   *
   * @param transform - Returns the new section list, or null to make this a no-op
   */
  const applyToPromptSections = useCallback((
    promptId: string,
    transform: (sections: Section[]) => Section[] | null
  ): Prompt | undefined => {
    const prompt = promptsRef.current.find(p => p.id === promptId);
    if (!prompt) return undefined;

    const newSections = transform(prompt.sections);
    if (!newSections) return undefined;

    const updatedPrompt = { ...prompt, sections: newSections };
    commitPrompt(updatedPrompt);
    return updatedPrompt;
  }, [commitPrompt]);

  const addSectionToPrompt = useCallback((promptId: string, type?: Settings['defaultSectionType']): string | undefined => {
    const sectionType = type || settings.defaultSectionType || 'instruction';
    const newSection: Section = {
      id: uuidv4(),
      name: 'New Section',
      content: '',
      type: sectionType,
      open: true,
      dirty: false,
    };
    const updated = applyToPromptSections(promptId, sections => [...sections, newSection]);
    return updated ? newSection.id : undefined;
  }, [applyToPromptSections, settings.defaultSectionType]);

  const updateSection = useCallback((promptId: string, sectionId: string, updates: Partial<Omit<Section, "id">>) => {
    applyToPromptSections(promptId, sections =>
      sections.map(s => (s.id === sectionId ? { ...s, ...updates, dirty: true } : s))
    );
  }, [applyToPromptSections]);

  const deleteSection = useCallback((promptId: string, sectionId: string) => {
    applyToPromptSections(promptId, sections => sections.filter(s => s.id !== sectionId));
  }, [applyToPromptSections]);

  const moveSection = useCallback((promptId: string, sectionId: string, direction: 'up' | 'down') => {
    applyToPromptSections(promptId, sections => {
      const index = sections.findIndex(s => s.id === sectionId);
      if (index === -1) return null;
      const newIndex = direction === 'up' ? index - 1 : index + 1;
      if (newIndex < 0 || newIndex >= sections.length) return null;
      const newSections = [...sections];
      const [movedSection] = newSections.splice(index, 1);
      newSections.splice(newIndex, 0, movedSection);
      return newSections;
    });
  }, [applyToPromptSections]);

  const moveSectionUp = useCallback((promptId: string, sectionId: string) => {
    moveSection(promptId, sectionId, 'up');
  }, [moveSection]);

  const moveSectionDown = useCallback((promptId: string, sectionId: string) => {
    moveSection(promptId, sectionId, 'down');
  }, [moveSection]);

  const moveSectionToIndex = useCallback((promptId: string, sectionId: string, newIndex: number) => {
    applyToPromptSections(promptId, sections => {
      const oldIndex = sections.findIndex(s => s.id === sectionId);
      if (oldIndex === -1) return null;
      const newSections = [...sections];
      const [movedSection] = newSections.splice(oldIndex, 1);
      newSections.splice(newIndex, 0, movedSection);
      return newSections;
    });
  }, [applyToPromptSections]);

  const toggleSectionOpen = useCallback((promptId: string, sectionId: string) => {
    setPrompts(prevPrompts =>
      prevPrompts.map(p =>
        p.id === promptId
          ? {
              ...p,
              sections: p.sections.map(s =>
                s.id === sectionId ? { ...s, open: !s.open } : s
              ),
            }
          : p
      )
    );
    // No API update for section open/close state as it's UI-only
  }, [setPrompts]);

  const updateSectionFromLinkedComponent = useCallback((promptId: string, sectionId: string, component: ComponentType) => {
    applyToPromptSections(promptId, sections =>
      sections.map(s =>
        s.id === sectionId
          ? {
              ...s,
              content: component.content || '',
              type: component.componentType || s.type, // Corrected: componentType
              linkedComponentId: component.id, // Set linkedComponentId
              name: component.name, // Typically, you'd also update the section name
              // Record what we synced from. The Section effect re-syncs whenever
              // linkedComponent.content !== section.originalContent; without this
              // the comparison stayed true forever, re-firing on every treeData
              // change and leaving the section permanently dirty.
              originalContent: component.content || '',
              dirty: false,
            }
          : s
      )
    );
  }, [applyToPromptSections]);

  const getCompiledPromptText = useCallback((promptId: string): string => {
    const prompt = prompts.find(p => p.id === promptId);
    // Same shared compiler the Copy button uses, so the two can no longer
    // disagree about headers, variables or the system prompt
    return compilePrompt(prompt, settings, prompt?.variables ?? {});
  }, [prompts, settings]);

  const addSectionAtIndex = useCallback((promptId: string, section: Section, index: number) => {
    applyToPromptSections(promptId, sections => {
      const newSections = [...sections];
      newSections.splice(index, 0, section);
      return newSections;
    });
  }, [applyToPromptSections]);

  const addSectionFromComponent = useCallback((promptId: string, componentData: ComponentType, index: number) => {
    const newSection: Section = {
      id: uuidv4(),
      name: componentData.name,
      content: componentData.content || '',
      type: componentData.componentType || 'instruction', // Corrected: componentType
      open: true,
      dirty: false,
      linkedComponentId: componentData.id, // Set linkedComponentId
      // isLinked removed
    };
    addSectionAtIndex(promptId, newSection, index);
  }, [addSectionAtIndex]);

  const addNewSectionForEditing = useCallback((promptId: string) => {
    const newSectionId = addSectionToPrompt(promptId);
    if (newSectionId) {
      setNewlyAddedSectionIdForFocus(newSectionId);
    }
  }, [addSectionToPrompt, setNewlyAddedSectionIdForFocus]);

  const clearNewlyAddedSectionIdForFocus = useCallback(() => {
    setNewlyAddedSectionIdForFocus(null);
  }, [setNewlyAddedSectionIdForFocus]);

  const updatePromptVariables = useCallback((promptId: string, variables: Record<string, string>) => {
    const prompt = promptsRef.current.find(p => p.id === promptId);
    if (!prompt) return;

    commitPrompt({ ...prompt, variables: { ...prompt.variables, ...variables } });
  }, [commitPrompt]);

  const getPromptVariables = useCallback((promptId: string): Record<string, string> => {
    const prompt = prompts.find(p => p.id === promptId);
    return prompt?.variables || {};
  }, [prompts]);

  const getPromptVariableNames = useCallback((promptId: string): string[] => {
    // Find the prompt from the prompts array (current render state, not stale ref)
    const prompt = prompts.find(p => p.id === promptId);
    if (!prompt) {
      return [];
    }
    return extractVariablesFromSections(prompt.sections);
  }, [prompts]);

  const getPromptVariableSpecs = useCallback((promptId: string): VariableSpec[] => {
    // Find the prompt from the prompts array (current render state, not stale ref)
    const prompt = prompts.find(p => p.id === promptId);
    if (!prompt) {
      return [];
    }
    return extractVariableSpecsFromSections(prompt.sections);
  }, [prompts]);

  return (
    <PromptContext.Provider
      value={{
        prompts,
        setPrompts,
        activePromptId,
        setActivePromptId,
        addPrompt,
        duplicatePrompt, // Ensure it's in the value
        addSectionToPrompt,
        updateSection,
        deleteSection,
        moveSectionUp,
        moveSectionDown,
        moveSectionToIndex,
        toggleSectionOpen,
        deletePrompt,
        updateSectionFromLinkedComponent,
        getCompiledPromptText,
        addSectionAtIndex,
        addSectionFromComponent,
        addNewSectionForEditing,
        newlyAddedSectionIdForFocus,
        clearNewlyAddedSectionIdForFocus,
        updatePromptName,
        updatePromptVariables,
        getPromptVariables,
        getPromptVariableNames,
        getPromptVariableSpecs,
        isPromptsLoading,
        promptsLoadError: loadError,
      }}
    >
      {children}
    </PromptContext.Provider>
  );
};