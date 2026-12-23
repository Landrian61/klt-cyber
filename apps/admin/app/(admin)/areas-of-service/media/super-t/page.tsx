"use client";

import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { MediaSuperT } from "@/components/super-t/MediaSuperT";

/**
 * Media's Super T page (spec 0031, AC-21 to AC-24). Open to every holder of
 * Media's radio work and the System Admin; the queries check the same.
 */
export default function MediaSuperTPage() {
  return (
    <DepartmentShellGate requires="manageRadio">
      {() => <MediaSuperT />}
    </DepartmentShellGate>
  );
}
