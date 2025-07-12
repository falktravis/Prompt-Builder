"use client";

/**
 * ModalBase component
 * Reusable modal dialog with overlay
 */

import React, { useEffect, useRef } from "react";
import { Button, Typography } from "antd";
import { CloseOutlined } from "@ant-design/icons";
import "./Modal.css";

interface ModalBaseProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  className?: string;
}

const ModalBase: React.FC<ModalBaseProps> = ({ 
  isOpen, 
  onClose, 
  title, 
  children,
  className = "" 
}) => {
  const modalRef = useRef<HTMLDivElement>(null);

  // Handle escape key to close modal
  useEffect(() => {
    const handleEscapeKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscapeKey);
    return () => {
      document.removeEventListener("keydown", handleEscapeKey);
    };
  }, [isOpen, onClose]);

  // Handle click outside to close modal
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(e.target as Node) && isOpen) {
        onClose();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div ref={modalRef} className={`modal-content ${className}`}>
        <div className="modal-header">
          <Typography.Title level={3}>{title}</Typography.Title>
          <Button 
            type="text" 
            icon={<CloseOutlined />}
            className="modal-close" 
            onClick={onClose} 
            aria-label="Close modal"
          />
        </div>
        <div className="modal-body">
          {children}
        </div>
      </div>
    </div>
  );
};

export default ModalBase;