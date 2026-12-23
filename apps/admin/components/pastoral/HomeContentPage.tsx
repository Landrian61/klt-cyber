"use client";

import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  HOME_CORE_VALUES_MAX,
  HOME_CORE_VALUE_LINE_MAX,
  HOME_CORE_VALUE_TITLE_MAX,
  HOME_TEAM_LEADER_NAME_MAX,
  HOME_VISION_MAX,
  HOME_WELCOME_MESSAGE_MAX,
  homeContentSchema,
} from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { errorMessage } from "@/lib/content-helpers";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { Button } from "@/components/shadcn/button";
import { Input } from "@/components/shadcn/input";
import { Textarea } from "@/components/shadcn/textarea";
import { ErrorState } from "@/components/ui/ErrorState";
import { Heading } from "@/components/ui/Heading";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { Field } from "./contentForm";
import { ThemesManager } from "./ThemesManager";

type EditView = NonNullable<FunctionReturnType<typeof api.homeContent.getHomeContentForEdit>>;

interface FormState {
  teamLeaderName: string;
  welcomeMessage: string;
  teamLeaderPhotoKey: string | undefined;
  vision: string;
  coreValues: { title: string; line: string }[];
}

function toForm(view: EditView): FormState {
  return {
    teamLeaderName: view.teamLeaderName,
    welcomeMessage: view.welcomeMessage,
    teamLeaderPhotoKey: view.teamLeaderPhotoKey ?? undefined,
    vision: view.vision,
    coreValues: view.coreValues.map((value) => ({ title: value.title, line: value.line ?? "" })),
  };
}

/**
 * Pastoral's Home content page (spec 0029, AC-4 to AC-10): the themes, the
 * Team Leader's welcome, and the vision with its core values. Welcome and
 * vision are one record saved together against the version the form was
 * opened at, so two people editing at once never overwrite each other
 * silently (AC-9). The shared schema checks the form before it is sent; the
 * server checks it again with the same words (AC-10).
 */
export function HomeContentPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <Heading as="h1" size="xl">
          Home content
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          What every member sees on the app&rsquo;s Home tab: the themes, the Team Leader&rsquo;s
          welcome and the church&rsquo;s vision.
        </p>
      </header>

      <section className="space-y-3">
        <Heading as="h2" size="lg">
          Themes
        </Heading>
        <ThemesManager />
      </section>

      <WelcomeAndVision />
    </div>
  );
}

