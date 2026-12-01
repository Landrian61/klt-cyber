"use client";

import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import {
  REFERENCE_FORMAT_MAX,
  buildBankReference,
  referenceFormatProblem,
} from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { Field } from "@/components/shadcn/field";
import { Input } from "@/components/shadcn/input";
import { Button } from "@/components/ui/Button";
import { LastChangedLine, givingError, isStaleError, type GivingSettings } from "./givingShared";

/**
 * Reference format (spec 0028, AC-20): how the bank reference members copy is
 * built. Only the Finance HOD sets it; everyone else sees it with its preview.
 * Saving alerts the Pastoral HOD and the System Admins (AC-26).
 */
export function ReferenceFormatTab({ settings }: { settings: GivingSettings }) {
  const canEdit = settings.callerRole === "hod";
  const save = useMutation(api.giving.setReferenceFormat);
  const [format, setFormat] = useState(settings.referenceFormat);
  const [baseVersion, setBaseVersion] = useState(settings.referenceVersion);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<null | { notified: boolean }>(null);
  const [touched, setTouched] = useState(false);

  // A save elsewhere moves the stored format on. Follow it while the field is
  // untouched; once typed in, keep what was typed and let the stale check
  // (AC-23) say so on save.
  useEffect(() => {
    if (!touched) {
      setFormat(settings.referenceFormat);
      setBaseVersion(settings.referenceVersion);
    }
  }, [touched, settings.referenceFormat, settings.referenceVersion]);

  const sampleCode = settings.categories.find((c) => c.active)?.referenceCode ?? "TITHE";
  const problem = referenceFormatProblem(format.trim());
  const preview = problem ? null : buildBankReference(format.trim(), sampleCode, "OKELLO");

  async function submit() {
    if (problem) return;
    setSaving(true);
    setError(null);
    setSaved(null);
    try {
      const result = await save({ expectedVersion: baseVersion, referenceFormat: format.trim() });
      setSaved({ notified: result.notified });
      setTouched(false);
    } catch (caught) {
      setError(givingError(caught));
      if (isStaleError(caught)) setTouched(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="giving-reference-heading">
      <div>
        <h2 id="giving-reference-heading" className="font-display text-xl font-bold text-on-surface">
          Reference format
        </h2>
        <p className="font-body text-sm text-on-surface-variant">
          Members copy this as the reference on a bank transfer, so Finance can tell what each gift is for.
          {!canEdit && " Only the Finance HOD can change it."}
        </p>
      </div>

      <div className="max-w-2xl space-y-4 rounded-xl bg-surface-lowest p-6 shadow-e1">
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field
            label="Format"
            htmlFor="reference-format"
            error={format.trim() && problem ? problem : undefined}
            hint="Use {CATEGORY} once and {SURNAME} at most once. Otherwise only capital letters, digits, -, / and spaces."
          >
            <Input
              id="reference-format"
              className="font-mono"
              value={format}
              maxLength={REFERENCE_FORMAT_MAX}
              readOnly={!canEdit}
              onChange={(e) => {
                setFormat(e.target.value.toUpperCase());
                setTouched(true);
                setSaved(null);
              }}
            />
          </Field>

          <div className="rounded-lg bg-surface-low p-4" aria-live="polite">
            <p className="font-body text-xs text-on-surface-variant">
              For <span className="font-mono">{sampleCode}</span> and the surname Okello, members copy
            </p>
            {preview ? (
              <p className="break-all font-mono text-lg font-semibold text-on-surface">{preview}</p>
            ) : (
              <p className="font-body text-sm font-semibold text-warning">Format incomplete</p>
            )}
          </div>

          {error && (
            <p role="alert" className="font-body text-sm text-error">
              {error}
            </p>
          )}
          {saved && !error && (
            <p role="status" className="font-body text-sm text-success">
              {saved.notified
                ? "Saved. The Pastoral HOD and the System Admins have been alerted."
                : "Saved."}
            </p>
          )}

          {canEdit && (
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                loading={saving}
                disabled={problem !== null || format.trim() === settings.referenceFormat}
              >
                Save format
              </Button>
            </div>
          )}
        </form>
        <LastChangedLine change={settings.referenceLastChange} />
      </div>
    </section>
  );
}
