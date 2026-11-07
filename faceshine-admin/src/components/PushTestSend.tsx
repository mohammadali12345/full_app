import { useState } from "react";
import { api } from "../api/client";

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

const platformLabel = (p: string) => (p === "ios" ? "iPhone (iOS)" : p === "android" ? "Android" : p);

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
    const device = check.devices[0];
    const ok = window.confirm(
      `Send ONE test notification to ${check.customer.email}?\n\n` +
        `Device: ${device ? platformLabel(device.platform) : "1 device"}\n` +
        `Title: ${title.trim()}\n\n` +
        "Only this device will receive it. Continue?"
    );
    if (!ok) return;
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
      // Require a fresh check before another send.
      setCheck(null);
      setCheckedEmail(null);
    }
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
      <h3 className="text-lg font-semibold text-gray-900">Send test to one customer</h3>
      <p className="mt-1 text-sm text-gray-600">
        Sends a single test notification to one customer's only registered device. It never broadcasts.
      </p>

      <div className="mt-4 flex flex-col sm:flex-row gap-3">
        <input
          type="email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="customer@example.com"
          autoComplete="off"
          className="flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        <button
          type="button"
          onClick={runCheck}
          disabled={!normalized || checking}
          className="min-h-[44px] px-4 py-2 border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-50 disabled:opacity-50"
        >
          {checking ? "Checking…" : "Check devices"}
        </button>
      </div>

      {checkError && <p className="mt-3 text-sm text-red-700">{checkError}</p>}

      {checkIsCurrent && check && (
        <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm">
          <div className="font-medium text-gray-900">
            {check.customer.name ? `${check.customer.name} · ` : ""}
            {check.customer.email}
          </div>
          <div className="mt-1 text-gray-700">
            Registered devices: <span className="font-semibold">{check.deviceCount}</span>
          </div>
          {check.devices.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-gray-700">
              {check.devices.map((d, i) => (
                <li key={i}>
                  {platformLabel(d.platform)}, registered {new Date(d.registeredAt).toLocaleString()}
                </li>
              ))}
            </ul>
          )}
          {!check.notificationsEnabled && (
            <p className="mt-2 text-amber-800">This customer turned notifications off. A test cannot be sent.</p>
          )}
          {check.notificationsEnabled && check.deviceCount === 0 && (
            <p className="mt-2 text-amber-800">
              No registered device. The customer must be signed in to the app with notifications allowed.
            </p>
          )}
          {check.notificationsEnabled && check.deviceCount > 1 && (
            <p className="mt-2 text-amber-800">
              More than one device is registered. A test is only allowed when exactly one device is found.
            </p>
          )}
          {check.canSend && <p className="mt-2 text-green-800">Exactly one eligible device. A test can be sent.</p>}
        </div>
      )}

      {checkIsCurrent && check?.canSend && (
        <div className="mt-4 grid grid-cols-1 gap-3">
          <input
            type="text"
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            placeholder="Title"
          />
          <textarea
            value={body}
            maxLength={1000}
            rows={2}
            onChange={(e) => setBody(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            placeholder="Message"
          />
        </div>
      )}

      <div className="mt-4">
        <button
          type="button"
          onClick={runSend}
          disabled={!canSend}
          className="min-h-[44px] px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-black disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {sending ? "Sending…" : "Send test"}
        </button>
      </div>

      {result && (
        <div
          className={`mt-4 rounded-lg border p-4 text-sm ${
            result.sent ? "border-green-200 bg-green-50 text-green-900" : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {result.sent ? (
            <p className="font-medium">Expo accepted the message (ticket ok).</p>
          ) : (
            <p className="font-medium">Not sent{result.error ? `: ${result.error}` : ""}</p>
          )}
          {result.message && <p className="mt-1">{result.message}</p>}
          {result.ticket && (
            <p className="mt-1">
              Expo ticket: <code>{result.ticket.status}</code>
              {result.ticket.status === "ok" ? (
                <> · id <code>{result.ticket.id}</code></>
              ) : (
                <>
                  {result.ticket.error ? <> · <code>{result.ticket.error}</code></> : null}
                  {result.ticket.message ? <> · {result.ticket.message}</> : null}
                </>
              )}
            </p>
          )}
          {result.note && <p className="mt-1 opacity-80">{result.note}</p>}
          {result.ticket?.status === "ok" && (
            <div className="mt-2">
              <button
                type="button"
                onClick={() => result.ticket?.status === "ok" && checkReceipt(result.ticket.id)}
                disabled={checkingReceipt}
                className="min-h-[36px] px-3 py-1 border border-current rounded-lg disabled:opacity-50"
              >
                {checkingReceipt ? "Checking..." : "Check delivery receipt"}
              </button>
              {receipt && (
                <p className="mt-1">
                  Receipt: <code>{receipt.status}</code>
                  {receipt.error ? <> · <code>{receipt.error}</code></> : null}
                  {receipt.message ? <> · {receipt.message}</> : null}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
