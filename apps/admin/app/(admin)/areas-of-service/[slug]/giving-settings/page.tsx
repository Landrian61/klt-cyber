"use client";

import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { GivingSettingsPage } from "@/components/giving/GivingSettingsPage";

/**
 * Giving settings (spec 0028, AC-13, AC-14).
 *
 * Gated on `viewGiving`, which only Finance grants (its HOD, delegates and a
 * System Admin), so this route is a not found page on every other slug and for
 * any other caller. The capability opens the page only: every giving mutation
 * names its own allowed roles on the server.
 */
export default function FinanceGivingSettingsPage() {
  return (
    <DepartmentShellGate requires="viewGiving">
      {() => <GivingSettingsPage />}
    </DepartmentShellGate>
  );
}
