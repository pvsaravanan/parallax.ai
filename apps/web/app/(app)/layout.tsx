import { ReactNode, Suspense } from "react";
import { Sidebar } from "@/components/chat/Sidebar";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 flex h-[100dvh] min-h-[100dvh] max-h-[100dvh] bg-[#1c1c1a] text-[#f0f0f5] overflow-hidden font-sans overscroll-none">
      <Suspense>
        <Sidebar />
      </Suspense>
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden overscroll-none bg-[#262624]">{children}</div>
    </div>
  );
}
