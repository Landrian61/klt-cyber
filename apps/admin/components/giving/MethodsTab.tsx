"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { ArrowDown, ArrowUp, Landmark, Pencil, Plus, Smartphone } from "lucide-react";
import {
  GIVING_SAMPLE_AMOUNT_DEFAULT,
  MOBILE_MONEY_LABELS,
  bankDetailsSchema,
  buildDialCode,
  dialPatternProblem,
  diffGivingMethodDetails,
  formatGivingAmount,
  givingMethodLabel,
  givingMethodNumber,
  givingNumberChanged,
  isValidGivingAmount,
  mobileMoneyDetailsSchema,
  normaliseDigits,
  type GivingFieldChange,
  type GivingMethodDetails,
  type MobileMoneyKind,
} from "@klt-cyber/shared";

import { api, type Id } from "@/lib/api";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/shadcn/alert-dialog";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/shadcn/dialog";
import { AnimatedDialogContent } from "@/components/motion/AnimatedDialogContent";
import { Badge } from "@/components/shadcn/badge";
import { Field } from "@/components/shadcn/field";
import { Input } from "@/components/shadcn/input";
import { Switch } from "@/components/shadcn/switch";
import { Textarea } from "@/components/shadcn/textarea";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedFilter } from "@/components/ui/FilterBar";
import {
  ChangeTable,
  LastChangedLine,
  givingError,
  isStaleError,
  type GivingMethodRow,
} from "./givingShared";

type Group = "bank" | "mobile";

/**
 * Bank accounts or Mobile money (spec 0028, AC-14, AC-16 to AC-19, AC-21).
 *
 * Only the Finance HOD adds, edits, reorders and switches methods on. A System
 * Admin may switch a method OFF and nothing else (SRS 4.11.2). A Finance
 * delegate sees the tab read only. New methods start switched off.
 */
