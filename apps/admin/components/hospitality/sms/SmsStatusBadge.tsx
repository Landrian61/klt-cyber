import { SMS_STATUS_LABELS, SMS_STATUS_TONES, type SmsStatus } from "@klt-cyber/shared";
import { Badge } from "@/components/shadcn/badge";

const VARIANT = {
  neutral: "neutral",
  positive: "verified",
  concern: "rejected",
} as const;

/** A church SMS's status as a badge (spec 0033, AC-11). */
export function SmsStatusBadge({ status }: { status: SmsStatus }) {
  return <Badge variant={VARIANT[SMS_STATUS_TONES[status]]}>{SMS_STATUS_LABELS[status]}</Badge>;
}
