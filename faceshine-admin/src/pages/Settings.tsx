// src/pages/Settings.tsx
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { getSettings, updateSettings, type Settings } from "../api/settings";
import { useNavigate } from "react-router-dom";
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
    ipWhitelist?: string;

    // Integration settings
    analyticsEnabled?: boolean;
    googleAnalyticsId?: string;
    facebookPixelId?: string;
    mailchimpApiKey?: string;
    stripeApiKey?: string;

    // App settings
    maintenanceMode?: boolean;
    debugMode?: boolean;
    autoBackup?: boolean;
    backupFrequency?: string;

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
    ipWhitelist: "",

    analyticsEnabled: true,
    googleAnalyticsId: "",
    facebookPixelId: "",
    mailchimpApiKey: "",
    stripeApiKey: "",

    maintenanceMode: false,
    debugMode: false,
    autoBackup: true,
    backupFrequency: "daily",

    _dirty: false,
    _activeTab: "general"
};

const SETTINGS_TABS = [
    { id: "general", name: "General", icon: "⚙️" },
    { id: "branding", name: "Branding", icon: "🎨" },
    { id: "loyalty", name: "Loyalty", icon: "🎁" },
    { id: "notifications", name: "Notifications", icon: "🔔" },
    { id: "security", name: "Security", icon: "🔒" },
    { id: "integrations", name: "Integrations", icon: "🔗" },
    { id: "advanced", name: "Advanced", icon: "⚡" }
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
                ipWhitelist: (form.ipWhitelist ?? "").trim(),

                // Integration settings
                analyticsEnabled: form.analyticsEnabled ?? true,
                googleAnalyticsId: (form.googleAnalyticsId ?? "").trim(),
                facebookPixelId: (form.facebookPixelId ?? "").trim(),
                mailchimpApiKey: (form.mailchimpApiKey ?? "").trim(),
                stripeApiKey: (form.stripeApiKey ?? "").trim(),

                // Advanced settings
                maintenanceMode: form.maintenanceMode ?? false,
                debugMode: form.debugMode ?? false,
                autoBackup: form.autoBackup ?? true,
                backupFrequency: form.backupFrequency ?? "daily",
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
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-semibold text-gray-900">Settings Dashboard</h1>
                    <p className="text-sm text-gray-600 mt-1">Configure your FaceShine application settings</p>
                </div>
                <div className="flex items-center gap-3">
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
                    <button className="bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 transition-colors">
                        Export Settings
                    </button>
                </div>
            </div>

            {/* Settings Navigation Tabs */}
            <div className="bg-white rounded-lg border border-gray-200 p-1">
                <div className="flex flex-wrap gap-1">
                    {SETTINGS_TABS.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setTab(tab.id)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${form._activeTab === tab.id
                                    ? 'bg-blue-600 text-white'
                                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                                }`}
                        >
                            <span>{tab.icon}</span>
                            {tab.name}
                        </button>
                    ))}
                </div>
            </div>

            {/* Settings Content */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
                {form._activeTab === "general" && <GeneralSettings form={form} setField={setField} />}
                {form._activeTab === "branding" && <BrandingSettings form={form} setField={setField} />}
                {form._activeTab === "loyalty" && <LoyaltySettings form={form} setField={setField} />}
                {form._activeTab === "notifications" && <NotificationSettings form={form} setField={setField} />}
                {form._activeTab === "security" && <SecuritySettings form={form} setField={setField} />}
                {form._activeTab === "integrations" && <IntegrationSettings form={form} setField={setField} />}
                {form._activeTab === "advanced" && <AdvancedSettings form={form} setField={setField} />}
            </div>

            {/* Action Buttons */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                    <div className="text-sm text-gray-600">
                        {form._dirty ? "You have unsaved changes" : "All changes saved"}
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 transition-colors"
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
                <h3 className="text-lg font-semibold text-gray-900">General Settings</h3>
                <p className="text-sm text-gray-500">Basic store information and configuration</p>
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
                <h3 className="text-lg font-semibold text-gray-900">Branding Settings</h3>
                <p className="text-sm text-gray-500">Configure your store branding and Shopify integration</p>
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
                <label className="block text-sm font-medium text-gray-700 mb-2">Theme</label>
                <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    value={form.theme ?? "light"}
                    onChange={setField("theme")}
                >
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                    <option value="system">System</option>
                </select>
                <p className="mt-1 text-xs text-gray-500">Applied live to the admin UI for preview.</p>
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

            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">IP Whitelist (Optional)</label>
                <textarea
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 h-20"
                    placeholder="192.168.1.1&#10;10.0.0.0/8&#10;203.0.113.0/24"
                    value={form.ipWhitelist ?? ""}
                    onChange={setField("ipWhitelist")}
                />
                <p className="mt-1 text-xs text-gray-500">One IP address or CIDR block per line. Leave empty to allow all IPs.</p>
            </div>
        </div>
    );
}

function IntegrationSettings({ form, setField }: { form: Form; setField: any }) {
    return (
        <div className="space-y-6">
            <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900">Integration Settings</h3>
                <p className="text-sm text-gray-500">Configure third-party integrations and analytics</p>
            </div>

            <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">Analytics</h4>
                        <p className="text-sm text-gray-500">Enable analytics tracking</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.analyticsEnabled ?? true}
                            onChange={setField("analyticsEnabled")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Google Analytics ID</label>
                    <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="G-XXXXXXXXXX"
                        value={form.googleAnalyticsId ?? ""}
                        onChange={setField("googleAnalyticsId")}
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Facebook Pixel ID</label>
                    <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="123456789012345"
                        value={form.facebookPixelId ?? ""}
                        onChange={setField("facebookPixelId")}
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Mailchimp API Key</label>
                    <input
                        type="password"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="••••••••••••••••"
                        value={form.mailchimpApiKey ?? ""}
                        onChange={setField("mailchimpApiKey")}
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Stripe API Key</label>
                    <input
                        type="password"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="sk_test_••••••••••••••••"
                        value={form.stripeApiKey ?? ""}
                        onChange={setField("stripeApiKey")}
                    />
                </div>
            </div>
        </div>
    );
}

function AdvancedSettings({ form, setField }: { form: Form; setField: any }) {
    return (
        <div className="space-y-6">
            <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900">Advanced Settings</h3>
                <p className="text-sm text-gray-500">System configuration and maintenance options</p>
            </div>

            <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">Maintenance Mode</h4>
                        <p className="text-sm text-gray-500">Temporarily disable the store for maintenance</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.maintenanceMode ?? false}
                            onChange={setField("maintenanceMode")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>

                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">Debug Mode</h4>
                        <p className="text-sm text-gray-500">Enable detailed error logging and debugging</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.debugMode ?? false}
                            onChange={setField("debugMode")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>

                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                        <h4 className="font-medium text-gray-900">Auto Backup</h4>
                        <p className="text-sm text-gray-500">Automatically backup data and settings</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={form.autoBackup ?? true}
                            onChange={setField("autoBackup")}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                </div>
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Backup Frequency</label>
                <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    value={form.backupFrequency ?? "daily"}
                    onChange={setField("backupFrequency")}
                >
                    <option value="hourly">Hourly</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                </select>
                <p className="mt-1 text-xs text-gray-500">How often to create automatic backups</p>
            </div>

            <div className="border-t border-gray-200 pt-6">
                <h4 className="font-medium text-gray-900 mb-4">Danger Zone</h4>
                <div className="space-y-3">
                    <button className="w-full px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 transition-colors">
                        Reset All Settings
                    </button>
                    <button className="w-full px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 transition-colors">
                        Clear All Data
                    </button>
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
