'use client';

/**
 * VariablesPane component
 * Displays and allows editing of prompt variables
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePromptContext } from '../../contexts/PromptContext';
import VariableField from './VariableField';
import { debounceByKey } from '../../utils/debounce';
import './VariablesPane.scss';

/**
 * Quiet period before an edit is persisted. Short enough that switching prompt
 * tabs right after typing is safe even without the explicit flushes below.
 */
const SAVE_DEBOUNCE_MS = 500;

/** A variable name can never contain } — the token regex stops there — so it is a safe join */
const KEY_SEPARATOR = '}';

const VariablesPane: React.FC = () => {
  const { activePromptId, getPromptVariableSpecs, getPromptVariables, updatePromptVariables } = usePromptContext();

  // Local state exists only so typing stays responsive; it is never the sole
  // copy of a value for longer than SAVE_DEBOUNCE_MS. The pane used to hold
  // edits here until an explicit Save and reset them on prompt switch, so
  // switching tabs silently discarded whatever had been typed.
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});

  const variableSpecs = useMemo(
    () => (activePromptId ? getPromptVariableSpecs(activePromptId) : []),
    [activePromptId, getPromptVariableSpecs]
  );

  // Context callbacks get a new identity whenever any prompt changes (they close
  // over `prompts`). Reading them through refs keeps the effect below from
  // re-running — and re-seeding local state — on every keystroke in the editor.
  const updatePromptVariablesRef = useRef(updatePromptVariables);
  const getPromptVariablesRef = useRef(getPromptVariables);
  useEffect(() => {
    updatePromptVariablesRef.current = updatePromptVariables;
    getPromptVariablesRef.current = getPromptVariables;
  }, [updatePromptVariables, getPromptVariables]);

  // Keyed by prompt id: a single timer would mean editing prompt A then
  // switching to B inside the window drops A's save entirely.
  const saveVariables = useMemo(
    () => debounceByKey(
      (promptId: string, values: Record<string, string>) => {
        updatePromptVariablesRef.current(promptId, values);
      },
      SAVE_DEBOUNCE_MS,
      (promptId: string) => promptId
    ),
    []
  );

  // A pending edit must land before this component stops caring about it — on
  // unmount and on page unload alike.
  useEffect(() => {
    const flush = () => saveVariables.flush();
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, [saveVariables]);

  // A stable identity for "which variables exist". `variableSpecs` is a fresh
  // array on every prompt change, so depending on it directly would re-seed
  // local state on every keystroke anywhere in the editor.
  const specKeys = variableSpecs.map(spec => spec.key).join(KEY_SEPARATOR);

  /** Which prompt the on-screen values currently belong to */
  const seededPromptId = useRef<string | null>(null);

  // Re-seed when the prompt changes or its variable set changes. Pending edits
  // are flushed first, so they are part of what is read back rather than being
  // overwritten by it. Within one prompt the on-screen value wins, so adding a
  // variable to a section never resets what has already been typed; across
  // prompts we start from storage so values don't leak between tabs.
  useEffect(() => {
    if (!activePromptId) {
      setVariableValues({});
      seededPromptId.current = null;
      return;
    }

    saveVariables.flush();
    const stored = getPromptVariablesRef.current(activePromptId);
    const keys = specKeys ? specKeys.split(KEY_SEPARATOR) : [];
    const isSamePrompt = seededPromptId.current === activePromptId;
    seededPromptId.current = activePromptId;

    setVariableValues(prev => {
      const next: Record<string, string> = {};
      keys.forEach(key => {
        next[key] = (isSamePrompt ? prev[key] : undefined) ?? stored[key] ?? '';
      });
      return next;
    });
  }, [activePromptId, specKeys, saveVariables]);

  const handleVariableChange = useCallback((variableKey: string, value: string) => {
    if (!activePromptId) return;
    setVariableValues(prev => {
      const next = { ...prev, [variableKey]: value };
      saveVariables(activePromptId, next);
      return next;
    });
  }, [activePromptId, saveVariables]);

  // Blur is the moment the user has clearly finished with a field; don't make
  // them wait out the debounce for it.
  const handleFieldBlur = useCallback(() => {
    saveVariables.flush();
  }, [saveVariables]);

  if (!activePromptId) {
    return (
      <div id="variables-pane">
        <div className="empty-state">
          <p>No prompt selected</p>
        </div>
      </div>
    );
  }

  return (
    <div id="variables-pane">
      <header>
        <h2>Variables</h2>
      </header>

      {variableSpecs.length === 0 ? (
        <div className="empty-state">
          <p>No variables found in this prompt</p>
          <span className="hint">Variables are formatted as {`{{variableName}}`}</span>
          <span className="hint">Use {`{{mail/teams/calendar}}`} for a list of options</span>
        </div>
      ) : (
        // React's onBlur bubbles, so one handler covers every field in the list
        <div className="variables-list" onBlur={handleFieldBlur}>
          {variableSpecs.map(spec => (
            <div key={spec.key} className="variable-item">
              <label htmlFor={`var-${spec.key}`} className="variable-label">
                {spec.label}
              </label>
              <VariableField
                spec={spec}
                value={variableValues[spec.key] || ''}
                onChange={(value) => handleVariableChange(spec.key, value)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default VariablesPane;
