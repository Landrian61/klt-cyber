"use client";

import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import { ArrowDown, ArrowUp, Pencil, Plus, Tags } from "lucide-react";
import {
  GIVING_CATEGORY_DESCRIPTION_MAX,
  GIVING_CATEGORY_NAME_MAX,
  GIVING_REFERENCE_CODE_MAX,
  givingCategorySchema,
} from "@klt-cyber/shared";

import { api, type Id } from "@/lib/api";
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
  LastChangedLine,
  givingError,
  isStaleError,
  type GivingCategoryRow,
} from "./givingShared";

/**
 * Categories (spec 0028, AC-14, AC-15): what members give towards. The Finance
 * HOD and delegates add, edit, reorder and switch them; a System Admin sees
 * the tab read only. Categories are never deleted.
 */
export function CategoriesTab({
  categories,
  canEdit,
}: {
  categories: GivingCategoryRow[];
  canEdit: boolean;
}) {
  const [show, setShow] = useState<"on" | "off">("on");
  const [editing, setEditing] = useState<GivingCategoryRow | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const setActive = useMutation(api.giving.setCategoryActive);
  const reorder = useMutation(api.giving.reorderCategories);

  const visible = categories.filter((c) => c.active === (show === "on"));
  const offCount = categories.filter((c) => !c.active).length;

  async function toggle(category: GivingCategoryRow) {
    setBusyId(category.id);
    setError(null);
    try {
      await setActive({
        categoryId: category.id,
        expectedUpdatedAt: category.updatedAt,
        active: !category.active,
      });
    } catch (caught) {
      setError(givingError(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function move(category: GivingCategoryRow, delta: -1 | 1) {
    // The full order, every category on or off, with this one moved one place
    // within what is shown.
    const index = visible.findIndex((c) => c.id === category.id);
    const swapWith = visible[index + delta];
    if (!swapWith) return;
    const order = categories.map((c) => c.id);
    const a = order.indexOf(category.id);
    const b = order.indexOf(swapWith.id);
    [order[a], order[b]] = [order[b], order[a]];
    setBusyId(category.id);
    setError(null);
    try {
      await reorder({ orderedIds: order });
    } catch (caught) {
      setError(givingError(caught));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="giving-categories-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="giving-categories-heading" className="font-display text-xl font-bold text-on-surface">
            Categories
          </h2>
          <p className="font-body text-sm text-on-surface-variant">
            What members choose to give towards, in the order they see them.
            {!canEdit && " You can view these, but only Finance can change them."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <SegmentedFilter
            ariaLabel="Show categories"
            value={show}
            onChange={(value) => setShow(value as "on" | "off")}
            options={[
              { value: "on", label: "On" },
              { value: "off", label: offCount ? `Off (${offCount})` : "Off" },
            ]}
          />
          {canEdit && (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="size-4" aria-hidden /> Add category
            </Button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-error-light px-3 py-2 font-body text-sm text-error">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon={<Tags className="size-10" aria-hidden />}
          title={show === "on" ? "No categories are on" : "Nothing is switched off"}
          message={
            show === "on"
              ? "Members see “Giving details are being updated” until at least one category is on."
              : "Categories you switch off wait here. They are never deleted."
          }
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((category, index) => (
            <li
              key={category.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-xl bg-surface-lowest p-4 shadow-e1"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-body text-md font-semibold text-on-surface">{category.name}</p>
                  <Badge variant="neutral">
                    <span className="font-mono">{category.referenceCode}</span>
                  </Badge>
                </div>
                {category.description && (
                  <p className="font-body text-sm text-on-surface-variant">{category.description}</p>
                )}
                <LastChangedLine change={category.lastChange} />
              </div>
              {canEdit && (
                <div className="flex items-center gap-2">
                  {show === "on" && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Move ${category.name} up`}
                        disabled={index === 0 || busyId !== null}
                        onClick={() => void move(category, -1)}
                      >
                        <ArrowUp className="size-4" aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Move ${category.name} down`}
                        disabled={index === visible.length - 1 || busyId !== null}
                        onClick={() => void move(category, 1)}
                      >
                        <ArrowDown className="size-4" aria-hidden />
                      </Button>
                    </>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditing(category)}
                    aria-label={`Edit ${category.name}`}
                  >
                    <Pencil className="size-4" aria-hidden /> Edit
                  </Button>
                  <label className="flex items-center gap-2 font-body text-sm text-on-surface-variant">
                    <Switch
                      checked={category.active}
                      disabled={busyId !== null}
                      onCheckedChange={() => void toggle(category)}
                      aria-label={`${category.name} is ${category.active ? "on" : "off"}`}
                    />
                    {category.active ? "On" : "Off"}
                  </label>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <CategoryDialog
        // The live row, not the one clicked: a stale save must reload the latest (AC-23).
        category={
          editing === "new" || editing === null
            ? null
            : (categories.find((c) => c.id === editing.id) ?? editing)
        }
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      />
    </section>
  );
}

function CategoryDialog({
  category,
  open,
  onOpenChange,
}: {
  category: GivingCategoryRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const create = useMutation(api.giving.createCategory);
  const update = useMutation(api.giving.updateCategory);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [referenceCode, setReferenceCode] = useState("");
  const [baseUpdatedAt, setBaseUpdatedAt] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [staleReload, setStaleReload] = useState(false);

  function load(from: GivingCategoryRow | null) {
    setName(from?.name ?? "");
    setDescription(from?.description ?? "");
    setReferenceCode(from?.referenceCode ?? "");
    setBaseUpdatedAt(from?.updatedAt ?? 0);
  }

  useEffect(() => {
    if (!open) return;
    load(category);
    setErrors({});
    setSaveError(null);
    setStaleReload(false);
    // Load once per opening; a stale save reloads through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // AC-23: after a stale refusal, load the newer version as soon as it arrives.
  useEffect(() => {
    if (!staleReload || !category || category.updatedAt === baseUpdatedAt) return;
    load(category);
    setStaleReload(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staleReload, category?.updatedAt, baseUpdatedAt]);

  async function save() {
    const parsed = givingCategorySchema.safeParse({ name, description, referenceCode });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setSaving(true);
    setSaveError(null);
    try {
      if (category) {
        await update({
          categoryId: category.id as Id<"givingCategories">,
          expectedUpdatedAt: baseUpdatedAt,
          name: parsed.data.name,
          description: parsed.data.description ?? "",
          referenceCode: parsed.data.referenceCode,
        });
      } else {
        await create(parsed.data);
      }
      onOpenChange(false);
    } catch (caught) {
      setSaveError(givingError(caught));
      // AC-23: someone else saved first. Show their version to review.
      if (isStaleError(caught)) setStaleReload(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <AnimatedDialogContent open={open} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{category ? `Edit ${category.name}` : "Add a category"}</DialogTitle>
          <DialogDescription>
            The reference code goes into the bank reference members copy, so keep it short and
            recognisable.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <Field label="Name" htmlFor="category-name" error={errors.name}>
            <Input
              id="category-name"
              autoFocus
              value={name}
              maxLength={GIVING_CATEGORY_NAME_MAX}
              onChange={(event) => setName(event.target.value)}
              placeholder="Tithe"
            />
          </Field>
          <Field
            label="Description"
            htmlFor="category-description"
            error={errors.description}
            hint="Optional. Shown under the name on the Give tab."
          >
            <Textarea
              id="category-description"
              value={description}
              maxLength={GIVING_CATEGORY_DESCRIPTION_MAX}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <Field
            label="Reference code"
            htmlFor="category-code"
            error={errors.referenceCode}
            hint="2 to 12 capital letters or digits, for example TITHE or BLDG."
          >
            <Input
              id="category-code"
              className="font-mono uppercase"
              value={referenceCode}
              maxLength={GIVING_REFERENCE_CODE_MAX}
              onChange={(event) => setReferenceCode(event.target.value.toUpperCase())}
              placeholder="TITHE"
            />
          </Field>
          {saveError && (
            <p role="alert" className="font-body text-sm text-error">
              {saveError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {category ? "Save changes" : "Add category"}
            </Button>
          </DialogFooter>
        </form>
      </AnimatedDialogContent>
    </Dialog>
  );
}
