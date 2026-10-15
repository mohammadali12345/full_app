// src/pages/Settings.tsx
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { getSettings, updateSettings, type Settings } from "../api/settings";
import { motion } from "framer-motion";

type Form = Settings & {
    // Enhanced settings
    storeName?: string;
    storeDescription?: string;
    contactEmail?: string;
    supportEmail?: string;
    phoneNumber?: string;
    address?: string;
    currency?: string;
    timezone?: string;
    language?: string;

    // Loyalty settings
    loyaltyProgramEnabled?: boolean;
    tierSystemEnabled?: boolean;
    pointsExpirationDays?: number;
    welcomeBonusPoints?: number;
    referralBonusPoints?: number;

    // Notification settings
    emailNotificationsEnabled?: boolean;
    pushNotificationsEnabled?: boolean;
    smsNotificationsEnabled?: boolean;
    orderConfirmationEmail?: boolean;
    shippingUpdateEmail?: boolean;
    loyaltyPointsEmail?: boolean;

    // Security settings
    twoFactorAuth?: boolean;
    sessionTimeout?: number;
    passwordPolicy?: string;

    // local-only helpers
    _dirty?: boolean;
    _activeTab?: string;
};

const DEFAULTS: Form = {
    earnRate: 1,
    theme: "light",
    shopifyStore: "",
    logoUrl: "",
    storeName: "FaceShine",
    storeDescription: "Premium skincare products",
    contactEmail: "",
    supportEmail: "",
    phoneNumber: "",
    address: "",
    currency: "USD",
    timezone: "UTC",
    language: "en",

    loyaltyProgramEnabled: true,
    tierSystemEnabled: true,
    pointsExpirationDays: 365,
    welcomeBonusPoints: 100,
    referralBonusPoints: 50,

    emailNotificationsEnabled: true,
    pushNotificationsEnabled: true,
    smsNotificationsEnabled: false,
    orderConfirmationEmail: true,
    shippingUpdateEmail: true,
    loyaltyPointsEmail: true,

    twoFactorAuth: false,
    sessionTimeout: 30,
    passwordPolicy: "medium",

    _dirty: false,
    _activeTab: "general"
};

const SETTINGS_TABS = [
    { id: "general", name: "General", icon: "⚙️" },
    { id: "branding", name: "Branding", icon: "🎨" },
    { id: "loyalty", name: "Loyalty", icon: "🎁" },
    { id: "notifications", name: "Notifications", icon: "🔔" },
    { id: "security", name: "Security", icon: "🔒" }
];

