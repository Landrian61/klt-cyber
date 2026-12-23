"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Check, GraduationCap, ImageIcon } from "lucide-react";
import {
  MENTORSHIP_COPY,
  MENTORSHIP_ERROR_MESSAGES,
  MENTORSHIP_NOTE_MAX,
  MENTORSHIP_STATUS_LABEL,
  type MentorshipErrorCode,
} from "@klt-cyber/shared";
import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { churchDateTimeLabel } from "@/lib/churchTime";
import { Avatar } from "@/components/shadcn/avatar";
import { Badge } from "@/components/shadcn/badge";
import { Button } from "@/components/shadcn/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/shadcn/dialog";
import { Label } from "@/components/shadcn/label";
import { Textarea } from "@/components/shadcn/textarea";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Heading } from "@/components/ui/Heading";

type Request = NonNullable<
  FunctionReturnType<typeof api.mentorship.listMentorshipRequests>
>[number];

const GENERIC_ERROR = "Couldn't save that. Check your connection and try again.";

/** The plain message for a refused confirm or not confirmed (AC-9). */
function mentorshipError(error: unknown): string {
  const code = (error as { data?: { code?: string } } | null)?.data?.code;
  return code && code in MENTORSHIP_ERROR_MESSAGES
    ? MENTORSHIP_ERROR_MESSAGES[code as MentorshipErrorCode]
    : GENERIC_ERROR;
}

/**
 * Every waiting mentorship completion request, oldest first, with Confirm and
 * Not confirmed (spec 0030, AC-6 to AC-9). The page reads only what waits:
 * an answered request leaves the list, so there is nothing to filter.
 */
export function MentorshipClient() {
  const requests = useAuthQuery(api.mentorship.listMentorshipRequests, {});
  const [declining, setDeclining] = useState<Request | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <Heading as="h1" size="xl">
          {MENTORSHIP_COPY.page.title}
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          {MENTORSHIP_COPY.page.description}
        </p>
      </header>

      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-md bg-surface-low px-4 py-2 font-body text-sm text-on-surface"
        >
          <Check className="size-4 text-primary" aria-hidden /> {notice}
        </p>
      )}

      {requests === undefined ? null : requests === null ? (
        <ErrorState retry={() => window.location.reload()} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="size-8" aria-hidden />}
          title={MENTORSHIP_COPY.page.empty}
        />
      ) : (
        <ul className="space-y-3">
          {requests.map((request) => (
            <RequestRow
              key={`${request.profileId}:${request.requestedAt}`}
              request={request}
              onDecline={() => setDeclining(request)}
              onDone={setNotice}
            />
          ))}
        </ul>
      )}

      <DeclineDialog
        request={declining}
        onClose={() => setDeclining(null)}
        onDone={(message) => {
          setDeclining(null);
          setNotice(message);
        }}
      />
    </div>
  );
}

function RequestRow({
  request,
  onDecline,
  onDone,
}: {
  request: Request;
  onDecline: () => void;
  onDone: (message: string) => void;
}) {
  const confirm = useMutation(api.mentorship.confirmMentorship);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setBusy(true);
    setError(null);
    try {
      await confirm({ profileId: request.profileId, seenRequestedAt: request.requestedAt });
      onDone(`${MENTORSHIP_COPY.page.confirmed}: ${request.name}`);
    } catch (e) {
      setError(mentorshipError(e));
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-wrap items-start justify-between gap-4 rounded-md bg-surface-lowest p-4 shadow-e1">
      <div className="flex min-w-0 items-start gap-3">
        <Avatar name={request.name} src={request.photoUrl ?? undefined} size="md" />
        <div className="min-w-0 space-y-1">
          <p className="font-body text-sm font-semibold text-on-surface">{request.name}</p>
          <p className="font-body text-xs text-on-surface-variant">
            {request.clanName ?? "No clan"} · Now{" "}
            {MENTORSHIP_STATUS_LABEL[request.mentorshipStatus] ?? request.mentorshipStatus} · Asked{" "}
            {churchDateTimeLabel(request.requestedAt)}
          </p>
          {request.proofUrl ? (
            <a
              href={request.proofUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-body text-xs font-medium text-primary underline-offset-2 hover:underline"
            >
              <ImageIcon className="size-3.5" aria-hidden /> See certificate photo
            </a>
          ) : (
            <Badge variant="neutral">No certificate photo</Badge>
          )}
          {error && (
            <p role="alert" className="font-body text-xs text-error">
              {error}
            </p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button variant="ghost" size="sm" onClick={onDecline} disabled={busy}>
          {MENTORSHIP_COPY.page.decline}
        </Button>
        <Button size="sm" loading={busy} onClick={handleConfirm}>
          {MENTORSHIP_COPY.page.confirm}
        </Button>
      </div>
    </li>
  );
}

function DeclineDialog({
  request,
  onClose,
  onDone,
}: {
  request: Request | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const decline = useMutation(api.mentorship.declineMentorship);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tooLong = note.trim().length > MENTORSHIP_NOTE_MAX;

  function close() {
    if (busy) return;
    setNote("");
    setError(null);
    onClose();
  }

  async function handleDecline() {
    if (!request || tooLong) return;
    setBusy(true);
    setError(null);
    try {
      await decline({
        profileId: request.profileId,
        seenRequestedAt: request.requestedAt,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setNote("");
      onDone(`${MENTORSHIP_COPY.page.declined}: ${request.name}`);
    } catch (e) {
      setError(mentorshipError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={request !== null} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{MENTORSHIP_COPY.page.declineTitle}</DialogTitle>
          <DialogDescription>
            {request?.name}: {MENTORSHIP_COPY.page.declineHelp}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="mentorship-note">{MENTORSHIP_COPY.page.noteLabel}</Label>
          <Textarea
            id="mentorship-note"
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-invalid={tooLong}
          />
          <p className={`font-mono text-xs ${tooLong ? "text-error" : "text-on-surface-variant"}`}>
            {note.trim().length}/{MENTORSHIP_NOTE_MAX}
          </p>
          {error && (
            <p role="alert" className="font-body text-sm text-error">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" loading={busy} disabled={tooLong} onClick={handleDecline}>
            {MENTORSHIP_COPY.page.decline}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
