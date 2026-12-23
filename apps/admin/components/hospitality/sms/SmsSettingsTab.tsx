"use client";

import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import { describeNextService, formatUgx, SMS_SERVICE_DAY_LABELS } from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { Field } from "@/components/shadcn/field";
import { Input } from "@/components/shadcn/input";
import { Label } from "@/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/shadcn/select";
import { Switch } from "@/components/shadcn/switch";
import { Button } from "@/components/ui/Button";
import { TimePicker } from "@/components/ui/TimePicker";
import { hospitalityError } from "../hospitalityErrors";

type Settings = {
  thankYouOn: boolean;
  pricePerPartUgx?: number;
  lowCreditUgx: number;
  serviceDay: number;
  serviceTime?: string;
};

/** Whole shillings from a text box, or undefined when it is blank. */
function shillings(text: string): number | undefined {
  const cleaned = text.replace(/[,\s]/g, "");
  if (cleaned === "") return undefined;
  const value = Number(cleaned);
  return Number.isFinite(value) ? Math.round(value) : NaN;
}

/**
 * SMS settings (spec 0033, AC-18). Only a lead can change them; a roster
 * member sees the values with the boxes switched off. The server checks
 * every value again.
 */
export function SmsSettingsTab({ settings, isLead }: { settings: Settings; isLead: boolean }) {
  const save = useMutation(api.hospitalitySms.saveSettings);
  const [thankYouOn, setThankYouOn] = useState(settings.thankYouOn);
  const [price, setPrice] = useState(settings.pricePerPartUgx?.toString() ?? "");
  const [low, setLow] = useState(settings.lowCreditUgx.toString());
  const [serviceDay, setServiceDay] = useState(settings.serviceDay);
  const [serviceTime, setServiceTime] = useState(settings.serviceTime ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  // A save elsewhere (another lead) moves the values under us.
  useEffect(() => {
    setThankYouOn(settings.thankYouOn);
    setPrice(settings.pricePerPartUgx?.toString() ?? "");
    setLow(settings.lowCreditUgx.toString());
    setServiceDay(settings.serviceDay);
    setServiceTime(settings.serviceTime ?? "");
  }, [settings]);

  async function submit() {
    const pricePerPartUgx = shillings(price);
    const lowCreditUgx = shillings(low);
    if (Number.isNaN(pricePerPartUgx) || lowCreditUgx === undefined || Number.isNaN(lowCreditUgx)) {
      setMessage({ tone: "error", text: "Write the amounts as whole shillings, like 35 or 20000." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await save({
        thankYouOn,
        pricePerPartUgx,
        lowCreditUgx,
        serviceDay,
        serviceTime: serviceTime || undefined,
      });
      setMessage({ tone: "ok", text: "Settings saved." });
    } catch (caught) {
      setMessage({ tone: "error", text: hospitalityError(caught) });
    } finally {
      setBusy(false);
    }
  }

  const disabled = !isLead || busy;

  return (
    <section className="max-w-xl space-y-6 rounded-md border border-border bg-surface-lowest p-5 shadow-e1">
      {!isLead && (
        <p className="font-body text-sm text-on-surface-variant">
          Only the HOD or a delegate can change these settings.
        </p>
      )}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor="sms-thank-you">Automatic thank you</Label>
          <p className="font-body text-xs text-on-surface-variant">
            At 6:30 PM, each new walk in who agreed to contact gets the Thank you for visiting wording.
          </p>
        </div>
        <Switch
          id="sms-thank-you"
          checked={thankYouOn}
          disabled={disabled}
          onCheckedChange={setThankYouOn}
        />
      </div>
      <Field
        label="Price per SMS part (UGX)"
        htmlFor="sms-price"
        hint="From the church's Africa's Talking plan. Leave it empty to hide the cost estimate."
      >
        <Input
          id="sms-price"
          inputMode="numeric"
          value={price}
          disabled={disabled}
          onChange={(event) => setPrice(event.target.value)}
        />
      </Field>
      <Field
        label="Low credit level (UGX)"
        htmlFor="sms-low"
        hint={`The HOD and delegates are told when the credit falls below this. Now ${formatUgx(settings.lowCreditUgx)}.`}
      >
        <Input
          id="sms-low"
          inputMode="numeric"
          value={low}
          disabled={disabled}
          onChange={(event) => setLow(event.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="sms-service-day">Service day</Label>
          <Select
            value={String(serviceDay)}
            disabled={disabled}
            onValueChange={(value) => setServiceDay(Number(value))}
          >
            <SelectTrigger id="sms-service-day" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SMS_SERVICE_DAY_LABELS.map((label, index) => (
                <SelectItem key={label} value={String(index)}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="sms-service-time">Service time (optional)</Label>
          <div className="flex gap-2">
            <TimePicker
              id="sms-service-time"
              value={serviceTime}
              onChange={setServiceTime}
              disabled={disabled}
              minuteStep={15}
            />
            {serviceTime && isLead && (
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setServiceTime("")}>
                Clear
              </Button>
            )}
          </div>
        </div>
      </div>
      <p className="font-body text-xs text-on-surface-variant">
        Next service in messages: {describeNextService(Date.now(), serviceDay, serviceTime || undefined)}
      </p>
      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`rounded-lg px-3 py-2 font-body text-sm ${
            message.tone === "error" ? "bg-error-light text-error" : "bg-success-light text-success"
          }`}
        >
          {message.text}
        </p>
      )}
      {isLead && (
        <Button variant="primary" size="sm" loading={busy} disabled={busy} onClick={submit}>
          Save settings
        </Button>
      )}
    </section>
  );
}
