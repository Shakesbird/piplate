import React, { useId, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface PickerProps {
  title: string;
  subtitle: string;
  closeLabel: string;
  onClose: () => void;
  search?: React.ReactNode;
  children: React.ReactNode;
}

export default function PlannerPicker({ title, subtitle, closeLabel, onClose, search, children }: PickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const element = dialog.current!;
    const viewport = window.visualViewport;
    const fitKeyboard = () => {
      element.style.setProperty('--visible-height', `${viewport?.height ?? window.innerHeight}px`);
      element.style.top = `${viewport?.offsetTop ?? 0}px`;
    };
    fitKeyboard();
    element.showModal();
    viewport?.addEventListener('resize', fitKeyboard);
    viewport?.addEventListener('scroll', fitKeyboard);
    return () => {
      viewport?.removeEventListener('resize', fitKeyboard);
      viewport?.removeEventListener('scroll', fitKeyboard);
      element.close();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="planner-picker"
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div style={{ height: search ? 'min(100%, 48rem)' : undefined }} className="flex flex-col max-h-full w-full max-w-md rounded-[1.75rem] bg-[#FFFDF8] p-4 shadow-2xl">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h3 id={titleId} className="font-display text-2xl leading-tight">{title}</h3>
            <p className="text-sm text-[#675E54] mt-1 line-clamp-2 break-words">{subtitle}</p>
          </div>
          <button onClick={onClose} className="touch-button bg-[#EEE8DD] focus-visible:outline-[#9A6A56] focus-visible:outline-offset-2" aria-label={closeLabel}><X size={20} /></button>
        </div>
        {search}
        <div className="flex flex-col gap-2 min-h-0 overflow-y-auto overscroll-contain [&>button]:shrink-0">
          {children}
        </div>
      </div>
    </dialog>
  );
}
