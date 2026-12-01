"use client";

import { Component, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { Bell } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/shadcn/popover";
import { Skeleton } from "@/components/shadcn/skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { bellBadgeText, bellHref, bellTimeAgo, type BellItem } from "@/lib/bellRoutes";

/**
 * The portal's web bell (spec 0027, AC-10 to AC-16): an inbox of the caller's
 * portal work. One component on all four top bars.
 *
 * Both queries are live subscriptions, so the badge and the list update as
 * notices arrive or are read on any device. Who sees what is decided in
 * Convex (`listMyBellNotifications`); hiding the bell would only be UX.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  // Bumped on every open, so a badge hidden by one transient query error
  // comes back the next time the bell is opened rather than only on reload.
  const [opens, setOpens] = useState(0);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setOpens((n) => n + 1);
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative flex size-9 items-center justify-center rounded-full border border-border text-on-surface-variant outline-none transition-colors hover:bg-surface-low hover:text-primary focus-visible:ring-2 focus-visible:ring-primary data-[state=open]:bg-surface-low data-[state=open]:text-primary"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          <QuietBoundary key={opens} fallback={null}>
            <UnreadBadge />
          </QuietBoundary>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[22rem] max-w-[calc(100vw-2rem)] border-0 p-0"
      >
        {open ? <BellPanelWithRetry onNavigate={() => setOpen(false)} /> : null}
      </PopoverContent>
    </Popover>
  );
}

function UnreadBadge() {
  const count = useAuthQuery(api.notifications.getMyBellUnreadCount);
  const text = bellBadgeText(count ?? 0);
  if (!text) return null;
  return (
    <>
      <span
        aria-hidden="true"
        className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-crimson px-1 font-mono text-[10px] font-bold leading-none text-white"
      >
        {text}
      </span>
      <span className="sr-only">{`${text} unread`}</span>
    </>
  );
}

function BellPanelWithRetry({ onNavigate }: { onNavigate: () => void }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <QuietBoundary
      key={attempt}
      fallback={
        <ErrorState cause="generic" retry={() => setAttempt((a) => a + 1)} className="py-8" />
      }
    >
      <BellPanel onNavigate={onNavigate} />
    </QuietBoundary>
  );
}

function BellPanel({ onNavigate }: { onNavigate: () => void }) {
  const router = useRouter();
  // Skips until signed in, so the panel shows its skeleton, not "Nothing
  // waiting", while the auth token is still attaching.
  const data = useAuthQuery(api.notifications.listMyBellNotifications);
  // The whole window's unread count, not just the 30 listed: a read top 30
  // over older unread rows must still offer "Mark all read".
  const unreadCount = useAuthQuery(api.notifications.getMyBellUnreadCount);
  const markRead = useMutation(api.notifications.markNotificationRead);
  const markAllRead = useMutation(api.notifications.markAllBellNotificationsRead);

  // Re-render each minute so "5m" ticks on while the panel is open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const items = data?.items ?? [];
  const hasUnread = (unreadCount ?? 0) > 0 || items.some((item) => !item.read);

  const openItem = (item: BellItem) => {
    if (!item.read) markRead({ notificationId: item._id }).catch(() => {});
    const href = bellHref(item.target);
    if (!href) return; // Nowhere to open: marked read, the panel stays (AC-13).
    onNavigate();
    router.push(href);
  };

  return (
    <div className="flex max-h-[min(32rem,70vh)] flex-col">
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
        <p className="font-body text-sm font-semibold text-on-surface">Notifications</p>
        {hasUnread ? (
          <button
            type="button"
            onClick={() => markAllRead().catch(() => {})}
            className="rounded-full px-2 py-1 font-body text-xs font-semibold text-primary outline-none transition-colors hover:bg-primary-light focus-visible:ring-2 focus-visible:ring-primary"
          >
            Mark all read
          </button>
        ) : null}
      </div>

      {data === undefined || data === null ? (
        <BellSkeleton />
      ) : items.length === 0 ? (
        <EmptyState
          title="Nothing waiting for you"
          message="Portal work for you shows up here."
          className="py-10"
        />
      ) : (
        <ul className="flex-1 space-y-1 overflow-y-auto px-2 pb-2">
          {items.map((item) => (
            <li key={item._id}>
              <BellRow item={item} now={now} onOpen={() => openItem(item)} />
            </li>
          ))}
        </ul>
      )}

      {data?.hasMore ? (
        <p className="bg-surface-low px-4 py-2 text-center font-body text-xs text-on-surface-variant">
          Showing the latest 30
        </p>
      ) : null}
    </div>
  );
}

function BellRow({ item, now, onOpen }: { item: BellItem; now: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex w-full items-start gap-3 rounded-lg px-2 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary",
        // Unread is a tonal shift, never a border (No Line Rule).
        item.read ? "hover:bg-surface-low" : "bg-primary-light hover:bg-primary-dim"
      )}
    >
      <BellThumb imageUrl={item.imageUrl} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "truncate font-body text-sm text-on-surface",
              item.read ? "font-medium" : "font-semibold"
            )}
          >
            {item.title}
          </span>
          <span className="shrink-0 font-body text-xs text-outline">
            {bellTimeAgo(item.sentAt, now)}
          </span>
        </span>
        <span className="mt-0.5 line-clamp-2 block font-body text-xs text-on-surface-variant">
          {item.body}
        </span>
      </span>
      {!item.read ? (
        <>
          <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
          <span className="sr-only">Unread</span>
        </>
      ) : null}
    </button>
  );
}

/** A 48 by 48 rounded thumbnail; drops out cleanly when missing or broken (AC-17). */
function BellThumb({ imageUrl }: { imageUrl?: string }) {
  const [failed, setFailed] = useState(false);
  if (!imageUrl || failed) return null;
  return (
    // A signed R2 URL or an external cover, so a plain img rather than
    // next/image, which would need every host allow listed.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageUrl}
      alt=""
      width={48}
      height={48}
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-12 shrink-0 rounded-md object-cover"
    />
  );
}

function BellSkeleton() {
  return (
    <div className="space-y-3 px-4 pb-4 pt-1" aria-busy="true" aria-label="Loading notifications">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="size-12 shrink-0" />
          <div className="flex-1 space-y-2 pt-1">
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Catches a query error so the top bar itself never falls over. */
class QuietBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
