import { AUDIENCE_NOT_FILTERED, type BroadcastPreview } from "../lib/broadcast";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { Button, Notice, Skeleton } from "../ui/primitives";
import { fmtNumber, platformLabel } from "../ui/format";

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
  const count = p.preview?.recipients;
  const canSend = !p.sending && !p.loadingPreview && !p.previewError && typeof count === "number" && count > 0;

  return (
    <Dialog
      open={p.open}
      onClose={p.onCancel}
      dismissable={!p.sending}
      title={p.repeatWarning ? "Send the same notification again?" : "Send this notification to everyone?"}
      description="Review the recipients and the message. A broadcast cannot be recalled."
      footer={
        <>
          <Button onClick={p.onCancel} disabled={p.sending}>
            Cancel
          </Button>
          <Button variant={p.repeatWarning ? "danger" : "primary"} icon="send" onClick={p.onConfirm} disabled={!canSend} loading={p.sending}>
            {p.sending ? "Sending…" : typeof count === "number" ? `Send to ${fmtNumber(count)} device${count === 1 ? "" : "s"}` : "Send"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-[13px]">
        {p.repeatWarning ? <Notice tone="warning">{p.repeatWarning}</Notice> : null}

        <div className="rounded-md border border-ink-200 p-4">
          <div className="text-[12px] font-medium text-ink-500">Recipients</div>
          {p.loadingPreview ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-7 w-32" />
              <Skeleton className="h-3.5 w-48" />
            </div>
          ) : p.previewError ? (
            <p className="mt-1 text-danger-700">{p.previewError}</p>
          ) : (
            <>
              <p className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.02em] tabular" data-testid="recipient-count">
                {count} device{count === 1 ? "" : "s"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(p.preview?.byPlatform ?? {}).map(([k, n]) => (
                  <span key={k} className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2 py-0.5 text-[12px] text-ink-700">
                    <Icon name="phone" size={12} /> {platformLabel(k)} {fmtNumber(n)}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-ink-600">
                {p.preview?.customerDevices} signed-in customer device(s), {p.preview?.guestDevices} guest device(s).
                {p.preview?.excludedOptedOutDevices
                  ? ` ${p.preview.excludedOptedOutDevices} device(s) of customers who turned notifications off are excluded.`
                  : ""}
              </p>
            </>
          )}
        </div>

        <Notice tone="warning">
          <span className="font-medium">Audience: {p.audienceLabel}.</span> {AUDIENCE_NOT_FILTERED}
        </Notice>

        <div className="rounded-md bg-ink-50 p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-brand-500 text-[11px] font-black tracking-[-0.06em] text-ink-950">fs</div>
            <div className="min-w-0">
              <p className="font-semibold text-ink-900">{p.title}</p>
              <p className="mt-0.5 whitespace-pre-wrap text-ink-700">{p.message}</p>
            </div>
          </div>
          <p className="mt-3 border-t border-ink-200 pt-2 text-[12px] text-ink-500">On tap: {p.destinationLabel}</p>
        </div>

        <p className="text-[12px] leading-relaxed text-ink-500">
          This cannot be undone. The result shows how many devices Expo accepted; delivery to Apple/Google can be checked about 15 minutes
          later. Whether each phone displayed it is not tracked.
        </p>
      </div>
    </Dialog>
  );
}
