import { Suspense } from "react";
import { ChatView } from "@/components/chat";

export default function ChatPage() {
  return (
    <Suspense>
      <ChatView mode="battle" />
    </Suspense>
  );
}
