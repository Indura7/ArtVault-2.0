"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  MessageSquare,
  Search,
  AlertCircle,
  Palette,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  fetchConversations,
  formatRelativeTime,
  getCurrentChatUser,
  isMissingChatTableError,
} from "@/lib/chat";
import ChatWindow from "@/components/modules/chat/chat-window";
import type {
  ChatMessage,
  ConversationSummary,
  CurrentChatUser,
} from "@/types/chat";

export default function ChatInbox() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get("conversation");

  const [currentUser, setCurrentUser] = useState<CurrentChatUser | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInbox = useCallback(
    async (user: CurrentChatUser) => {
      const { data, error: fetchError } = await fetchConversations(user);
      if (fetchError) {
        setError(fetchError);
        return;
      }
      setError(null);
      setConversations(data);
      setSelectedId((prev) => {
        if (prev && data.some((c) => c.id === prev)) return prev;
        if (
          initialConversationId &&
          data.some((c) => c.id === initialConversationId)
        ) {
          return initialConversationId;
        }
        return data[0]?.id ?? null;
      });
    },
    [initialConversationId]
  );

  // Initial auth & inbox load
  useEffect(() => {
    let active = true;

    async function init() {
      setIsLoading(true);
      const user = await getCurrentChatUser();
      if (!active) return;

      if (!user) {
        setIsLoading(false);
        router.push("/auth/login");
        return;
      }

      setCurrentUser(user);
      await loadInbox(user);
      if (active) setIsLoading(false);
    }

    init();
    return () => {
      active = false;
    };
  }, [loadInbox, router]);

  // Realtime subscription so new conversations (customer-artist & artist-artist) arrive live
  useEffect(() => {
    if (!currentUser) return;

    const channel = supabase
      .channel(`chat-inbox-${currentUser.role}-${currentUser.profileId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "conversations",
          filter:
            currentUser.role === "artist"
              ? `artist_id=eq.${currentUser.profileId}`
              : `customer_id=eq.${currentUser.profileId}`,
        },
        () => {
          loadInbox(currentUser);
        }
      );

    if (currentUser.role === "artist") {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "conversations",
          filter: `initiator_artist_id=eq.${currentUser.profileId}`,
        },
        () => {
          loadInbox(currentUser);
        }
      );
    }

    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser, loadInbox]);

  const handleMessageActivity = useCallback(
    (conversationId: string, latestMessage: ChatMessage) => {
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                last_message_text: latestMessage.content.slice(0, 200),
                last_message_at: latestMessage.created_at,
                artwork: latestMessage.artwork ?? c.artwork,
                workshop: latestMessage.workshop ?? c.workshop,
              }
            : c
        );
        return updated.sort(
          (a, b) =>
            new Date(b.last_message_at).getTime() -
            new Date(a.last_message_at).getTime()
        );
      });
    },
    []
  );

  const handleMessageDeleted = useCallback(
    (conversationId: string, latestMessage: ChatMessage | null) => {
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                last_message_text: latestMessage
                  ? latestMessage.content.slice(0, 200)
                  : null,
                last_message_at: latestMessage
                  ? latestMessage.created_at
                  : c.created_at,
              }
            : c
        );
        return updated.sort(
          (a, b) =>
            new Date(b.last_message_at).getTime() -
            new Date(a.last_message_at).getTime()
        );
      });
    },
    []
  );

  const handleMessagesRead = useCallback((conversationId: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
    );
  }, []);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.otherParty.name.toLowerCase().includes(q) ||
        (c.last_message_text || "").toLowerCase().includes(q) ||
        (c.artwork?.title || "").toLowerCase().includes(q) ||
        (c.workshop?.title || "").toLowerCase().includes(q) ||
        (c.conversation_type === "artist_artist" && "artist".includes(q))
    );
  }, [conversations, searchQuery]);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  if (isLoading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center bg-slate-50/50 gap-2">
        <Loader2 size={28} className="animate-spin text-purple-600" />
        <p className="text-xs font-medium text-slate-500">Loading messages...</p>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-80px)] bg-slate-50/60 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <Link
              href={
                currentUser?.role === "artist"
                  ? "/artist-dashboard"
                  : "/customer-dashboard"
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-purple-600 transition mb-1"
            >
              <ArrowLeft size={14} />
              Back to Dashboard
            </Link>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-slate-900">
              Messages
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {currentUser?.role === "artist"
                ? "Reply directly to customer inquiries and connect with fellow artists."
                : "Chat live with artists regarding artworks, workshops, commissions, and shipping."}
            </p>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-1">
            <div className="flex items-center gap-2 font-bold">
              <AlertCircle size={15} />
              <span>Failed to load conversations</span>
            </div>
            <p>{error}</p>
            {isMissingChatTableError(error) && (
              <p>
                Run{" "}
                <code className="bg-red-100 px-1 py-0.5 rounded">
                  supabase/migrations/20261225_live_chat.sql
                </code>{" "}
                in your Supabase SQL Editor to create the chat tables and policies.
              </p>
            )}
          </div>
        )}

        {/* Two-pane inbox */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[72vh] min-h-[520px]">
          {/* Sidebar list */}
          <aside
            className={`md:col-span-4 border-r border-slate-200 flex flex-col h-full overflow-hidden ${
              selectedConversation ? "hidden md:flex" : "flex"
            }`}
          >
            <div className="p-3 border-b border-slate-100 shrink-0">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search conversations..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-purple-500 focus:bg-white transition"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {filteredConversations.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto">
                    <MessageSquare size={20} />
                  </div>
                  <p className="text-sm font-bold text-slate-700">
                    {searchQuery ? "No matching chats" : "No messages yet"}
                  </p>
                  <p className="text-xs text-slate-400">
                    {currentUser?.role === "artist"
                      ? "Customer inquiries and artist-to-artist chats will appear here in real time."
                      : "Visit an artwork, workshop, or artist profile to start chatting."}
                  </p>
                  {currentUser?.role === "customer" && !searchQuery && (
                    <Link
                      href="/artworks"
                      className="inline-block mt-2 text-xs font-bold text-purple-600 hover:underline"
                    >
                      Browse Artworks
                    </Link>
                  )}
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isActive = conv.id === selectedId;
                  const isArtistPeer = conv.conversation_type === "artist_artist";
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedId(conv.id)}
                      className={`w-full text-left p-3.5 flex items-start gap-3 transition cursor-pointer ${
                        isActive
                          ? "bg-purple-50/80 border-l-4 border-l-purple-600"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-full overflow-hidden border flex items-center justify-center shrink-0 ${
                          isArtistPeer
                            ? "bg-gradient-to-br from-indigo-100 to-purple-100 border-indigo-300"
                            : "bg-gradient-to-br from-purple-100 to-blue-100 border-purple-200"
                        }`}
                      >
                        {conv.otherParty.avatarUrl ? (
                          <img
                            src={conv.otherParty.avatarUrl}
                            alt={conv.otherParty.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-sm font-bold text-purple-700 uppercase">
                            {conv.otherParty.name.charAt(0) || "U"}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {conv.otherParty.name}
                            </p>
                            {isArtistPeer && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700 border border-indigo-200 shrink-0">
                                <Palette size={9} />
                                Artist ↔ Artist
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatRelativeTime(conv.last_message_at)}
                          </span>
                        </div>

                        {conv.workshop ? (
                          <p className="text-[10px] font-semibold text-indigo-600 truncate mt-0.5">
                            Workshop: {conv.workshop.title}
                          </p>
                        ) : conv.artwork ? (
                          <p className="text-[10px] font-semibold text-purple-600 truncate mt-0.5">
                            Re: {conv.artwork.title}
                          </p>
                        ) : null}

                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p
                            className={`text-xs truncate ${
                              conv.unreadCount > 0
                                ? "font-semibold text-slate-800"
                                : "text-slate-500"
                            }`}
                          >
                            {conv.last_message_text || "No messages yet"}
                          </p>
                          {conv.unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 min-w-[20px] text-center rounded-full bg-purple-600 text-white text-[10px] font-bold shrink-0">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Active conversation pane */}
          <section
            className={`md:col-span-8 flex flex-col h-full overflow-hidden ${
              selectedConversation ? "flex" : "hidden md:flex"
            }`}
          >
            {selectedConversation && currentUser ? (
              <div className="flex flex-col h-full overflow-hidden">
                <div className="md:hidden px-3 py-2 border-b border-slate-100 bg-white shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-purple-600 cursor-pointer"
                  >
                    <ArrowLeft size={14} />
                    All Conversations
                  </button>
                </div>
                <ChatWindow
                  key={selectedConversation.id}
                  conversationId={selectedConversation.id}
                  conversationType={selectedConversation.conversation_type}
                  currentUser={currentUser}
                  otherParty={selectedConversation.otherParty}
                  artworkContext={selectedConversation.artwork}
                  workshopContext={selectedConversation.workshop}
                  onMessageActivity={handleMessageActivity}
                  onMessageDeleted={handleMessageDeleted}
                  onMessagesRead={handleMessagesRead}
                />
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-slate-50/40">
                <div className="w-14 h-14 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center mb-3">
                  <MessageSquare size={26} />
                </div>
                <h2 className="font-bold text-slate-800 text-base">
                  Select a conversation
                </h2>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Choose a thread from the left to read messages and chat in real time.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
