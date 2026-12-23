"use client";

import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { SmsPage } from "@/components/hospitality/sms/SmsPage";

/**
 * Church SMS (spec 0033, AC-2).
 *
 * Gated on `manageHospitality`, so it is a not found page on every other slug
 * and for any caller without it. Every function the page calls re-checks it.
 */
export default function HospitalitySmsPage() {
  return (
    <DepartmentShellGate requires="manageHospitality">
      {() => <SmsPage />}
    </DepartmentShellGate>
  );
}
