import { Suspense } from "react";
import { ChatView } from "@/components/chat";

export default function Page() {
  return (
    <Suspense>
      <ChatView mode="compare" />
    </Suspense>
  );
}
