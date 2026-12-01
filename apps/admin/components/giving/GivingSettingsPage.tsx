"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/shadcn/tabs";
import { Heading } from "@/components/ui/Heading";
import { PageHeaderSkeleton, TableSkeleton } from "@/components/ui/Skeletons";
import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { CategoriesTab } from "./CategoriesTab";
import { MethodsTab } from "./MethodsTab";
import { ReferenceFormatTab } from "./ReferenceFormatTab";

/**
 * Giving settings (spec 0028, AC-14): Finance keeps the church's giving
 * details here. Four tabs, each list showing on and off items with when and
 * by whom each was last changed. Every write is re-checked on the server.
 */
export function GivingSettingsPage() {
  const settings = useAuthQuery(api.giving.getSettings, {});

  if (settings === undefined) {
    return (
      <div className="space-y-6">
        <PageHeaderSkeleton />
        <TableSkeleton />
      </div>
    );
  }
  if (settings === null) {
    // The shell gate already let them in, so this is a role revoked while the
    // page was open.
    return (
      <p className="font-body text-sm text-on-surface-variant">
        You no longer have access to giving settings.
      </p>
    );
  }

  const banks = settings.methods.filter((m) => m.kind === "bank");
  const mobile = settings.methods.filter((m) => m.kind !== "bank");

  return (
    <div className="space-y-6">
      <header className="min-w-0">
        <Heading as="h1" size="xl">
          Giving settings
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          Members give outside the app, using exactly what is here. Every change is kept in Change
          history, and payment detail changes alert the Pastoral HOD and the System Admins.
        </p>
      </header>

      <Tabs defaultValue="categories" className="space-y-6">
        <TabsList>
          <TabsTrigger value="categories">Categories</TabsTrigger>
          <TabsTrigger value="banks">Bank accounts</TabsTrigger>
          <TabsTrigger value="mobile">Mobile money</TabsTrigger>
          <TabsTrigger value="reference">Reference format</TabsTrigger>
        </TabsList>
        <TabsContent value="categories">
          <CategoriesTab
            categories={settings.categories}
            canEdit={settings.callerRole === "hod" || settings.callerRole === "delegate"}
          />
        </TabsContent>
        <TabsContent value="banks">
          <MethodsTab group="bank" methods={banks} allMethods={settings.methods} callerRoles={settings.callerRoles} />
        </TabsContent>
        <TabsContent value="mobile">
          <MethodsTab group="mobile" methods={mobile} allMethods={settings.methods} callerRoles={settings.callerRoles} />
        </TabsContent>
        <TabsContent value="reference">
          <ReferenceFormatTab settings={settings} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
