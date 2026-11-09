import { createPortal } from "react-dom";
import { AUDIENCE_NOT_FILTERED, type BroadcastPreview } from "../lib/broadcast";

type Props = {
  open: boolean;
  title: string;
  message: string;
  destinationLabel: string;
  audienceLabel: string;
  preview: BroadcastPreview | null;
  previewError: string | null;
  loadingPreview: boolean;
  sending: boolean;
  /** Set when the backend refused a duplicate: the admin is confirming an intentional repeat. */
  repeatWarning?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Final check before a broadcast: who receives it (real count from the server) and what they receive. */
export default function BroadcastConfirmDialog(p: Props) {
  if (!p.open) return null;
  const count = p.preview?.recipients;
  const canSend = !p.sending && !p.loadingPreview && !p.previewError && typeof count === "number" && count > 0;
  const platforms = p.preview
    ? Object.entries(p.preview.byPlatform)
        .map(([k, n]) => `${k === "ios" ? "iPhone" : k === "android" ? "Android" : k} ${n}`)
        .join(" · ")
    : "";

  // Portal: the page is inside an animated (transformed) container, which would clip a fixed overlay.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="broadcast-confirm-title">
      <div className="my-auto w-full max-w-lg rounded-xl bg-white shadow-xl">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 id="broadcast-confirm-title" className="text-lg font-semibold text-gray-900">
            {p.repeatWarning ? "Send the same notification again?" : "Send this notification to everyone?"}
          </h2>
        </div>
        <div className="space-y-4 px-5 py-4 text-sm text-gray-700">
          {p.repeatWarning ? (
            <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">{p.repeatWarning}</p>
          ) : null}

          <div className="rounded-lg border border-gray-200 p-3">
            <p className="text-xs uppercase tracking-wide text-gray-500">Recipients</p>
            {p.loadingPreview ? (
              <p className="mt-1">Counting devices…</p>
            ) : p.previewError ? (
              <p className="mt-1 text-red-700">{p.previewError}</p>
            ) : (
              <>
                <p className="mt-1 text-2xl font-semibold text-gray-900" data-testid="recipient-count">
                  {count} device{count === 1 ? "" : "s"}
                </p>
                <p className="text-gray-600">{platforms}</p>
                <p className="text-gray-600">
                  {p.preview?.customerDevices} signed-in customer device(s), {p.preview?.guestDevices} guest device(s).
                  {p.preview?.excludedOptedOutDevices ? ` ${p.preview.excludedOptedOutDevices} device(s) of customers who turned notifications off are excluded.` : ""}
                </p>
              </>
            )}
          </div>

          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
            <p>
              <span className="font-medium">Audience: {p.audienceLabel}.</span> {AUDIENCE_NOT_FILTERED}
            </p>
          </div>

          <div className="rounded-lg border border-gray-200 p-3">
            <p className="font-medium text-gray-900">{p.title}</p>
            <p className="mt-1 whitespace-pre-wrap text-gray-700">{p.message}</p>
            <p className="mt-2 text-xs text-gray-500">On tap: {p.destinationLabel}</p>
          </div>

          <p className="text-xs text-gray-500">
            This cannot be undone. The result shows how many devices Expo accepted; delivery to Apple/Google can be
            checked about 15 minutes later. Whether each phone displayed it is not tracked.
          </p>
        </div>
        <div className="flex justify-end gap-3 border-t border-gray-200 px-5 py-4">
          <button type="button" onClick={p.onCancel} disabled={p.sending} className="min-h-[40px] rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={p.onConfirm}
            disabled={!canSend}
            className="min-h-[40px] rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-gray-400"
          >
            {p.sending ? "Sending…" : typeof count === "number" ? `Send to ${count} device${count === 1 ? "" : "s"}` : "Send"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
