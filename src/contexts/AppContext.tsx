/**
 * AppContext
 * Manages global application state and settings
 */

import { createContext, useContext, useState, ReactNode, useEffect } from "react";
import { Settings } from "@/types";
import { DEFAULT_SETTINGS } from "@/lib/defaults";

const LOCAL_STORAGE_SETTINGS_KEY = 'promptBuilderSettings'; // May still be used for temporary or non-critical settings

// Context type definition
type AppContextType = {
  appName: string;
  appVersion: string;
  settings: Settings;
  updateSettings: (newSettings: Partial<Settings>) => void;
  isSettingsModalOpen: boolean;
  setSettingsModalOpen: (open: boolean) => void;
  isCommunityModalOpen: boolean;
  setCommunityModalOpen: (open: boolean) => void;
  importPromptPayload: { filename: string; content: string } | null;
  setImportPromptPayload: (payload: { filename: string; content: string } | null) => void;
  appInitialized: boolean;
};

// Create context with default values
const AppContext = createContext<AppContextType>({
  appName: "Prompt Builder",
  appVersion: "1.0.0",
  settings: DEFAULT_SETTINGS,
  updateSettings: () => {},
  isSettingsModalOpen: false,
  setSettingsModalOpen: () => {},
  isCommunityModalOpen: false,
  setCommunityModalOpen: () => {},
  importPromptPayload: null,
  setImportPromptPayload: () => {},
  appInitialized: false,
});

// Hook for using this context
export const useAppContext = () => useContext(AppContext);

// Provider component
type AppProviderProps = {
  children: ReactNode;
};

export const AppProvider = ({ children }: AppProviderProps) => {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [isSettingsModalOpen, setSettingsModalOpen] = useState(false);
  const [isCommunityModalOpen, setCommunityModalOpen] = useState(false);
  const [importPromptPayload, setImportPromptPayload] = useState<{ filename: string; content: string } | null>(null);
  const [appInitialized, setAppInitialized] = useState(false);

  // Load settings on component mount
  useEffect(() => {
    const loadSettings = async () => {
      setAppInitialized(false);
      try {
        const response = await fetch('/api/settings');
        if (response.ok) {
          const data = await response.json();
          if (data.settings) {
            setSettings(data.settings);
          } else {
            // No settings in DB, use defaults and save them
            setSettings(DEFAULT_SETTINGS);
            await fetch('/api/settings', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ settings: DEFAULT_SETTINGS, activePromptId: null }),
            });
          }
        } else {
          console.error('Failed to load settings from API, using defaults.');
          setSettings(DEFAULT_SETTINGS);
          // Optionally try to save defaults if API is reachable but settings are missing
          await fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ settings: DEFAULT_SETTINGS, activePromptId: null }),
          });
        }
      } catch (error) {
        console.error('Error loading settings:', error);
        setSettings(DEFAULT_SETTINGS); // Fallback to defaults on any error
      }
      setAppInitialized(true);
    };

    loadSettings();
  }, []); // Run once on mount

  // Save settings when they change
  useEffect(() => {
    if (!appInitialized) return; // Don't save during initial load or if not initialized

    const saveSettings = async () => {
      try {
        const resp = await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ settings }),
        });

        if (!resp.ok) {
          // Log status and response body for debugging
          let bodyText = '';
          try { bodyText = await resp.text(); } catch { /* body is optional context for the log */ }
          console.error(`Failed to save settings: ${resp.status} ${resp.statusText}`, bodyText);
          // As a fallback, persist to localStorage so user changes aren't lost
          try {
            localStorage.setItem(LOCAL_STORAGE_SETTINGS_KEY, JSON.stringify(settings));
          } catch (e) {
            console.warn('Failed to persist settings to localStorage:', e);
          }
        }
      } catch (error) {
        // Network or other error (e.g. server not reachable). Persist locally and log full error.
        console.error('Error saving settings (network or server error):', error);
        try {
          localStorage.setItem(LOCAL_STORAGE_SETTINGS_KEY, JSON.stringify(settings));
        } catch (e) {
          console.warn('Failed to persist settings to localStorage after network error:', e);
        }
      }
    };

    // Debounce saving to avoid rapid writes
    const debounceSave = setTimeout(saveSettings, 1000);
    return () => clearTimeout(debounceSave);

  }, [settings, appInitialized]);

  // Function to update settings
  const updateSettings = (newSettings: Partial<Settings>) => {
    setSettings((prevSettings) => ({
      ...prevSettings,
      ...newSettings,
    }));
  };

  return (
    <AppContext.Provider
      value={{
        appName: "Prompt Builder",
        appVersion: "1.0.0",
        settings,
        updateSettings,
        isSettingsModalOpen,
        setSettingsModalOpen,
        isCommunityModalOpen,
        setCommunityModalOpen,
        importPromptPayload,
        setImportPromptPayload,
        appInitialized,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};