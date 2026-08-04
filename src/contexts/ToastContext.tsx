'use client';

/**
 * ToastContext
 * A minimal, dependency-free notification surface.
 *
 * Exists so failed mutations stop being console-only: an optimistic update that
 * the server rejects is reverted in state and reported here, rather than
 * leaving the UI silently disagreeing with the database.
 */

import React, { createContext, useCallback, useContext, useMemo, useRef, useState, ReactNode } from 'react';
import './Toast.scss';

export type ToastVariant = 'error' | 'success' | 'info';

export interface Toast {
  id: number;
  message: string;
  variant: ToastVariant;
}

type ToastContextType = {
  /** @returns The toast's id, so a caller can dismiss it early */
  showToast: (message: string, variant?: ToastVariant) => number;
  dismissToast: (id: number) => void;
};

const ToastContext = createContext<ToastContextType>({
  showToast: () => 0,
  dismissToast: () => {},
});

export const useToast = () => useContext(ToastContext);

/** How long a toast stays up. Errors linger — they usually need reading. */
const DURATION_MS: Record<ToastVariant, number> = {
  error: 8000,
  success: 3000,
  info: 5000,
};

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(toast => toast.id !== id));
  }, []);

  const showToast = useCallback((message: string, variant: ToastVariant = 'error') => {
    const id = nextId.current++;
    setToasts(prev => [...prev, { id, message, variant }]);
    setTimeout(() => dismissToast(id), DURATION_MS[variant]);
    return id;
  }, [dismissToast]);

  const value = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* aria-live so a failure is announced, not just drawn */}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map(toast => (
          <div key={toast.id} className={`toast toast--${toast.variant}`}>
            <span className="toast-message">{toast.message}</span>
            <button
              type="button"
              className="toast-dismiss"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
            >
              &times;
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
