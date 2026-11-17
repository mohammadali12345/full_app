import { useState } from "react";
import { api } from "../api/client";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { Badge, Button, Card, CardHeader, Field, Input, Mono, Notice, Textarea } from "../ui/primitives";
import { fmtDateTime, platformLabel } from "../ui/format";

type DeviceInfo = { platform: string; registeredAt: string };
type CheckResult = {
  customer: { email: string; name: string | null };
  notificationsEnabled: boolean;
  deviceCount: number;
  devices: DeviceInfo[];
  canSend: boolean;
};
type SendResult = {
  sent: boolean;
  error?: string;
  message?: string;
  deviceCount?: number;
  ticket?: { status: "ok"; id: string } | { status: "error"; message?: string; error?: string | null };
  note?: string;
};

function errorText(e: unknown): { error?: string; message: string; body?: SendResult } {
  const resp = (e as { response?: { status?: number; data?: SendResult } })?.response;
  if (resp?.data && typeof resp.data === "object") {
    return {
      error: resp.data.error,
      message: resp.data.message ?? `Request failed (HTTP ${resp.status ?? "?"}).`,
      body: resp.data,
    };
  }
  return { message: e instanceof Error ? e.message : "Request failed." };
}

/**
 * Sends ONE test notification to a single customer's only registered device.
 * Separate from the broadcast form: it calls /admin/push/test, which never broadcasts.
 */
