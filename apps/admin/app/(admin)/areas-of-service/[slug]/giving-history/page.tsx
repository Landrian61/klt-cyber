"use client";

import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { GivingHistoryPage } from "@/components/giving/GivingHistoryPage";

/**
 * Change history (spec 0028, AC-13, AC-25). Gated on `viewGiving` exactly like
 * Giving settings, and `giving.listChanges` re-checks it.
 */
export default function FinanceGivingHistoryPage() {
  return (
    <DepartmentShellGate requires="viewGiving">
      {() => <GivingHistoryPage />}
    </DepartmentShellGate>
  );
}