function WelcomeAndVision() {
  const view = useAuthQuery(api.homeContent.getHomeContentForEdit, {});
  const save = useMutation(api.homeContent.saveHomeContent);

  // The version this form was filled from. Only a deliberate reload moves it,
  // so a newer save by someone else is caught as stale, not silently merged.
  const [openedVersion, setOpenedVersion] = useState<number | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (view && openedVersion === null) {
      setForm(toForm(view));
      setOpenedVersion(view.version);
    }
  }, [view, openedVersion]);

  if (view === null) return <ErrorState retry={() => window.location.reload()} />;
  if (view === undefined || form === null || openedVersion === null) {
    return <div className="h-64 animate-pulse rounded-xl bg-surface-low" aria-label="Loading" />;
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setSaved(false);
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };
  const setValue = (index: number, patch: Partial<FormState["coreValues"][number]>) =>
    set(
      "coreValues",
      form.coreValues.map((value, i) => (i === index ? { ...value, ...patch } : value))
    );
  const move = (index: number, by: -1 | 1) => {
    const next = [...form.coreValues];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    set("coreValues", next);
  };

  function loadLatest() {
    if (!view) return;
    setForm(toForm(view));
    setOpenedVersion(view.version);
    setStale(false);
    setError(null);
  }

  async function submit() {
    if (!form || openedVersion === null) return;
    setError(null);
    setSaved(false);
    const payload = {
      welcome: {
        teamLeaderName: form.teamLeaderName,
        welcomeMessage: form.welcomeMessage,
        teamLeaderPhotoKey: form.teamLeaderPhotoKey,
      },
      vision: {
        vision: form.vision,
        coreValues: form.coreValues.map((value) => ({
          title: value.title,
          ...(value.line.trim() ? { line: value.line } : {}),
        })),
      },
    };
    const checked = homeContentSchema.safeParse(payload);
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Some of the details need fixing.");
      return;
    }
    setBusy(true);
    try {
      const { version } = await save({ expectedVersion: openedVersion, ...payload });
      setOpenedVersion(version);
      setSaved(true);
    } catch (caught) {
      const message = errorMessage(caught);
      setError(message);
      if (String(caught).includes("HOME_CONTENT_STALE")) setStale(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-4 rounded-xl bg-surface-low p-4 md:p-6">
        <Heading as="h2" size="lg">
          Welcome
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          Shown on Home as a card. Members see the first part and tap to read the rest.
        </p>
        <Field label="Team Leader's name" htmlFor="home-leader">
          <Input
            id="home-leader"
            maxLength={HOME_TEAM_LEADER_NAME_MAX}
            value={form.teamLeaderName}
            onChange={(e) => set("teamLeaderName", e.target.value)}
          />
        </Field>
        <Field
          label="Welcome message"
          htmlFor="home-welcome"
          hint={`${form.welcomeMessage.length} of ${HOME_WELCOME_MESSAGE_MAX} characters`}
        >
          <Textarea
            id="home-welcome"
            rows={8}
            maxLength={HOME_WELCOME_MESSAGE_MAX}
            value={form.welcomeMessage}
            onChange={(e) => set("welcomeMessage", e.target.value)}
          />
        </Field>
        <Field label="Photo" hint="A JPEG, PNG or WebP image under 5 MB (optional).">
          <ImageUpload
            value={form.teamLeaderPhotoKey}
            onChange={(value) => set("teamLeaderPhotoKey", value)}
            disabled={busy}
          />
        </Field>
      </section>

      <section className="space-y-4 rounded-xl bg-surface-low p-4 md:p-6">
        <Heading as="h2" size="lg">
          Our vision
        </Heading>
        <Field
          label="Vision"
          htmlFor="home-vision"
          hint={`${form.vision.length} of ${HOME_VISION_MAX} characters`}
        >
          <Textarea
            id="home-vision"
            rows={4}
            maxLength={HOME_VISION_MAX}
            value={form.vision}
            onChange={(e) => set("vision", e.target.value)}
          />
        </Field>

        <div className="space-y-3">
          <p className="font-body text-sm font-semibold text-on-surface">
            Core values{" "}
            <span className="font-normal text-on-surface-variant">
              ({form.coreValues.length} of {HOME_CORE_VALUES_MAX})
            </span>
          </p>
          {form.coreValues.map((value, index) => (
            <div key={index} className="flex gap-2 rounded-md bg-surface-lowest p-3 shadow-e1">
              <span className="pt-2 font-mono text-sm text-on-surface-variant">{index + 1}</span>
              <div className="flex-1 space-y-2">
                <Input
                  aria-label={`Core value ${index + 1} title`}
                  placeholder="Title"
                  maxLength={HOME_CORE_VALUE_TITLE_MAX}
                  value={value.title}
                  onChange={(e) => setValue(index, { title: e.target.value })}
                />
                <Input
                  aria-label={`Core value ${index + 1} line`}
                  placeholder="A short line (optional)"
                  maxLength={HOME_CORE_VALUE_LINE_MAX}
                  value={value.line}
                  onChange={(e) => setValue(index, { line: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Move up"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Move down"
                  disabled={index === form.coreValues.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="h-4 w-4" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Remove"
                  onClick={() =>
                    set(
                      "coreValues",
                      form.coreValues.filter((_, i) => i !== index)
                    )
                  }
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            disabled={form.coreValues.length >= HOME_CORE_VALUES_MAX}
            onClick={() => set("coreValues", [...form.coreValues, { title: "", line: "" }])}
          >
            <Plus className="mr-1 h-4 w-4" aria-hidden />
            Add a core value
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {view.updatedAt !== null && (
          <p className="mr-auto font-body text-xs text-on-surface-variant">
            Last saved{view.updatedByName ? ` by ${view.updatedByName}` : ""} on{" "}
            {new Date(view.updatedAt).toLocaleString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        )}
        {error && (
          <p role="alert" className="font-body text-sm text-error">
            {error}
          </p>
        )}
        {saved && !error && (
          <p role="status" className="font-body text-sm text-on-surface-variant">
            Saved. Members see it on Home now.
          </p>
        )}
        {stale && (
          <Button variant="ghost" size="sm" onClick={loadLatest}>
            Load the latest
          </Button>
        )}
        <Button size="sm" loading={busy} onClick={() => void submit()} disabled={stale}>
          Save welcome and vision
        </Button>
      </div>
    </div>
  );
}
