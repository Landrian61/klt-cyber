"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import {
  formatUgx,
  SMS_MAX_PARTS,
  SMS_PLACEHOLDER_LABELS,
  SMS_PLACEHOLDERS,
  SMS_TEMPLATE_BODY_MAX,
} from "@klt-cyber/shared";

import { api, type Id } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/shadcn/dialog";
import { Field } from "@/components/shadcn/field";
import { Label } from "@/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/shadcn/select";
import { Textarea } from "@/components/shadcn/textarea";
import { Button } from "@/components/ui/Button";
import { hospitalityError } from "../hospitalityErrors";

const OWN = "own";

/**
 * A church SMS to the chosen visitors (spec 0033, AC-5 to AC-8).
 *
 * Two steps: write the message (from a stored wording or from scratch), then
 * confirm the count, parts and estimated cost. The server fills each
 * visitor's placeholders and checks everything again; the send is all or
 * nothing, so a refusal leaves nothing half sent.
 */
export function SendSmsDialog({
  open,
  onOpenChange,
  visitorIds,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visitorIds: Id<"visitors">[];
  onSent?: () => void;
}) {
  const templates = useAuthQuery(api.hospitalitySms.listTemplates, open ? {} : "skip");
  const send = useMutation(api.hospitalitySms.send);
  const [template, setTemplate] = useState(OWN);
  const [body, setBody] = useState("");
  const [step, setStep] = useState<"write" | "confirm">("write");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const deferredBody = useDeferredValue(body.trim());
  const preview = useAuthQuery(
    api.hospitalitySms.previewSend,
    open && deferredBody ? { visitorIds, body: deferredBody } : "skip",
  );

  useEffect(() => {
    if (open) {
      setTemplate(OWN);
      setBody("");
      setStep("write");
      setError(null);
    }
  }, [open]);

  function pick(id: string) {
    setTemplate(id);
    const chosen = templates?.find((row) => row.id === id);
    if (chosen) setBody(chosen.body);
  }

  function insert(placeholder: string) {
    const token = `{${placeholder}}`;
    const area = bodyRef.current;
    const start = area?.selectionStart ?? body.length;
    const end = area?.selectionEnd ?? body.length;
    setBody((body.slice(0, start) + token + body.slice(end)).slice(0, SMS_TEMPLATE_BODY_MAX));
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  const ready = preview !== undefined && preview !== null && deferredBody === body.trim();
  const problem = !body.trim()
    ? "Write the message first."
    : !ready
      ? null
      : preview.appLinkMissing
        ? "The app link is not set up yet, so {appLink} cannot be used."
        : preview.cannotReceive > 0
          ? `${preview.cannotReceive} of the chosen visitors can no longer get an SMS. Close this and choose again.`
          : preview.tooLong > 0
            ? `The message is longer than ${SMS_MAX_PARTS} SMS parts for some visitors. Make it shorter.`
            : null;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await send({ visitorIds, body: body.trim() });
      onSent?.();
      onOpenChange(false);
    } catch (caught) {
      setError(hospitalityError(caught));
      setStep("write");
    } finally {
      setBusy(false);
    }
  }

  const count = visitorIds.length;
  const overCredit =
    ready &&
    preview.estimateUgx !== null &&
    preview.balanceUgx !== undefined &&
    preview.estimateUgx > preview.balanceUgx;

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            SMS to <span className="font-mono">{count}</span> {count === 1 ? "visitor" : "visitors"}
          </DialogTitle>
          <DialogDescription>
            Sent from the church through Africa&apos;s Talking, and logged on each visitor&apos;s record.
          </DialogDescription>
        </DialogHeader>

        {step === "write" ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="sms-send-template">Start from</Label>
              <Select value={template} onValueChange={pick}>
                <SelectTrigger id="sms-send-template" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={OWN}>My own message</SelectItem>
                  {(templates ?? []).map((row) => (
                    <SelectItem key={row.id} value={row.id}>
                      {row.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Field label="Message" htmlFor="sms-send-body">
              <Textarea
                id="sms-send-body"
                ref={bodyRef}
                rows={6}
                maxLength={SMS_TEMPLATE_BODY_MAX}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                aria-describedby="sms-send-count"
              />
            </Field>
            <div className="flex flex-wrap gap-2" aria-label="Insert a placeholder">
              {SMS_PLACEHOLDERS.map((key) => (
                <Button key={key} type="button" variant="ghost" size="sm" onClick={() => insert(key)}>
                  {SMS_PLACEHOLDER_LABELS[key]}
                </Button>
              ))}
            </div>
            <p id="sms-send-count" className="font-body text-xs text-on-surface-variant" aria-live="polite">
              {ready && preview.sample !== null ? (
                <>
                  The longest message is <span className="font-mono">{preview.maxParts}</span> SMS{" "}
                  {preview.maxParts === 1 ? "part" : "parts"}
                  {preview.unicode && ", using characters outside the plain SMS set"}. For the first
                  visitor it reads: &ldquo;{preview.sample}&rdquo;
                </>
              ) : (
                "Placeholders are filled in for each visitor."
              )}
            </p>
          </div>
        ) : (
          ready && (
            <dl className="grid grid-cols-2 gap-3 rounded-md bg-surface-low p-4 font-body text-sm">
              <dt className="text-on-surface-variant">Messages</dt>
              <dd className="font-mono text-on-surface">{preview.messages}</dd>
              <dt className="text-on-surface-variant">SMS parts in all</dt>
              <dd className="font-mono text-on-surface">{preview.totalParts}</dd>
              <dt className="text-on-surface-variant">Estimated cost</dt>
              <dd className="text-on-surface">
                {preview.estimateUgx !== null
                  ? formatUgx(preview.estimateUgx)
                  : "Set a price per part in Settings to see the cost"}
              </dd>
              <dt className="text-on-surface-variant">Credit left</dt>
              <dd className="text-on-surface">
                {preview.balanceUgx !== undefined
                  ? formatUgx(preview.balanceUgx)
                  : preview.balanceText ?? "Not known yet"}
              </dd>
              {overCredit && (
                <dd className="col-span-2 text-warning">
                  The estimate is more than the credit last read, so some messages may not go.
                </dd>
              )}
            </dl>
          )
        )}

        {(error || (step === "write" && problem && body.trim())) && (
          <p role="alert" className="rounded-lg bg-error-light px-3 py-2 font-body text-sm text-error">
            {error ?? problem}
          </p>
        )}

        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
          {step === "write" ? (
            <>
              <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!ready || problem !== null}
                onClick={() => {
                  setError(null);
                  setStep("confirm");
                }}
              >
                Review and send
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setStep("write")}>
                Back
              </Button>
              <Button type="button" variant="primary" size="sm" loading={busy} disabled={busy} onClick={submit}>
                Send {preview?.messages ?? count} SMS
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
