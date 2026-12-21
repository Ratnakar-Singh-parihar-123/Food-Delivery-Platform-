import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle, LoaderCircle, Save, Settings } from "lucide-react";
import {
  getAllTiffinHousesApi,
  getAllVendorsApi,
  getFinancialConfiguration,
  updateTiffinHouseCommissionRuleApi,
  updateVendorCommissionRulesApi,
  updateFinancialConfiguration,
} from "../../../src/api/adminApi";
import {
  AdminPageHeader,
  AdminLoadingState,
} from "../../components/ui/AdminUI";

const fields = [
  { key: "tiffinCommissionBps", label: "Tiffin house commission", unit: "%", scale: 100, step: 0.01 },
  { key: "packagingFeePaise", label: "Packaging fee", unit: "₹", scale: 100, step: 0.01 },
  { key: "platformFeePaise", label: "Platform fee", unit: "₹", scale: 100, step: 0.01 },
  { key: "deliveryBaseFeePaise", label: "Customer delivery base fee", unit: "₹", scale: 100, step: 0.01 },
  { key: "deliveryPerKmPaise", label: "Customer delivery fee per km", unit: "₹", scale: 100, step: 0.01 },
  { key: "deliveryMinimumFeePaise", label: "Customer minimum delivery fee", unit: "₹", scale: 100, step: 0.01 },
  { key: "riderBaseDeliveryPaise", label: "Rider base delivery earning", unit: "₹", scale: 100, step: 0.01 },
  { key: "riderPerKmPaise", label: "Rider earning per km", unit: "₹", scale: 100, step: 0.01 },
  { key: "riderMinimumDeliveryPaise", label: "Rider minimum delivery earning", unit: "₹", scale: 100, step: 0.01 },
  { key: "riderIncentivePerDeliveryPaise", label: "Rider incentive per delivery", unit: "₹", scale: 100, step: 0.01 },
  { key: "riderCashLimitPaise", label: "Rider cash collection limit", unit: "₹", scale: 100, step: 0.01 },
  { key: "riderPayoutMinimumPaise", label: "Minimum rider payout", unit: "₹", scale: 100, step: 0.01 },
  { key: "riderPayoutHoldDays", label: "Rider payout hold", unit: "days", scale: 1, step: 1 },
  { key: "riderPayoutDayOfWeek", label: "Rider payout weekday (0 Sunday–6 Saturday)", unit: "", scale: 1, step: 1 },
  { key: "minimumOrderPaise", label: "Minimum order amount", unit: "₹", scale: 100, step: 0.01 },
  { key: "vendorAcceptanceTimeoutMinutes", label: "Vendor acceptance timeout", unit: "minutes", scale: 1, step: 1 },
  { key: "codMaximumOrderPaise", label: "Maximum COD order amount (0 = no limit)", unit: "₹", scale: 100, step: 0.01 },
  { key: "weeklySettlementDay", label: "Weekly settlement weekday (0 Sunday–6 Saturday)", unit: "", scale: 1, step: 1 },
  { key: "settlementCutoffHour", label: "Settlement cutoff hour (0–23)", unit: "", scale: 1, step: 1 },
  { key: "settlementCutoffMinute", label: "Settlement cutoff minute (0–59)", unit: "", scale: 1, step: 1 },
  { key: "minimumVendorPayoutPaise", label: "Minimum vendor payout", unit: "₹", scale: 100, step: 0.01 },
];

const numberFromStored = (value, scale) =>
  Number.isFinite(Number(value)) ? Number(value) / scale : "";

const overrideGlobalRuleKeys = {
  foodOrders: "foodOrderCommission",
  tableReservations: "tableReservationCommission",
  eventBookings: "eventBookingCommission",
  roomReservations: "roomReservationCommission",
};

