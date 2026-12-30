import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import ChatInbox from "@/components/modules/chat/chat-inbox";

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex flex-col items-center justify-center bg-slate-50/50 gap-2">
          <Loader2 size={28} className="animate-spin text-purple-600" />
          <p className="text-xs font-medium text-slate-500">Loading messages...</p>
        </div>
      }
    >
      <ChatInbox />
    </Suspense>
  );
}