export default function PushTestSend() {
  const [email, setEmail] = useState("");
  const [checkedEmail, setCheckedEmail] = useState<string | null>(null);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const [title, setTitle] = useState("Face Shine test");
  const [body, setBody] = useState("This is a test notification from the Face Shine admin.");
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);
  const [receipt, setReceipt] = useState<{ status: string; message?: string; error?: string | null } | null>(null);
  const [checkingReceipt, setCheckingReceipt] = useState(false);

  const checkReceipt = async (ticketId: string) => {
    setCheckingReceipt(true);
    try {
      const res = await api.post("/admin/push/test/receipt", { ticketId });
      setReceipt(res.data);
    } catch (e) {
      setReceipt({ status: "error", message: errorText(e).message });
    } finally {
      setCheckingReceipt(false);
    }
  };

  const normalized = email.trim().toLowerCase();
  const checkIsCurrent = check !== null && checkedEmail === normalized;
  const canSend = checkIsCurrent && check.canSend && !sending && title.trim() !== "" && body.trim() !== "";

  const onEmailChange = (v: string) => {
    setEmail(v);
    // Any change invalidates the previous check, so Send Test needs a fresh one.
    setCheck(null);
    setCheckedEmail(null);
    setCheckError(null);
    setResult(null);
  };

  const runCheck = async () => {
    if (!normalized) return;
    setChecking(true);
    setCheck(null);
    setCheckError(null);
    setResult(null);
    try {
      const res = await api.post<CheckResult>("/admin/push/test", { email: normalized, dryRun: true });
      setCheck(res.data);
      setCheckedEmail(normalized);
    } catch (e) {
      setCheckError(errorText(e).message);
    } finally {
      setChecking(false);
    }
  };

  const runSend = async () => {
    if (!canSend || !check) return;
    setSending(true);
    setResult(null);
    setReceipt(null);
    try {
      const res = await api.post<SendResult>("/admin/push/test", {
        email: normalized,
        title: title.trim(),
        body: body.trim(),
        expectedDevices: 1,
      });
      setResult(res.data);
    } catch (e) {
      const err = errorText(e);
      setResult(err.body ?? { sent: false, error: err.error, message: err.message });
    } finally {
      setSending(false);
      setConfirmOpen(false);
      // Require a fresh check before another send.
      setCheck(null);
      setCheckedEmail(null);
    }
  };

  const device = check?.devices[0];

  return (
    <Card>
      <CardHeader
        title="Test on one customer"
        description="Sends a single notification to one customer's only registered device. It never broadcasts."
        actions={<Badge tone="info">Safe test</Badge>}
      />

      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void runCheck();
        }}
      >
        <Input
          type="email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="customer@example.com"
          autoComplete="off"
          aria-label="Customer email"
          className="flex-1"
        />
        <Button type="submit" disabled={!normalized || checking} loading={checking} icon="search">
          Check devices
        </Button>
      </form>

      {checkError ? <Notice tone="danger" className="mt-3">{checkError}</Notice> : null}

      {checkIsCurrent && check ? (
        <div className="mt-4 rounded-md border border-ink-200 p-3.5 text-[13px]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 truncate font-medium text-ink-900">
              {check.customer.name ? `${check.customer.name} · ` : ""}
              {check.customer.email}
            </div>
            <Badge tone={check.canSend ? "success" : "warning"} dot>
              {check.deviceCount} device{check.deviceCount === 1 ? "" : "s"}
            </Badge>
          </div>
          {check.devices.length > 0 ? (
            <ul className="mt-2 space-y-1 text-ink-600">
              {check.devices.map((d, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  <Icon name="phone" size={13} /> {platformLabel(d.platform)} · registered {fmtDateTime(d.registeredAt)}
                </li>
              ))}
            </ul>
          ) : null}
          {!check.notificationsEnabled ? <p className="mt-2 text-warning-700">This customer turned notifications off. A test cannot be sent.</p> : null}
          {check.notificationsEnabled && check.deviceCount === 0 ? (
            <p className="mt-2 text-warning-700">No registered device. The customer must be signed in to the app with notifications allowed.</p>
          ) : null}
          {check.notificationsEnabled && check.deviceCount > 1 ? (
            <p className="mt-2 text-warning-700">More than one device is registered. A test is only allowed when exactly one device is found.</p>
          ) : null}
          {check.canSend ? <p className="mt-2 text-success-700">Exactly one eligible device. A test can be sent.</p> : null}
        </div>
      ) : null}

      {checkIsCurrent && check?.canSend ? (
        <div className="mt-4 space-y-3">
          <Field label="Title" htmlFor="test-title">
            <Input id="test-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Message" htmlFor="test-body">
            <Textarea id="test-body" value={body} maxLength={1000} rows={2} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <Button variant="primary" icon="send" disabled={!canSend} onClick={() => setConfirmOpen(true)}>
            Send test
          </Button>
        </div>
      ) : null}

      {result ? (
        <Notice
          className="mt-4"
          tone={result.sent ? "success" : "danger"}
          title={result.sent ? "Expo accepted the message (ticket ok)." : `Not sent${result.error ? `: ${result.error}` : ""}`}
        >
          {result.message ? <p>{result.message}</p> : null}
          {result.ticket ? (
            <p className="mt-1">
              Expo ticket: <Mono>{result.ticket.status}</Mono>
              {result.ticket.status === "ok" ? (
                <> · id <Mono>{result.ticket.id}</Mono></>
              ) : (
                <>
                  {result.ticket.error ? <> · <Mono>{result.ticket.error}</Mono></> : null}
                  {result.ticket.message ? <> · {result.ticket.message}</> : null}
                </>
              )}
            </p>
          ) : null}
          {result.note ? <p className="mt-1 opacity-80">{result.note}</p> : null}
          {result.ticket?.status === "ok" ? (
            <div className="mt-2">
              <Button
                size="sm"
                icon="refresh"
                loading={checkingReceipt}
                onClick={() => result.ticket?.status === "ok" && void checkReceipt(result.ticket.id)}
              >
                Check delivery receipt
              </Button>
              {receipt ? (
                <p className="mt-1.5">
                  Receipt: <Mono>{receipt.status}</Mono>
                  {receipt.error ? <> · <Mono>{receipt.error}</Mono></> : null}
                  {receipt.message ? <> · {receipt.message}</> : null}
                </p>
              ) : null}
            </div>
          ) : null}
        </Notice>
      ) : null}

      <Dialog
        open={confirmOpen}
        onClose={() => !sending && setConfirmOpen(false)}
        dismissable={!sending}
        size="sm"
        title="Send one test notification?"
        description={check?.customer.email}
        footer={
          <>
            <Button onClick={() => setConfirmOpen(false)} disabled={sending}>Cancel</Button>
            <Button variant="primary" icon="send" loading={sending} onClick={() => void runSend()} data-autofocus>
              Send test
            </Button>
          </>
        }
      >
        <div className="space-y-1.5 rounded-md bg-ink-50 p-3.5 text-[13px]">
          <div><span className="text-ink-500">Device:</span> {device ? platformLabel(device.platform) : "1 device"}</div>
          <div><span className="text-ink-500">Title:</span> {title.trim()}</div>
          <div className="text-ink-600">Only this device will receive it.</div>
        </div>
      </Dialog>
    </Card>
  );
}
