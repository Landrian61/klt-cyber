"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import {
  SMS_MAX_CUSTOM_TEMPLATES,
  SMS_PLACEHOLDER_LABELS,
  SMS_PLACEHOLDERS,
  SMS_TEMPLATE_BODY_MAX,
  SMS_TEMPLATE_LABEL_MAX,
  type SmsTemplateView,
} from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { Badge } from "@/components/shadcn/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/shadcn/dialog";
import { Field } from "@/components/shadcn/field";
import { Input } from "@/components/shadcn/input";
import { Textarea } from "@/components/shadcn/textarea";
import { Button } from "@/components/ui/Button";
import { TableSkeleton } from "@/components/ui/Skeletons";
import { hospitalityError } from "../hospitalityErrors";
import { SmsCounter } from "./SmsCounter";

/**
 * The SMS wordings (spec 0033, AC-12, AC-13).
 *
 * The three built in wordings can be edited and restored but never deleted;
 * the HOD can add up to 20 of their own. A roster member sees them read only.
 * These are the same wordings the one tap WhatsApp and SMS buttons use.
 */
export function SmsTemplatesTab({ isLead }: { isLead: boolean }) {
  const templates = useAuthQuery(api.hospitalitySms.listTemplates, {});
  const restore = useMutation(api.hospitalitySms.restoreTemplate);
  const remove = useMutation(api.hospitalitySms.deleteTemplate);
  const [editing, setEditing] = useState<SmsTemplateView | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (templates === undefined) return <TableSkeleton />;
  if (templates === null) return null;

  const custom = templates.filter((row) => !row.systemKey).length;

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(hospitalityError(caught));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-body text-sm text-on-surface-variant">
          {isLead
            ? "Edit what the team sends. The one tap WhatsApp and SMS buttons use these wordings too."
            : "Only the HOD or a delegate can change these wordings."}
        </p>
        {isLead && (
          <Button
            variant="secondary"
            size="sm"
            disabled={custom >= SMS_MAX_CUSTOM_TEMPLATES}
            onClick={() => setEditing("new")}
          >
            Add a wording
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-error-light px-3 py-2 font-body text-sm text-error">
          {error}
        </p>
      )}
      <ul className="space-y-3">
        {templates.map((row) => (
          <li key={row.id} className="rounded-md border border-border bg-surface-lowest p-4 shadow-e1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-body text-sm font-semibold text-on-surface">{row.label}</p>
              {row.systemKey && <Badge>Built in</Badge>}
              {row.edited && <Badge variant="pending">Edited</Badge>}
            </div>
            <p className="mt-2 whitespace-pre-wrap font-body text-sm text-on-surface">{row.body}</p>
            {isLead && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" onClick={() => setEditing(row)}>
                  Edit
                </Button>
                {row.systemKey && row.edited && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => run(() => restore({ key: row.systemKey! }))}
                  >
                    Restore the original
                  </Button>
                )}
                {!row.systemKey && (
                  <Button variant="ghost" size="sm" onClick={() => run(() => remove({ id: row.id }))}>
                    Delete
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <TemplateEditor editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function TemplateEditor({
  editing,
  onClose,
}: {
  editing: SmsTemplateView | "new" | null;
  onClose: () => void;
}) {
  const save = useMutation(api.hospitalitySms.saveTemplate);
  const add = useMutation(api.hospitalitySms.addTemplate);
  const [label, setLabel] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const open = editing !== null;

  useEffect(() => {
    if (editing === null) return;
    setLabel(editing === "new" ? "" : editing.label);
    setBody(editing === "new" ? "" : editing.body);
    setError(null);
  }, [editing]);

  function insert(placeholder: string) {
    const token = `{${placeholder}}`;
    const area = bodyRef.current;
    const start = area?.selectionStart ?? body.length;
    const end = area?.selectionEnd ?? body.length;
    const next = (body.slice(0, start) + token + body.slice(end)).slice(0, SMS_TEMPLATE_BODY_MAX);
    setBody(next);
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function submit() {
    if (editing === null) return;
    setBusy(true);
    setError(null);
    try {
      if (editing === "new") await add({ label, body });
      else await save({ id: editing.id, label, body });
      onClose();
    } catch (caught) {
      setError(hospitalityError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing === "new" ? "Add a wording" : "Edit wording"}</DialogTitle>
          <DialogDescription>
            Placeholders are filled in for each visitor when the message is sent.
          </DialogDescription>
        </DialogHeader>
        <Field label="Name" htmlFor="sms-template-label" hint={`Up to ${SMS_TEMPLATE_LABEL_MAX} characters.`}>
          <Input
            id="sms-template-label"
            value={label}
            maxLength={SMS_TEMPLATE_LABEL_MAX}
            onChange={(event) => setLabel(event.target.value)}
          />
        </Field>
        <div className="space-y-2">
          <Field label="Message" htmlFor="sms-template-body">
            <Textarea
              id="sms-template-body"
              ref={bodyRef}
              rows={6}
              maxLength={SMS_TEMPLATE_BODY_MAX}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              aria-describedby="sms-template-count"
            />
          </Field>
          <div className="flex flex-wrap gap-2" aria-label="Insert a placeholder">
            {SMS_PLACEHOLDERS.map((key) => (
              <Button key={key} type="button" variant="ghost" size="sm" onClick={() => insert(key)}>
                {SMS_PLACEHOLDER_LABELS[key]}
              </Button>
            ))}
          </div>
          <SmsCounter id="sms-template-count" body={body} />
        </div>
        {error && (
          <p role="alert" className="rounded-lg bg-error-light px-3 py-2 font-body text-sm text-error">
            {error}
          </p>
        )}
        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="primary" size="sm" loading={busy} disabled={busy} onClick={submit}>
            Save wording
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
