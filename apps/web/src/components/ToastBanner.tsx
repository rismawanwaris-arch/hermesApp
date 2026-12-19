import { Sparkles, X } from 'lucide-react';

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: { id: string; text: string } | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  return (
    <div className="fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-600 px-4 py-3 text-sm font-medium text-white shadow-lg lg:bottom-6 dark:border-indigo-700">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 shrink-0" />
        <span>{toast.text}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Tutup notifikasi"
        className="rounded-lg p-1 hover:bg-indigo-500"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
