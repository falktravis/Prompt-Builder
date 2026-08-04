"use client";

/**
 * ConfirmModal
 * One styled confirmation dialog for every destructive action.
 *
 * Replaces `window.confirm`, which blocked the main thread, ignored the app's
 * modal system and its theme, and — worse — was used for tree deletes while
 * closing a prompt tab deleted it outright with no confirmation at all.
 */

import React from "react";
import ModalBase from "./ModalBase";

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  /** The question, e.g. "Delete “Tone of voice”?" */
  message: React.ReactNode;
  /** Label for the confirming button. Defaults to "Delete". */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive. Default true. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  destructive = true,
  onConfirm,
  onCancel,
}) => (
  <ModalBase isOpen={isOpen} onClose={onCancel} title={title} className="confirm-modal">
    <div className="confirm-message">{message}</div>
    <div className="form-actions">
      <button type="button" onClick={onCancel}>
        {cancelLabel}
      </button>
      <button
        type="button"
        className={destructive ? "danger" : "primary"}
        onClick={onConfirm}
      >
        {confirmLabel}
      </button>
    </div>
  </ModalBase>
);

export default ConfirmModal;
