"use client";

import {
  describeNextService,
  fillHospitalityBody,
  mergeSmsTemplates,
  SMS_DEFAULT_SERVICE_DAY,
  type HospitalityTemplateValues,
  type SmsTemplateView,
} from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";

/** The built in wordings as shipped, while the stored ones load. */
const ORIGINALS = mergeSmsTemplates([]);

/**
 * The wordings as the HOD last left them, for the one tap WhatsApp and SMS
 * buttons (spec 0033, AC-13). Until the query answers, the originals stand in,
 * so the buttons never wait. `fill` puts in the visitor's values and the next
 * service day from the SMS settings.
 */
export function useSmsWordings(): {
  templates: SmsTemplateView[];
  fill: (body: string, values: Omit<HospitalityTemplateValues, "nextService">) => string;
} {
  const stored = useAuthQuery(api.hospitalitySms.listTemplates, {});
  const status = useAuthQuery(api.hospitalitySms.getStatus, {});
  const nextService = describeNextService(
    Date.now(),
    status?.settings.serviceDay ?? SMS_DEFAULT_SERVICE_DAY,
    status?.settings.serviceTime,
  );
  return {
    templates: stored ?? ORIGINALS,
    fill: (body, values) => fillHospitalityBody(body, { ...values, nextService }),
  };
}