export default function AdminFinancialSettings() {
  const [settings, setSettings] = useState(null);
  const [version, setVersion] = useState("");
  const [revision, setRevision] = useState(0);
  const [reason, setReason] = useState("");
  const [effectiveAt, setEffectiveAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [vendors, setVendors] = useState([]);
  const [tiffinHouses, setTiffinHouses] = useState([]);
  const [selectedEntityType, setSelectedEntityType] = useState("vendor");
  const [selectedVendorId, setSelectedVendorId] = useState("");
  const [vendorRules, setVendorRules] = useState(null);
  const [savingVendorRules, setSavingVendorRules] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      getFinancialConfiguration(),
      getAllVendorsApi({
        page: 1,
        limit: 100,
        businessType: "restaurant,dhaba,cafe",
      }),
      getAllTiffinHousesApi({ page: 1, limit: 100 }),
    ])
      .then(([response, vendorResponse, tiffinResponse]) => {
        if (!active) return;
        const current = response?.data?.active;
        setSettings(current?.settings || response?.data?.defaults || {});
        setVersion(current?.version || "");
        setRevision(current?.revision || 0);
        const nextVendors = vendorResponse?.data?.vendors || [];
        setVendors(nextVendors);
        setSelectedVendorId(String(nextVendors[0]?._id || ""));
        setVendorRules(nextVendors[0]?.commissionOverrides || {});
        const nextTiffinHouses =
          tiffinResponse?.data?.tiffinHouses || [];
        setTiffinHouses(nextTiffinHouses);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError?.response?.data?.message ||
              "Could not load financial configuration.",
          );
        }
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const selectVendor = (vendorId) => {
    setSelectedVendorId(vendorId);
    const entities = selectedEntityType === "tiffinHouse" ? tiffinHouses : vendors;
    const entity = entities.find((item) => String(item._id) === vendorId);
    setVendorRules(entity?.commissionOverrides || {});
  };

  const selectEntityType = (entityType) => {
    const entities = entityType === "tiffinHouse" ? tiffinHouses : vendors;
    setSelectedEntityType(entityType);
    setSelectedVendorId(String(entities[0]?._id || ""));
    setVendorRules(entities[0]?.commissionOverrides || {});
  };

  const saveVendorRules = async (event) => {
    event?.preventDefault?.();
    if (!selectedVendorId || !vendorRules) return;
    setSavingVendorRules(true);
    setError("");
    setSuccess("");
    try {
      if (selectedEntityType === "tiffinHouse") {
        const override = vendorRules.foodOrders || null;
        const response = await updateTiffinHouseCommissionRuleApi(
          selectedVendorId,
          override,
        );
        const commissionOverrides =
          response?.data?.commissionOverrides || { foodOrders: override };
        setVendorRules(commissionOverrides);
        setTiffinHouses((current) =>
          current.map((house) =>
            String(house._id) === selectedVendorId
              ? { ...house, commissionOverrides }
              : house,
          ),
        );
      } else {
        const commissionOverrides = {
          foodOrders: vendorRules.foodOrders || null,
          tableReservations: vendorRules.tableReservations || null,
          eventBookings: vendorRules.eventBookings || null,
          roomReservations: vendorRules.roomReservations || null,
        };
        const response = await updateVendorCommissionRulesApi(
          selectedVendorId,
          commissionOverrides,
        );
        const savedRules =
          response?.data?.commissionOverrides || commissionOverrides;
        setVendorRules(savedRules);
        setVendors((current) =>
          current.map((vendor) =>
            String(vendor._id) === selectedVendorId
              ? { ...vendor, commissionOverrides: savedRules }
              : vendor,
          ),
        );
      }
      setSuccess("Vendor-specific commission override was saved.");
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          "Could not save vendor commission overrides.",
      );
    } finally {
      setSavingVendorRules(false);
    }
  };

  const updateVendorRule = (ruleName, field, value) => {
    const globalRule = settings[overrideGlobalRuleKeys[ruleName]] || {};
    setVendorRules((current) => ({
      ...current,
      [ruleName]: current?.[ruleName]
        ? { ...current[ruleName], [field]: value }
        : {
            enabled: true,
            type: globalRule.type || "percentage",
            rateBps: globalRule.rateBps ?? 0,
            fixedPaise: globalRule.fixedPaise ?? 0,
            [field]: value,
          },
    }));
  };

  const updateField = (key, value, scale) => {
    const parsed = Number(value);
    setSettings((current) => ({
      ...current,
      [key]: Number.isFinite(parsed) ? Math.round(parsed * scale) : value,
    }));
  };

  const updateCommissionRule = (ruleName, key, value) => {
    setSettings((current) => {
      const rule = { ...current[ruleName], [key]: value };
      if (ruleName === "foodOrderCommission") {
        rule.rateBps = key === "rateBps" ? value : rule.rateBps;
        return {
          ...current,
          foodOrderCommission: rule,
          vendorCommissionBps:
            rule.type === "percentage" ? rule.rateBps : current.vendorCommissionBps,
        };
      }
      return { ...current, [ruleName]: rule };
    });
  };

  const commissionRules = [
    { key: "foodOrderCommission", title: "Food orders" },
    { key: "tableReservationCommission", title: "Table reservations" },
    { key: "eventBookingCommission", title: "Event bookings" },
    { key: "roomReservationCommission", title: "Room reservations" },
  ];
  const overrideRuleOptions =
    selectedEntityType === "tiffinHouse"
      ? [["foodOrders", "Food orders"]]
      : [
          ["foodOrders", "Food orders"],
          ["tableReservations", "Table reservations"],
          ["eventBookings", "Event bookings"],
          ["roomReservations", "Room reservations"],
        ];
  const selectedEntities =
    selectedEntityType === "tiffinHouse" ? tiffinHouses : vendors;

  const save = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      const payload = {
        settings,
        reason: reason.trim(),
        expectedVersion: version,
        expectedRevision: revision,
      };
      if (effectiveAt) payload.effectiveAt = new Date(effectiveAt).toISOString();
      const response = await updateFinancialConfiguration(payload);
      const savedConfiguration = response?.data?.configuration;
      if (!savedConfiguration?._id || !savedConfiguration?.settings) {
        throw new Error(
          "The server did not confirm the persisted financial configuration.",
        );
      }
      const refreshed = await getFinancialConfiguration();
      const persistedConfiguration = [
        refreshed?.data?.active,
        refreshed?.data?.upcoming,
        ...(refreshed?.data?.history || []),
      ].find(
        (configuration) =>
          String(configuration?._id || configuration?.version) ===
          String(savedConfiguration._id),
      );
      if (!persistedConfiguration?.settings) {
        throw new Error(
          "The configuration was saved, but could not be confirmed by a fresh read. Reload before making another change.",
        );
      }
      setSettings(persistedConfiguration.settings);
      setVersion(refreshed?.data?.active?.version || "");
      setRevision(refreshed?.data?.active?.revision || 0);
      setReason("");
      setEffectiveAt("");
      setSuccess("Financial configuration saved and confirmed from the server.");
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          "Could not save financial configuration.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <AdminLoadingState label="Loading financial settings..." />;
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-5">
      <AdminPageHeader
        badge="Finance"
        icon={Settings}
        title="Financial Configuration"
        subtitle="Versioned fees and commissions. Historical order snapshots remain unchanged."
        actions={
          version ? (
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">
              Version {String(version).slice(-8)}
            </span>
          ) : null
        }
      />

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="h-5 w-5 shrink-0" /> {error}
        </div>
      )}
      {success && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          <CheckCircle className="h-5 w-5 shrink-0" /> {success}
        </div>
      )}

      {settings && (
        <form onSubmit={save} className="space-y-6">
          <section className="grid gap-4 lg:grid-cols-3">
            {commissionRules.map(({ key, title }) => {
              const rule = settings[key] || {
                enabled: false,
                type: "percentage",
                rateBps: 0,
                fixedPaise: 0,
              };
              return (
                <article key={key} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-bold text-slate-800">{title}</h2>
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      <input
                        type="checkbox"
                        checked={Boolean(rule.enabled)}
                        onChange={(event) => updateCommissionRule(key, "enabled", event.target.checked)}
                        className="h-4 w-4 accent-orange-600"
                      />
                      Enabled
                    </label>
                  </div>
                  <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                    <span>Commission type</span>
                    <select
                      value={rule.type}
                      onChange={(event) => updateCommissionRule(key, "type", event.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"
                    >
                      <option value="percentage">Percentage</option>
                      <option value="fixed">Fixed amount</option>
                    </select>
                  </label>
                  {rule.type === "percentage" ? (
                    <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                      <span>Rate (%)</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        required
                        value={numberFromStored(rule.rateBps, 100)}
                        onChange={(event) =>
                          updateCommissionRule(
                            key,
                            "rateBps",
                            Math.round(Number(event.target.value) * 100),
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
                      />
                    </label>
                  ) : (
                    <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                      <span>Fixed amount (₹)</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={numberFromStored(rule.fixedPaise, 100)}
                        onChange={(event) =>
                          updateCommissionRule(
                            key,
                            "fixedPaise",
                            Math.round(Number(event.target.value) * 100),
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
                      />
                    </label>
                  )}
                </article>
              );
            })}
          </section>

          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-bold text-slate-900">Vendor-specific overrides</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Inherited rules continue to follow the versioned global configuration.
                </p>
              </div>
              <label className="w-full text-xs font-semibold text-slate-600 sm:max-w-xs">
                Account type
                <select
                  value={selectedEntityType}
                  onChange={(event) => selectEntityType(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="vendor">Restaurant vendor</option>
                  <option value="tiffinHouse">Tiffin House</option>
                </select>
              </label>
              <label className="w-full text-xs font-semibold text-slate-600 sm:max-w-sm">
                {selectedEntityType === "tiffinHouse" ? "Tiffin House" : "Restaurant vendor"}
                <select
                  value={selectedVendorId}
                  onChange={(event) => selectVendor(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">Select an account</option>
                  {selectedEntities.map((entity) => (
                    <option key={entity._id} value={entity._id}>
                      {entity.businessName}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className={`grid gap-4 ${selectedEntityType === "tiffinHouse" ? "lg:grid-cols-1" : "lg:grid-cols-3"}`}>
              {overrideRuleOptions.map(([key, title]) => {
                const rule = vendorRules?.[key] || null;
                return (
                  <article key={key} className="space-y-3 rounded-xl bg-slate-50 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-800">{title}</h3>
                      <select
                        value={rule ? "override" : "global"}
                        onChange={(event) =>
                          setVendorRules((current) => ({
                            ...current,
                            [key]:
                              event.target.value === "global"
                                ? null
                                : {
                                    enabled: true,
                                    type: "percentage",
                                    ...settings[overrideGlobalRuleKeys[key]],
                                  },
                          }))
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="global">Use global</option>
                        <option value="override">Override</option>
                      </select>
                    </div>
                    {rule ? (
                      <>
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                          <input
                            type="checkbox"
                            checked={Boolean(rule.enabled)}
                            onChange={(event) =>
                              updateVendorRule(key, "enabled", event.target.checked)
                            }
                            className="h-4 w-4 accent-orange-600"
                          />
                          Commission enabled
                        </label>
                        <select
                          value={rule.type}
                          onChange={(event) =>
                            updateVendorRule(key, "type", event.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="percentage">Percentage</option>
                          <option value="fixed">Fixed amount</option>
                        </select>
                        <label className="block text-xs font-semibold text-slate-600">
                          {rule.type === "percentage" ? "Rate (%)" : "Amount (₹)"}
                          <input
                            type="number"
                            min="0"
                            max={rule.type === "percentage" ? "100" : undefined}
                            step="0.01"
                            value={
                              rule.type === "percentage"
                                ? numberFromStored(rule.rateBps, 100)
                                : numberFromStored(rule.fixedPaise, 100)
                            }
                            onChange={(event) =>
                              updateVendorRule(
                                key,
                                rule.type === "percentage" ? "rateBps" : "fixedPaise",
                                Math.round(
                                  Number(event.target.value) *
                                    (rule.type === "percentage" ? 100 : 100),
                                ),
                              )
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </label>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Using the active global rule.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingVendorRules || !selectedVendorId}
                onClick={() => saveVendorRules()}
                className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-bold text-orange-700 disabled:opacity-50"
              >
                {savingVendorRules ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save vendor overrides
              </button>
            </div>
          </section>

          <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
            {fields.map(({ key, label, unit, scale, step }) => (
              <label key={key} className="space-y-1.5 text-sm font-medium text-slate-700">
                <span>{label}</span>
                <div className="flex overflow-hidden rounded-lg border border-slate-300 focus-within:border-orange-500">
                  <input
                    type="number"
                    min="0"
                    step={step}
                    required
                    value={numberFromStored(settings[key], scale)}
                    onChange={(event) => updateField(key, event.target.value, scale)}
                    className="min-w-0 flex-1 px-3 py-2.5 outline-none"
                  />
                  {unit && <span className="bg-slate-50 px-3 py-2.5 text-slate-500">{unit}</span>}
                </div>
              </label>
            ))}
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              <span>Settlement timezone (IANA)</span>
              <input
                type="text"
                required
                value={settings.settlementTimezone || "UTC"}
                onChange={(event) =>
                  setSettings({ ...settings, settlementTimezone: event.target.value })
                }
                placeholder="Asia/Kolkata"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </label>
            <label className="flex items-center gap-3 self-end rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(settings.cancellationRefundBeforeAcceptance)}
                onChange={(event) => setSettings({ ...settings, cancellationRefundBeforeAcceptance: event.target.checked })}
                className="h-4 w-4 accent-orange-600"
              />
              Refund on cancellation before vendor acceptance
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
              <input type="checkbox" checked={Boolean(settings.codEnabled)} onChange={(event) => setSettings({ ...settings, codEnabled: event.target.checked })} className="h-4 w-4 accent-orange-600" />
              Enable COD platform-wide
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
              <input type="checkbox" checked={Boolean(settings.codRequireServiceArea)} onChange={(event) => setSettings({ ...settings, codRequireServiceArea: event.target.checked })} className="h-4 w-4 accent-orange-600" />
              Require service-area eligibility for COD
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
              <input type="checkbox" checked={Boolean(settings.weeklySettlementEnabled)} onChange={(event) => setSettings({ ...settings, weeklySettlementEnabled: event.target.checked })} className="h-4 w-4 accent-orange-600" />
              Enable weekly settlement
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
              <input type="checkbox" checked={Boolean(settings.perOrderSettlementEnabled)} onChange={(event) => setSettings({ ...settings, perOrderSettlementEnabled: event.target.checked })} className="h-4 w-4 accent-orange-600" />
              Enable per-order settlement
            </label>
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              <span>Default settlement frequency</span>
              <select value={settings.defaultSettlementFrequency || "weekly"} onChange={(event) => setSettings({ ...settings, defaultSettlementFrequency: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
                <option value="weekly">Weekly</option>
                <option value="per_order">Per order</option>
              </select>
            </label>
          </section>

          <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              <span>Change reason (required)</span>
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                minLength={5}
                maxLength={500}
                required
                placeholder="Why is this financial policy changing?"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              <span>Effective date (optional)</span>
              <input
                type="datetime-local"
                value={effectiveAt}
                onChange={(event) => setEffectiveAt(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </label>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? "Saving…" : "Create configuration version"}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
