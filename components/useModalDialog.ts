'use client';

import { useEffect, useId, useRef, type RefObject } from 'react';

interface UseModalDialogOptions {
  isOpen: boolean;
  onClose: () => void;
}

interface UseModalDialogResult {
  dialogRef: RefObject<HTMLDialogElement>;
  titleId: string;
  dialogProps: Record<string, string>;
}

function isPointerOutsideDialog(dialog: HTMLDialogElement, clientX: number, clientY: number): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

/**
 * Synchronizes a mounted native <dialog> with React state using showModal()/close()
 * and provides a getBoundingClientRect() light-dismiss fallback when `closedBy` is unsupported.
 */
export function useModalDialog({ isOpen, onClose }: UseModalDialogOptions): UseModalDialogResult {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const isOpenRef = useRef(isOpen);
  const onCloseRef = useRef(onClose);
  const pointerDownOutsideRef = useRef(false);

  isOpenRef.current = isOpen;
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already modal or detached
        }
      }
    } else if (dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      dialog.returnValue = '';
      pointerDownOutsideRef.current = false;
      if (isOpenRef.current) {
        onCloseRef.current();
      }
    };

    dialog.addEventListener('close', handleNativeClose);

    const supportsClosedBy =
      typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

    if (supportsClosedBy) {
      return () => {
        dialog.removeEventListener('close', handleNativeClose);
      };
    }

    const handlePointerDown = (e: PointerEvent) => {
      if (!dialog.open || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) {
        pointerDownOutsideRef.current = false;
        return;
      }
      pointerDownOutsideRef.current = isPointerOutsideDialog(dialog, e.clientX, e.clientY);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const wasDownOutside = pointerDownOutsideRef.current;
      pointerDownOutsideRef.current = false;
      if (!dialog.open || !wasDownOutside || !e.isPrimary) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      if (isPointerOutsideDialog(dialog, e.clientX, e.clientY)) {
        dialog.returnValue = '';
        dialog.close();
      }
    };

    const handlePointerCancel = () => {
      pointerDownOutsideRef.current = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    dialog.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
      dialog.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, []);

  return {
    dialogRef,
    titleId,
    dialogProps: {
      closedby: 'any',
      'aria-labelledby': titleId,
    },
  };
}
