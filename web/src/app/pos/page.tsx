"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PosWorkspace } from "@/components/pos/pos-workspace";

function PosPageContent() {
  const searchParams = useSearchParams();
  return (
    <PosWorkspace
      initialCustomerId={searchParams.get("customerId")}
      initialVehicleId={searchParams.get("vehicleId")}
    />
  );
}

export default function PosPage() {
  return (
    <Suspense fallback={null}>
      <PosPageContent />
    </Suspense>
  );
}