export function MethodsTab({
  group,
  methods,
  allMethods,
  callerRoles,
}: {
  group: Group;
  methods: GivingMethodRow[];
  /** Every method, so switching off the last active one can warn (AC-21). */
  allMethods: GivingMethodRow[];
  /** Every giving role the caller holds (a System Admin may also be a delegate). */
  callerRoles: ReadonlyArray<"hod" | "delegate" | "system_admin">;
}) {
  const isHod = callerRoles.includes("hod");
  const canSwitchOff = isHod || callerRoles.includes("system_admin");
  const [show, setShow] = useState<"on" | "off">("on");
  const [editing, setEditing] = useState<GivingMethodRow | MobileMoneyKind | "bank" | null>(null);
  const [confirmOff, setConfirmOff] = useState<GivingMethodRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const setActive = useMutation(api.giving.setMethodActive);
  const reorder = useMutation(api.giving.reorderMethods);

  const visible = methods.filter((m) => m.active === (show === "on"));
  const offCount = methods.filter((m) => !m.active).length;
  const activeCount = allMethods.filter((m) => m.active).length;

  async function switchTo(method: GivingMethodRow, active: boolean) {
    setBusyId(method.id);
    setError(null);
    try {
      await setActive({ methodId: method.id, expectedVersion: method.version, active });
    } catch (caught) {
      setError(givingError(caught));
    } finally {
      setBusyId(null);
    }
  }

  function requestSwitch(method: GivingMethodRow) {
    if (method.active && activeCount === 1) {
      setConfirmOff(method);
      return;
    }
    void switchTo(method, !method.active);
  }

  async function move(method: GivingMethodRow, delta: -1 | 1) {
    const index = visible.findIndex((m) => m.id === method.id);
    const swapWith = visible[index + delta];
    if (!swapWith) return;
    const order = methods.map((m) => m.id);
    const a = order.indexOf(method.id);
    const b = order.indexOf(swapWith.id);
    [order[a], order[b]] = [order[b], order[a]];
    setBusyId(method.id);
    setError(null);
    try {
      await reorder({ kind: "bank", orderedIds: order });
    } catch (caught) {
      setError(givingError(caught));
    } finally {
      setBusyId(null);
    }
  }

  const title = group === "bank" ? "Bank accounts" : "Mobile money";
  const Icon = group === "bank" ? Landmark : Smartphone;

  return (
    <section className="space-y-4" aria-labelledby={`giving-${group}-heading`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={`giving-${group}-heading`} className="font-display text-xl font-bold text-on-surface">
            {title}
          </h2>
          <p className="font-body text-sm text-on-surface-variant">
            {group === "bank"
              ? "Accounts members pay into, in the order they see them."
              : "One active MTN and one active Airtel merchant code at a time."}{" "}
            {!isHod &&
              (canSwitchOff
                ? "As System Admin you can switch a method off in an emergency, but not edit it."
                : "Only the Finance HOD can change payment details.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedFilter
            ariaLabel={`Show ${title.toLowerCase()}`}
            value={show}
            onChange={(value) => setShow(value as "on" | "off")}
            options={[
              { value: "on", label: "On" },
              { value: "off", label: offCount ? `Off (${offCount})` : "Off" },
            ]}
          />
          {isHod &&
            (group === "bank" ? (
              <Button size="sm" onClick={() => setEditing("bank")}>
                <Plus className="size-4" aria-hidden /> Add bank account
              </Button>
            ) : (
              <>
                <Button size="sm" onClick={() => setEditing("mtn")}>
                  <Plus className="size-4" aria-hidden /> Add MTN
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditing("airtel")}>
                  <Plus className="size-4" aria-hidden /> Add Airtel
                </Button>
              </>
            ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-error-light px-3 py-2 font-body text-sm text-error">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon={<Icon className="size-10" aria-hidden />}
          title={show === "on" ? `No ${title.toLowerCase()} are on` : "Nothing is switched off"}
          message={
            show === "on"
              ? "A new method starts switched off. Switch it on once you have checked it."
              : "Methods you switch off wait here. They are never deleted."
          }
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((method, index) => (
            <li
              key={method.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-xl bg-surface-lowest p-4 shadow-e1"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-body text-md font-semibold text-on-surface">
                    {givingMethodLabel(method.details)}
                  </p>
                  <Badge variant={method.active ? "verified" : "neutral"}>
                    {method.active ? "On" : "Off"}
                  </Badge>
                </div>
                <MethodSummary details={method.details} />
                <LastChangedLine change={method.lastChange} />
              </div>
              <div className="flex items-center gap-2">
                {isHod && group === "bank" && show === "on" && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Move ${givingMethodLabel(method.details)} up`}
                      disabled={index === 0 || busyId !== null}
                      onClick={() => void move(method, -1)}
                    >
                      <ArrowUp className="size-4" aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Move ${givingMethodLabel(method.details)} down`}
                      disabled={index === visible.length - 1 || busyId !== null}
                      onClick={() => void move(method, 1)}
                    >
                      <ArrowDown className="size-4" aria-hidden />
                    </Button>
                  </>
                )}
                {isHod && (
                  <Button variant="secondary" size="sm" onClick={() => setEditing(method)}>
                    <Pencil className="size-4" aria-hidden /> Edit
                  </Button>
                )}
                {(isHod || (canSwitchOff && method.active)) && (
                  <label className="flex items-center gap-2 font-body text-sm text-on-surface-variant">
                    <Switch
                      checked={method.active}
                      disabled={busyId !== null}
                      onCheckedChange={() => requestSwitch(method)}
                      aria-label={`${givingMethodLabel(method.details)} is ${method.active ? "on" : "off"}`}
                    />
                    {method.active ? "On" : "Off"}
                  </label>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <MethodDialog
        // The live row, not the one clicked: a stale save must reload the latest (AC-23).
        target={
          editing !== null && typeof editing === "object"
            ? (allMethods.find((m) => m.id === editing.id) ?? editing)
            : editing
        }
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      />

      <AlertDialog open={confirmOff !== null} onOpenChange={(open) => !open && setConfirmOff(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Switch off the last payment method?</AlertDialogTitle>
            <AlertDialogDescription>
              Members will see “Giving details are being updated” until a method is switched back on.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it on</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmOff) void switchTo(confirmOff, false);
                setConfirmOff(null);
              }}
            >
              Switch it off
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function MethodSummary({ details }: { details: GivingMethodDetails }) {
  const rows: [string, string, boolean][] =
    details.kind === "bank"
      ? [
          ["Account name", details.accountName, false],
          ["Account number", details.accountNumber, true],
          ["Branch", details.branch, false],
          ...(details.note ? ([["Note", details.note, false]] as [string, string, boolean][]) : []),
        ]
      : [
          ["Recipient name", details.recipientName, false],
          ["Pay number", details.payNumber, true],
          ["Dial pattern", details.dialPattern, true],
        ];
  return (
    <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
      {rows.map(([label, value, mono]) => (
        <div key={label} className="contents">
          <dt className="font-body text-xs text-on-surface-variant">{label}</dt>
          <dd className={mono ? "break-all font-mono text-sm text-on-surface" : "font-body text-sm text-on-surface"}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type Form = Record<string, string>;

function emptyForm(kind: GivingMethodDetails["kind"]): Form {
  return kind === "bank"
    ? { bankName: "", accountName: "", accountNumber: "", branch: "", note: "" }
    : { dialPattern: "", payNumber: "", recipientName: "" };
}

function formFrom(details: GivingMethodDetails): Form {
  if (details.kind === "bank") {
    return {
      bankName: details.bankName,
      accountName: details.accountName,
      accountNumber: details.accountNumber,
      branch: details.branch,
      note: details.note ?? "",
    };
  }
  return { dialPattern: details.dialPattern, payNumber: details.payNumber, recipientName: details.recipientName };
}

/**
 * Add or edit one method in two steps (AC-18, AC-19): fill in the details with
 * a live sample code for mobile money, then review old against new and, on
 * create or a number change, type the number again. The server enforces the
 * same retype and "nothing changed" rules.
 */
function MethodDialog({
  target,
  open,
  onOpenChange,
}: {
  target: GivingMethodRow | MobileMoneyKind | "bank" | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const existing = target !== null && typeof target === "object" ? target : null;
  const kind: GivingMethodDetails["kind"] = existing ? existing.details.kind : ((target as GivingMethodDetails["kind"] | null) ?? "bank");
  const create = useMutation(api.giving.createMethod);
  const update = useMutation(api.giving.updateMethod);

  const [form, setForm] = useState<Form>(emptyForm(kind));
  const [baseVersion, setBaseVersion] = useState(0);
  const [baseDetails, setBaseDetails] = useState<GivingMethodDetails | null>(null);
  const [sample, setSample] = useState(GIVING_SAMPLE_AMOUNT_DEFAULT);
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [parsed, setParsed] = useState<GivingMethodDetails | null>(null);
  const [retype, setRetype] = useState("");
  const [errors, setErrors] = useState<Form>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [staleReload, setStaleReload] = useState(false);

  function load(from: GivingMethodRow | null) {
    setForm(from ? formFrom(from.details) : emptyForm(kind));
    setBaseVersion(from?.version ?? 0);
    setBaseDetails(from?.details ?? null);
  }

  useEffect(() => {
    if (!open) return;
    load(existing);
    setSample(GIVING_SAMPLE_AMOUNT_DEFAULT);
    setStep("edit");
    setParsed(null);
    setRetype("");
    setErrors({});
    setSaveError(null);
    setStaleReload(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // AC-23: after a stale refusal, load the newer version as soon as it arrives.
  useEffect(() => {
    if (!staleReload || !existing || existing.version === baseVersion) return;
    load(existing);
    setStaleReload(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staleReload, existing?.version, baseVersion]);

  const set = (key: string) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  // AC-18: the exact code a member would get, built by the phone's function.
  const sampleCode = useMemo(() => {
    if (kind === "bank") return null;
    const pattern = (form.dialPattern ?? "").trim();
    const pay = normaliseDigits(form.payNumber ?? "");
    if (dialPatternProblem(pattern) || !isValidGivingAmount(sample) || !/^\d{4,15}$/.test(pay)) return null;
    return buildDialCode(pattern, pay, sample);
  }, [kind, form.dialPattern, form.payNumber, sample]);

  function next() {
    const result =
      kind === "bank"
        ? bankDetailsSchema.safeParse({ kind, ...form })
        : mobileMoneyDetailsSchema.safeParse({ kind, ...form });
    if (!result.success) {
      const next: Form = {};
      for (const issue of result.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    const details = result.data as GivingMethodDetails;
    if (baseDetails && diffGivingMethodDetails(baseDetails, details).length === 0) {
      setErrors({ form: "Nothing changed." });
      return;
    }
    setErrors({});
    setParsed(details);
    setRetype("");
    setSaveError(null);
    setStep("review");
  }

  const changes: GivingFieldChange[] = parsed ? diffGivingMethodDetails(baseDetails, parsed) : [];
  const needsRetype = parsed !== null && (baseDetails === null || givingNumberChanged(baseDetails, parsed));
  const retypeMatches = parsed !== null && normaliseDigits(retype) === givingMethodNumber(parsed);
  const numberLabel = kind === "bank" ? "account number" : "pay number";

  async function save() {
    if (!parsed) return;
    setSaving(true);
    setSaveError(null);
    try {
      if (existing) {
        await update({
          methodId: existing.id as Id<"givingMethods">,
          expectedVersion: baseVersion,
          details: parsed,
          ...(needsRetype ? { confirmNumber: retype } : {}),
        });
      } else {
        await create({ details: parsed, confirmNumber: retype });
      }
      onOpenChange(false);
    } catch (caught) {
      setSaveError(givingError(caught));
      if (isStaleError(caught)) {
        // AC-23: reload the latest (the effect above) and send them back to review it.
        setStaleReload(true);
        setStep("edit");
      }
    } finally {
      setSaving(false);
    }
  }

  const name = kind === "bank" ? "bank account" : `${MOBILE_MONEY_LABELS[kind]} method`;

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <AnimatedDialogContent open={open} className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {step === "review" ? "Review before saving" : existing ? `Edit ${givingMethodLabel(existing.details)}` : `Add a ${name}`}
          </DialogTitle>
          <DialogDescription>
            {step === "review"
              ? "A wrong digit here sends someone's money to the wrong place. Check every value."
              : existing
                ? "Saving alerts the Pastoral HOD and the System Admins straight away."
                : "It starts switched off. Members see it once you switch it on."}
          </DialogDescription>
        </DialogHeader>

        {step === "edit" ? (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              next();
            }}
          >
            <div className="subtle-scrollbar max-h-[60vh] space-y-4 overflow-y-auto px-1 pb-1">
              {kind === "bank" ? (
                <>
                  <TextField id="bank-name" label="Bank name" value={form.bankName} onChange={set("bankName")} error={errors.bankName} autoFocus />
                  <TextField id="account-name" label="Account name" value={form.accountName} onChange={set("accountName")} error={errors.accountName} />
                  <TextField id="account-number" label="Account number" value={form.accountNumber} onChange={set("accountNumber")} error={errors.accountNumber} mono numeric hint="Digits only. Spaces are removed." />
                  <TextField id="branch" label="Branch" value={form.branch} onChange={set("branch")} error={errors.branch} />
                  <Field label="Note" htmlFor="note" error={errors.note} hint="Optional. Shown under the bank details.">
                    <Textarea id="note" value={form.note} maxLength={200} onChange={(e) => set("note")(e.target.value)} />
                  </Field>
                </>
              ) : (
                <>
                  <TextField
                    id="recipient-name"
                    label="Recipient name"
                    value={form.recipientName}
                    onChange={set("recipientName")}
                    error={errors.recipientName}
                    autoFocus
                    hint={`Exactly as ${MOBILE_MONEY_LABELS[kind]} shows it before the member pays.`}
                  />
                  <TextField id="pay-number" label="Pay number" value={form.payNumber} onChange={set("payNumber")} error={errors.payNumber} mono numeric hint="The merchant pay number. Digits only." />
                  <TextField
                    id="dial-pattern"
                    label="Dial pattern"
                    value={form.dialPattern}
                    onChange={set("dialPattern")}
                    error={errors.dialPattern}
                    mono
                    hint="Starts with *, ends with #, and uses {PAY_NUMBER} and {AMOUNT} once each. For example *165*3*{PAY_NUMBER}*{AMOUNT}#"
                  />
                  <div className="space-y-3 rounded-xl bg-surface-low p-4">
                    <Field label="Sample amount (UGX)" htmlFor="sample-amount" hint="Only for this preview. Never saved.">
                      <Input
                        id="sample-amount"
                        className="max-w-40 font-mono"
                        inputMode="numeric"
                        value={sample}
                        onChange={(e) => setSample(e.target.value.replace(/\D/g, ""))}
                      />
                    </Field>
                    <SampleCode code={sampleCode} amount={sample} />
                  </div>
                </>
              )}
            </div>
            {errors.form && (
              <p role="alert" className="font-body text-sm text-error">
                {errors.form}
              </p>
            )}
            {saveError && (
              <p role="alert" className="font-body text-sm text-error">
                {saveError}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Review
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (!needsRetype || retypeMatches) void save();
            }}
          >
            <div className="subtle-scrollbar max-h-[60vh] space-y-4 overflow-y-auto px-1 pb-1">
              <ChangeTable changes={changes} showOld={baseDetails !== null} />
              {parsed && parsed.kind !== "bank" && (
                <div className="rounded-xl bg-surface-low p-4">
                  <SampleCode code={buildDialCode(parsed.dialPattern, parsed.payNumber, isValidGivingAmount(sample) ? sample : GIVING_SAMPLE_AMOUNT_DEFAULT)} amount={isValidGivingAmount(sample) ? sample : GIVING_SAMPLE_AMOUNT_DEFAULT} />
                </div>
              )}
              {needsRetype && (
                <Field
                  label={`Type the ${numberLabel} again`}
                  htmlFor="retype-number"
                  hint={
                    retype === ""
                      ? "Type it, don't paste it. Save stays off until the two match."
                      : retypeMatches
                        ? "It matches."
                        : "It doesn't match yet."
                  }
                >
                  <Input
                    id="retype-number"
                    className="font-mono"
                    inputMode="numeric"
                    autoComplete="off"
                    autoFocus
                    value={retype}
                    onChange={(e) => setRetype(e.target.value)}
                    onPaste={(e) => e.preventDefault()}
                    aria-invalid={retype !== "" && !retypeMatches ? true : undefined}
                  />
                </Field>
              )}
            </div>
            {saveError && (
              <p role="alert" className="font-body text-sm text-error">
                {saveError}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" size="sm" onClick={() => setStep("edit")} disabled={saving}>
                Back
              </Button>
              <Button type="submit" size="sm" loading={saving} disabled={needsRetype && !retypeMatches}>
                {existing ? "Save changes" : "Add method"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </AnimatedDialogContent>
    </Dialog>
  );
}

function SampleCode({ code, amount }: { code: string | null; amount: string }) {
  return (
    <div aria-live="polite">
      <p className="font-body text-xs text-on-surface-variant">
        A member giving <span className="font-mono">UGX {isValidGivingAmount(amount) ? formatGivingAmount(amount) : "…"}</span> gets
      </p>
      {code ? (
        <p className="break-all font-mono text-lg font-semibold text-on-surface">{code}</p>
      ) : (
        <p className="font-body text-sm font-semibold text-warning">Pattern incomplete</p>
      )}
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  mono,
  numeric,
  autoFocus,
}: {
  id: string;
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  mono?: boolean;
  numeric?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint}>
      <Input
        id={id}
        autoFocus={autoFocus}
        autoComplete="off"
        className={mono ? "font-mono" : undefined}
        inputMode={numeric ? "numeric" : undefined}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
      />
    </Field>
  );
}
