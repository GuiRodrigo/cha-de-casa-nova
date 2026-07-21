"use client";

export function ConfirmSubmit({ message, label, className }: { message: string; label: string; className?: string }) {
  return (
    <button
      type="submit"
      className={className ?? "text-sm font-bold text-red-600"}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {label}
    </button>
  );
}
