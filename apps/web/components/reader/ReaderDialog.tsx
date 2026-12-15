import { ChevronDown } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

interface ReaderDialogProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
  reminder?: boolean;
}

export function ReaderDialog({ title, children, onClose, reminder = false }: ReaderDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      aria-label={title}
      className="m-auto w-[calc(100%-2rem)] max-w-[440px] overflow-hidden rounded-2xl border border-line bg-card p-0 text-ink shadow-calm backdrop:bg-black/25"
      data-reader-control="true"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget && !reminder) onClose();
      }}
      ref={dialog}
      role={reminder ? "alertdialog" : "dialog"}
    >
      <div className="flex max-h-[85dvh] flex-col p-4 pt-2">
        <div className="mb-2 flex min-h-11 shrink-0 items-center justify-between">
          <h2 className="font-semibold">{title}</h2>
          {!reminder && (
            <button className="flex h-11 items-center gap-1 px-2 text-sm text-moss" onClick={onClose} type="button">
              收起 <ChevronDown size={16} />
            </button>
          )}
        </div>
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </dialog>
  );
}
