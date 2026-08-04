"use client";

/**
 * ModalBase component
 * Reusable modal dialog with overlay
 */

import React, { useCallback, useEffect, useId, useRef } from "react";
import "./Modal.scss";

interface ModalBaseProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  className?: string;
}

/** Everything that can hold keyboard focus, minus anything explicitly removed from the tab order */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const ModalBase: React.FC<ModalBaseProps> = ({
  isOpen,
  onClose,
  title,
  children,
  className = ""
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  /** Whatever had focus before the dialog opened, so it can be handed back */
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  const focusableWithin = (root: ParentNode | null): HTMLElement[] => {
    if (!root) return [];
    // The selector already excludes disabled controls and tabindex="-1"; the
    // only extra case worth filtering is an element explicitly hidden from
    // assistive tech or by the `hidden` attribute. Deliberately not a layout
    // check (offsetParent/getClientRects), which reports everything as hidden
    // outside a real browser.
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      .filter(element => !element.hidden && element.getAttribute('aria-hidden') !== 'true');
  };

  /** Everything in the dialog that can be tabbed to, in DOM order */
  const getFocusable = useCallback((): HTMLElement[] => focusableWithin(modalRef.current), []);

  /**
   * Where focus should land on open: the first control in the body, so the user
   * starts on the content rather than on the close button that happens to come
   * first in DOM order.
   */
  const getInitialFocus = useCallback((): HTMLElement | null => {
    const body = modalRef.current?.querySelector('.modal-body') ?? null;
    return focusableWithin(body)[0] ?? getFocusable()[0] ?? modalRef.current;
  }, [getFocusable]);

  // Move focus into the dialog on open and give it back on close, so keyboard
  // users are not left tabbing through the page behind the overlay.
  useEffect(() => {
    if (!isOpen) return;

    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    // The children have mounted by now, so the first control is findable. Falls
    // back to the dialog itself when it has none, so the trap still has
    // something to hold.
    getInitialFocus()?.focus();

    return () => {
      previouslyFocusedRef.current?.focus?.();
    };
  }, [isOpen, getInitialFocus]);

  // Escape closes; Tab cycles within the dialog rather than escaping to the page
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }

      if (e.key !== "Tab" || !modalRef.current) return;

      const focusable = getFocusable();
      if (focusable.length === 0) {
        e.preventDefault();
        modalRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (e.shiftKey && (active === first || !modalRef.current.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, getFocusable]);

  // Close on an outside *click*, not mousedown: selecting text inside the dialog
  // and releasing the button over the overlay used to close it mid-selection and
  // throw the edit away. A click only counts as outside when its press started
  // outside too, so a selection that begins inside never closes the dialog.
  useEffect(() => {
    if (!isOpen) return;

    let pressStartedOutside = false;

    const isOutside = (target: EventTarget | null) =>
      !!modalRef.current && !modalRef.current.contains(target as Node);

    const handleMouseDown = (e: MouseEvent) => {
      pressStartedOutside = isOutside(e.target);
    };

    const handleClick = (e: MouseEvent) => {
      if (pressStartedOutside && isOutside(e.target)) onClose();
    };

    // Attached on the next tick: the very click that opened this dialog is still
    // propagating towards document, and would otherwise close it immediately.
    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleMouseDown);
      document.addEventListener("click", handleClick);
    }, 0);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("click", handleClick);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div
        ref={modalRef}
        className={`modal-content ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="modal-header">
          <h3 id={titleId}>{title}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">
            &times;
          </button>
        </div>
        <div className="modal-body">
          {children}
        </div>
      </div>
    </div>
  );
};

export default ModalBase;
