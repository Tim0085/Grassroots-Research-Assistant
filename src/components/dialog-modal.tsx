"use client";

import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { useEffect, useRef } from "react";
import { ModalPortal } from "@/components/modal-portal";

type DialogModalProps = {
  ariaDescribedBy?: string;
  ariaLabelledBy: string;
  backdropClassName?: string;
  children: ReactNode;
  className?: string;
  contentRef?: (node: HTMLDivElement | null) => void;
  dataState?: string;
  onClose: () => void;
};

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

function getFocusableElements(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) => {
    const style = window.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden" && !element.hasAttribute("aria-hidden");
  });
}

export function DialogModal({
  ariaDescribedBy,
  ariaLabelledBy,
  backdropClassName = "",
  children,
  className = "",
  contentRef,
  dataState,
  onClose,
}: DialogModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const frame = window.requestAnimationFrame(() => {
      const dialogElement = dialogRef.current;
      if (!dialogElement) return;

      const [firstFocusable] = getFocusableElements(dialogElement);
      (firstFocusable ?? dialogElement).focus();
    });

    return () => {
      window.cancelAnimationFrame(frame);

      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, []);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    const dialogElement = dialogRef.current;
    if (!dialogElement) {
      return;
    }

    const focusableElements = getFocusableElements(dialogElement);
    if (!focusableElements.length) {
      event.preventDefault();
      dialogElement.focus();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    const activeElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (event.shiftKey) {
      if (activeElement === firstElement || !dialogElement.contains(activeElement)) {
        event.preventDefault();
        lastElement.focus();
      }
      return;
    }

    if (activeElement === lastElement || !dialogElement.contains(activeElement)) {
      event.preventDefault();
      firstElement.focus();
    }
  }

  return (
    <ModalPortal>
      <div className={`modal-backdrop ${backdropClassName}`.trim()} data-state={dataState} onClick={onClose}>
        <div
          aria-describedby={ariaDescribedBy}
          aria-labelledby={ariaLabelledBy}
          aria-modal="true"
          className={`modal-card ${className}`.trim()}
          data-state={dataState}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={handleKeyDown}
          ref={(node) => {
            dialogRef.current = node;

            if (!contentRef) {
              return;
            }

            contentRef(node);
          }}
          role="dialog"
          tabIndex={-1}
        >
          {children}
        </div>
      </div>
    </ModalPortal>
  );
}
