import { Suspense } from "react";
import SdoNav from "@/components/sdo/SdoNav";

export default function SdoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6">
      <Suspense fallback={null}>
        <SdoNav />
      </Suspense>
      {children}
    </div>
  );
}