export default function SettingsPage() {
    const [form, setForm] = useState<Form>({ ...DEFAULTS });
    const [initial, setInitial] = useState<Form | null>(null);
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState<string>("");
    const [err, setErr] = useState<string>("");
    // const nav = useNavigate(); // Reserved for future navigation functionality
    const beforeUnloadBound = useRef(false);

    // load settings
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const s = await getSettings();
                if (!alive) return;
                setForm({ ...DEFAULTS, ...s, _dirty: false });
                setInitial({ ...DEFAULTS, ...s });
            } catch (e) {
                console.error("getSettings failed", e);
                setErr("Failed to load settings");
            }
        })();
        return () => {
            alive = false;
        };
    }, []);

    // warn on nav if dirty
    useEffect(() => {
        if (!beforeUnloadBound.current) {
            const handler = (e: BeforeUnloadEvent) => {
                if (form._dirty) {
                    e.preventDefault();
                    e.returnValue = "";
                }
            };
            window.addEventListener("beforeunload", handler);
            beforeUnloadBound.current = true;
            return () => window.removeEventListener("beforeunload", handler);
        }
    }, [form._dirty]);

    // Live theme apply
    useEffect(() => {
        const root = document.documentElement;
        const theme = form.theme ?? "light";
        if (theme === "dark") root.classList.add("dark");
        else if (theme === "light") root.classList.remove("dark");
        else {
            // system
            const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
            if (prefersDark) root.classList.add("dark");
            else root.classList.remove("dark");
        }
    }, [form.theme]);

    // Enhanced helpers
    const setField =
        <K extends keyof Form>(key: K) =>
            (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
                let value: any = e.target.value;

                // Handle different input types
                if (key === "earnRate" || key === "pointsExpirationDays" || key === "welcomeBonusPoints" || key === "referralBonusPoints" || key === "sessionTimeout") {
                    value = Number(e.target.value);
                } else if (key.includes("Enabled") || key.includes("Email") || key.includes("Auth") || key.includes("Mode") || key.includes("Backup")) {
                    value = (e.target as HTMLInputElement).checked;
                }

                setForm((f) => ({ ...f, [key]: value, _dirty: true }));
            };

    const setTab = (tabId: string) => {
        setForm((f) => ({ ...f, _activeTab: tabId }));
    };

    const reset = () => {
        if (initial) setForm({ ...initial, _dirty: false });
        setMsg("");
        setErr("");
    };

    const validate = (): string | null => {
        // Shopify Store validation
        if ((form.shopifyStore ?? "").trim() && !/\.myshopify\.com$/i.test(form.shopifyStore!.trim()) && !/^https?:\/\//i.test(form.shopifyStore!.trim())) {
            return "Shopify Store URL should be a full https:// link or end with .myshopify.com";
        }

        // Numeric validations
        if (form.earnRate != null && (isNaN(form.earnRate) || form.earnRate < 0)) {
            return "Earn rate must be a positive number.";
        }
        if (form.pointsExpirationDays != null && (isNaN(form.pointsExpirationDays) || form.pointsExpirationDays < 1)) {
            return "Points expiration days must be at least 1.";
        }
        if (form.sessionTimeout != null && (isNaN(form.sessionTimeout) || form.sessionTimeout < 5)) {
            return "Session timeout must be at least 5 minutes.";
        }

        // URL validations
        if ((form.logoUrl ?? "").trim() && !/^https?:\/\//i.test(form.logoUrl!.trim())) {
            return "Logo URL must start with http(s)://";
        }

        // Email validations
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if ((form.contactEmail ?? "").trim() && !emailRegex.test(form.contactEmail!.trim())) {
            return "Contact email must be a valid email address.";
        }
        if ((form.supportEmail ?? "").trim() && !emailRegex.test(form.supportEmail!.trim())) {
            return "Support email must be a valid email address.";
        }

        return null;
    };

    const save = async () => {
        const v = validate();
        if (v) {
            setErr(v);
            setMsg("");
            return;
        }
        setSaving(true);
        setErr("");
        try {
            const payload: Partial<Form> = {
                // Core settings
                shopifyStore: (form.shopifyStore ?? "").trim(),
                earnRate: Number(form.earnRate ?? 1),
                theme: form.theme ?? "light",
                logoUrl: (form.logoUrl ?? "").trim(),

                // Store settings
                storeName: (form.storeName ?? "").trim(),
                storeDescription: (form.storeDescription ?? "").trim(),
                contactEmail: (form.contactEmail ?? "").trim(),
                supportEmail: (form.supportEmail ?? "").trim(),
                phoneNumber: (form.phoneNumber ?? "").trim(),
                address: (form.address ?? "").trim(),
                currency: form.currency ?? "USD",
                timezone: form.timezone ?? "UTC",
                language: form.language ?? "en",

                // Loyalty settings
                loyaltyProgramEnabled: form.loyaltyProgramEnabled ?? true,
                tierSystemEnabled: form.tierSystemEnabled ?? true,
                pointsExpirationDays: Number(form.pointsExpirationDays ?? 365),
                welcomeBonusPoints: Number(form.welcomeBonusPoints ?? 100),
                referralBonusPoints: Number(form.referralBonusPoints ?? 50),

                // Notification settings
                emailNotificationsEnabled: form.emailNotificationsEnabled ?? true,
                pushNotificationsEnabled: form.pushNotificationsEnabled ?? true,
                smsNotificationsEnabled: form.smsNotificationsEnabled ?? false,
                orderConfirmationEmail: form.orderConfirmationEmail ?? true,
                shippingUpdateEmail: form.shippingUpdateEmail ?? true,
                loyaltyPointsEmail: form.loyaltyPointsEmail ?? true,

                // Security settings
                twoFactorAuth: form.twoFactorAuth ?? false,
                sessionTimeout: Number(form.sessionTimeout ?? 30),
                passwordPolicy: form.passwordPolicy ?? "medium",
            };

            await updateSettings(payload);
            setMsg("Settings saved successfully.");
            setInitial(payload as Form);
            setForm((f) => ({ ...f, _dirty: false }));
            setTimeout(() => setMsg(""), 3000);
        } catch (e) {
            console.error("updateSettings failed", e);
            setErr("Failed to save settings");
        } finally {
            setSaving(false);
        }
    };

    // Enhanced UI
    return (
        <div className="space-y-6">
            {/* Enhanced Header */}
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 dark:text-gray-100">Settings Dashboard</h1>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Configure your FaceShine application settings</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    {form._dirty && (
                        <motion.span
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800"
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ type: "spring", stiffness: 300, damping: 20 }}
                        >
                            Unsaved changes
                        </motion.span>
                    )}
                    {msg && (
                        <motion.span
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800"
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ type: "spring", stiffness: 300, damping: 20 }}
                        >
                            {msg}
                        </motion.span>
                    )}
                    {err && (
                        <motion.span
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800"
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ type: "spring", stiffness: 300, damping: 20 }}
                        >
                            {err}
                        </motion.span>
                    )}
                    <button
                        type="button"
                        className="min-h-[44px] bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 transition-colors"
                    >
                        Export Settings
                    </button>
                </div>
            </div>

            {/* Settings Navigation Tabs */}
            <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 p-1">
                <div className="flex flex-wrap gap-1">
                    {SETTINGS_TABS.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setTab(tab.id)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${form._activeTab === tab.id
                                ? 'bg-blue-600 text-white'
                                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800'
                                }`}
                        >
                            <span>{tab.icon}</span>
                            {tab.name}
                        </button>
                    ))}
                </div>
            </div>

            {/* Settings Content */}
            <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                {form._activeTab === "general" && <GeneralSettings form={form} setField={setField} />}
                {form._activeTab === "branding" && <BrandingSettings form={form} setField={setField} />}
                {form._activeTab === "loyalty" && <LoyaltySettings form={form} setField={setField} />}
                {form._activeTab === "notifications" && <NotificationSettings form={form} setField={setField} />}
                {form._activeTab === "security" && <SecuritySettings form={form} setField={setField} />}
            </div>

            {/* Action Buttons */}
            <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-sm text-gray-600 dark:text-gray-400">
                        {form._dirty ? "You have unsaved changes" : "All changes saved"}
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                        <button
                            className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 transition-colors"
                            onClick={reset}
                            disabled={saving || !form._dirty}
                            title="Revert unsaved edits"
                        >
                            Reset Changes
                        </button>
                        <button
                            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 transition-colors flex items-center gap-2"
                            onClick={save}
                            disabled={saving || !form._dirty}
                        >
                            {saving ? (
                                <>
                                    <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                    Save Settings
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ---------------- Settings Components ---------------- */

function GeneralSettings({ form, setField }: { form: Form; setField: any }) {
    return (
        <div className="space-y-6">
            <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">General Settings</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">Basic store information and configuration</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Store Name</label>
                    <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="FaceShine"
                        value={form.storeName ?? ""}
                        onChange={setField("storeName")}
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Currency</label>
                    <select
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        value={form.currency ?? "USD"}
                        onChange={setField("currency")}
                    >
                        <option value="USD">USD - US Dollar</option>
                        <option value="EUR">EUR - Euro</option>
                        <option value="GBP">GBP - British Pound</option>
                        <option value="CAD">CAD - Canadian Dollar</option>
                        <option value="AUD">AUD - Australian Dollar</option>
                    </select>
                </div>
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Store Description</label>
                <textarea
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 h-20"
                    placeholder="Premium skincare products for healthy, glowing skin"
                    value={form.storeDescription ?? ""}
                    onChange={setField("storeDescription")}
                />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Contact Email</label>
                    <input
                        type="email"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="contact@faceshine.com"
                        value={form.contactEmail ?? ""}
                        onChange={setField("contactEmail")}
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Support Email</label>
                    <input
                        type="email"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="support@faceshine.com"
                        value={form.supportEmail ?? ""}
                        onChange={setField("supportEmail")}
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Phone Number</label>
                    <input
                        type="tel"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="+1 (555) 123-4567"
                        value={form.phoneNumber ?? ""}
                        onChange={setField("phoneNumber")}
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Timezone</label>
                    <select
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        value={form.timezone ?? "UTC"}
                        onChange={setField("timezone")}
                    >
                        <option value="UTC">UTC</option>
                        <option value="America/New_York">Eastern Time</option>
                        <option value="America/Chicago">Central Time</option>
                        <option value="America/Denver">Mountain Time</option>
                        <option value="America/Los_Angeles">Pacific Time</option>
                        <option value="Europe/London">London</option>
                        <option value="Europe/Paris">Paris</option>
                        <option value="Asia/Tokyo">Tokyo</option>
                    </select>
                </div>
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Store Address</label>
                <textarea
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 h-20"
                    placeholder="123 Main Street, City, State, ZIP Code"
                    value={form.address ?? ""}
                    onChange={setField("address")}
                />
            </div>
        </div>
    );
}

function BrandingSettings({ form, setField }: { form: Form; setField: any }) {
    return (
        <div className="space-y-6">
            <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Branding Settings</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">Configure your store branding and Shopify integration</p>
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Shopify Store URL</label>
                <input
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="https://yourstore.myshopify.com"
                    value={form.shopifyStore ?? ""}
                    onChange={setField("shopifyStore")}
                    inputMode="url"
                />
                <p className="mt-1 text-xs text-gray-500">
                    Use your full store URL (recommended) or subdomain. Example: <code className="bg-gray-100 px-1 rounded">https://yourstore.myshopify.com</code>
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Logo URL</label>
                    <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="https://…/logo.png"
                        value={form.logoUrl ?? ""}
                        onChange={setField("logoUrl")}
                        inputMode="url"
                    />
                    <p className="mt-1 text-xs text-gray-500">PNG/SVG recommended. Shown in Admin nav and emails (optional).</p>
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Logo Preview</label>
                    <LogoPreview url={form.logoUrl ?? ""} />
                </div>
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-700 mb-4">Theme Selection</label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Light Theme Option */}
                    <div
                        className={`relative cursor-pointer rounded-lg border-2 p-4 transition-all ${form.theme === "light"
                            ? "border-blue-500 bg-blue-50"
                            : "border-gray-200 bg-white hover:border-gray-300"
                            }`}
                        onClick={() => setField("theme")({ target: { value: "light" } } as any)}
                    >
                        <div className="flex items-center justify-center mb-3">
                            <div className="w-12 h-12 bg-white border-2 border-gray-300 rounded-lg flex items-center justify-center">
                                <svg className="w-6 h-6 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd" />
                                </svg>
                            </div>
                        </div>
                        <h4 className="font-medium text-gray-900 dark:text-gray-100 text-center">Light Theme</h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 text-center mt-1">Clean and bright interface</p>
                        {form.theme === "light" && (
                            <div className="absolute top-2 right-2">
                                <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                </svg>
                            </div>
                        )}
                    </div>

                    {/* Dark Theme Option */}
                    <div
                        className={`relative cursor-pointer rounded-lg border-2 p-4 transition-all ${form.theme === "dark"
                            ? "border-blue-500 bg-blue-50"
                            : "border-gray-200 bg-white hover:border-gray-300"
                            }`}
                        onClick={() => setField("theme")({ target: { value: "dark" } } as any)}
                    >
                        <div className="flex items-center justify-center mb-3">
                            <div className="w-12 h-12 bg-gray-800 border-2 border-gray-600 rounded-lg flex items-center justify-center">
                                <svg className="w-6 h-6 text-gray-300" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
                                </svg>
                            </div>
                        </div>
                        <h4 className="font-medium text-gray-900 dark:text-gray-100 text-center">Dark Theme</h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 text-center mt-1">Easy on the eyes</p>
                        {form.theme === "dark" && (
                            <div className="absolute top-2 right-2">
                                <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                </svg>
                            </div>
                        )}
                    </div>

                    {/* System Theme Option */}
                    <div
                        className={`relative cursor-pointer rounded-lg border-2 p-4 transition-all ${form.theme === "system"
                            ? "border-blue-500 bg-blue-50"
                            : "border-gray-200 bg-white hover:border-gray-300"
                            }`}
                        onClick={() => setField("theme")({ target: { value: "system" } } as any)}
                    >
                        <div className="flex items-center justify-center mb-3">
                            <div className="w-12 h-12 bg-gradient-to-r from-gray-100 to-gray-800 border-2 border-gray-300 rounded-lg flex items-center justify-center">
                                <svg className="w-6 h-6 text-gray-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1V4zM3 10a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6zM14 9a1 1 0 00-1 1v6a1 1 0 001 1h2a1 1 0 001-1v-6a1 1 0 00-1-1h-2z" clipRule="evenodd" />
                                </svg>
                            </div>
                        </div>
                        <h4 className="font-medium text-gray-900 dark:text-gray-100 text-center">System</h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 text-center mt-1">Follows device settings</p>
                        {form.theme === "system" && (
                            <div className="absolute top-2 right-2">
                                <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                </svg>
                            </div>
                        )}
                    </div>
                </div>
                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Theme changes are applied live to the admin UI for preview.</p>
            </div>
        </div>
    );
}

function LoyaltySettings({ form, setField }: { form: Form; setField: any }) {
    return (
        <div className="space-y-6">
            <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900">Loyalty Program</h3>
                <p className="text-sm text-gray-500">Configure how customers earn and redeem loyalty points</p>
            </div>

            <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">Enable Loyalty Program</h4>
                        <p className="text-sm text-gray-500">Allow customers to earn and redeem points</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.loyaltyProgramEnabled ?? true}
                            onChange={setField("loyaltyProgramEnabled")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>

                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">Tier System</h4>
                        <p className="text-sm text-gray-500">Enable customer tiers (Bronze, Silver, Gold)</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.tierSystemEnabled ?? true}
                            onChange={setField("tierSystemEnabled")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Default Earn Rate (points per $1)</label>
                    <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        type="number"
                        step="0.1"
                        min={0}
                        value={form.earnRate ?? 1}
                        onChange={setField("earnRate")}
                    />
                    <p className="mt-1 text-xs text-gray-500">
                        Example: <code className="bg-gray-100 px-1 rounded">1</code> → 1 point per $1. <code className="bg-gray-100 px-1 rounded">2.5</code> → 2.5 points per $1.
                    </p>
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Points Expiration (days)</label>
                    <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        type="number"
                        min={1}
                        value={form.pointsExpirationDays ?? 365}
                        onChange={setField("pointsExpirationDays")}
                    />
                    <p className="mt-1 text-xs text-gray-500">How long points remain valid (0 = never expire)</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Welcome Bonus Points</label>
                    <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        type="number"
                        min={0}
                        value={form.welcomeBonusPoints ?? 100}
                        onChange={setField("welcomeBonusPoints")}
                    />
                    <p className="mt-1 text-xs text-gray-500">Points awarded to new customers</p>
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Referral Bonus Points</label>
                    <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        type="number"
                        min={0}
                        value={form.referralBonusPoints ?? 50}
                        onChange={setField("referralBonusPoints")}
                    />
                    <p className="mt-1 text-xs text-gray-500">Points awarded for successful referrals</p>
                </div>
            </div>
        </div>
    );
}

function NotificationSettings({ form, setField }: { form: Form; setField: any }) {
    return (
        <div className="space-y-6">
            <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900">Notification Settings</h3>
                <p className="text-sm text-gray-500">Configure how customers receive notifications</p>
            </div>

            <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">Email Notifications</h4>
                        <p className="text-sm text-gray-500">Send notifications via email</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.emailNotificationsEnabled ?? true}
                            onChange={setField("emailNotificationsEnabled")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>

                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">Push Notifications</h4>
                        <p className="text-sm text-gray-500">Send push notifications to mobile app</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.pushNotificationsEnabled ?? true}
                            onChange={setField("pushNotificationsEnabled")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>

                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">SMS Notifications</h4>
                        <p className="text-sm text-gray-500">Send notifications via SMS (requires SMS service)</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.smsNotificationsEnabled ?? false}
                            onChange={setField("smsNotificationsEnabled")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>
            </div>

            <div className="border-t border-gray-200 pt-6">
                <h4 className="font-medium text-gray-900 mb-4">Email Types</h4>
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-700">Order Confirmation</span>
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={form.orderConfirmationEmail ?? true}
                                onChange={setField("orderConfirmationEmail")}
                            />
                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                    </div>
                    <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-700">Shipping Updates</span>
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={form.shippingUpdateEmail ?? true}
                                onChange={setField("shippingUpdateEmail")}
                            />
                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                    </div>
                    <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-700">Loyalty Points Updates</span>
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={form.loyaltyPointsEmail ?? true}
                                onChange={setField("loyaltyPointsEmail")}
                            />
                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                    </div>
                </div>
            </div>
        </div>
    );
}

function SecuritySettings({ form, setField }: { form: Form; setField: any }) {
    return (
        <div className="space-y-6">
            <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900">Security Settings</h3>
                <p className="text-sm text-gray-500">Configure security and access controls</p>
            </div>

            <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">Two-Factor Authentication</h4>
                        <p className="text-sm text-gray-500">Require 2FA for admin access</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.twoFactorAuth ?? false}
                            onChange={setField("twoFactorAuth")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Session Timeout (minutes)</label>
                    <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        type="number"
                        min={5}
                        value={form.sessionTimeout ?? 30}
                        onChange={setField("sessionTimeout")}
                    />
                    <p className="mt-1 text-xs text-gray-500">How long before admin sessions expire</p>
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Password Policy</label>
                    <select
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        value={form.passwordPolicy ?? "medium"}
                        onChange={setField("passwordPolicy")}
                    >
                        <option value="low">Low - 6+ characters</option>
                        <option value="medium">Medium - 8+ chars, mixed case</option>
                        <option value="high">High - 8+ chars, mixed case, numbers, symbols</option>
                    </select>
                </div>
            </div>

        </div>
    );
}


function LogoPreview({ url }: { url: string }) {
    const [ok, setOk] = useState<boolean>(true);

    useEffect(() => {
        if (!url) { setOk(false); return; }
        setOk(true);
    }, [url]);

    return (
        <div className="space-y-2">
            <div className="rounded-lg border border-gray-200 p-4 bg-gray-50 w-40 h-24 flex items-center justify-center overflow-hidden">
                {ok && url ? (
                    <img
                        src={url}
                        className="max-h-16 object-contain"
                        onError={() => setOk(false)}
                        alt="Logo preview"
                    />
                ) : (
                    <div className="text-xs text-gray-500">No image</div>
                )}
            </div>
        </div>
    );
}
