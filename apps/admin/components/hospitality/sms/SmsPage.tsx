"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { SMS_HISTORY_PAGE_SIZE, SMS_STATUS_LABELS, SMS_STATUSES, type SmsStatus } from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { useAuthPaginatedQuery } from "@/lib/useAuthPaginatedQuery";
import { Label } from "@/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/shadcn/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/shadcn/tabs";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Heading } from "@/components/ui/Heading";
import { PageHeaderSkeleton, TableSkeleton } from "@/components/ui/Skeletons";
import { SmsCreditCard } from "./SmsCreditCard";
import { SmsHistoryList } from "./SmsHistoryList";
import { SmsSettingsTab } from "./SmsSettingsTab";
import { SmsTemplatesTab } from "./SmsTemplatesTab";

const ANY = "any";

/**
 * Hospitality's SMS page (spec 0033, AC-2, AC-11, AC-15, AC-16).
 *
 * Messages are sent from the Visitors list and a visitor's record; this page
 * is where the team sees what went out, keeps the wordings and the settings,
 * and watches the credit.
 */
export function SmsPage() {
  const status = useAuthQuery(api.hospitalitySms.getStatus, {});

  if (status === undefined) {
    return (
      <div className="space-y-6">
        <PageHeaderSkeleton />
        <TableSkeleton />
      </div>
    );
  }
  if (status === null) {
    return (
      <p className="font-body text-sm text-on-surface-variant">
        You no longer have access to Hospitality.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <header className="min-w-0">
        <Heading as="h1" size="xl">
          SMS
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          Church SMS to visitors who agreed to be contacted, sent through Africa&apos;s Talking. Choose
          visitors on the Visitors page to send one.
        </p>
      </header>

      {!status.configured && (
        <p role="status" className="rounded-md bg-warning-light px-4 py-3 font-body text-sm text-on-surface">
          SMS is not set up yet. Once the church&apos;s Africa&apos;s Talking account is ready, the System
          Admin adds its settings and sending starts working.
        </p>
      )}

      <div className="max-w-sm">
        <SmsCreditCard />
      </div>

      <Tabs defaultValue="history" className="space-y-6">
        <TabsList>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <TabsContent value="history">
          <HistoryTab />
        </TabsContent>
        <TabsContent value="templates">
          <SmsTemplatesTab isLead={status.isLead} />
        </TabsContent>
        <TabsContent value="settings">
          <SmsSettingsTab settings={status.settings} isLead={status.isLead} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function HistoryTab() {
  const { slug } = useParams<{ slug: string }>();
  const [filter, setFilter] = useState<SmsStatus | typeof ANY>(ANY);
  const { results, status, loadMore } = useAuthPaginatedQuery(
    api.hospitalitySms.listHistory,
    filter === ANY ? {} : { status: filter },
    { initialNumItems: SMS_HISTORY_PAGE_SIZE },
  );

  return (
    <div className="space-y-4">
      <div className="max-w-xs space-y-2">
        <Label htmlFor="sms-history-status">Status</Label>
        <Select value={filter} onValueChange={(value) => setFilter(value as SmsStatus | typeof ANY)}>
          <SelectTrigger id="sms-history-status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any</SelectItem>
            {SMS_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {SMS_STATUS_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {status === "LoadingFirstPage" ? (
        <TableSkeleton />
      ) : results.length === 0 ? (
        <EmptyState
          title="No SMS yet"
          message={filter === ANY ? "Messages the team sends show here." : "No messages with this status."}
        />
      ) : (
        <SmsHistoryList rows={results} visitorBase={`/areas-of-service/${slug}/visitors`} />
      )}
      {status === "CanLoadMore" && (
        <Button variant="ghost" size="sm" onClick={() => loadMore(SMS_HISTORY_PAGE_SIZE)}>
          Show more
        </Button>
      )}
    </div>
  );
}
