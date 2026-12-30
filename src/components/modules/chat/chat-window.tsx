"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import {
  Send,
  Loader2,
  Check,
  CheckCheck,
  X,
  ExternalLink,
  AlertCircle,
  MessageSquare,
  Palette,
  Calendar,
  Trash2,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  deleteMessage,
  fetchMessages,
  formatMessageDateLabel,
  formatMessageTime,
  isMissingChatTableError,
  markConversationAsRead,
  sendMessage,
} from "@/lib/chat";
import type {
  ChatArtworkContext,
  ChatMessage,
  ChatParticipant,
  ChatWorkshopContext,
  ConversationType,
  CurrentChatUser,
} from "@/types/chat";

interface ChatWindowProps {
  conversationId: string;
  conversationType?: ConversationType;
  currentUser: CurrentChatUser;
  otherParty: ChatParticipant;
  artworkContext?: ChatArtworkContext | null;
  workshopContext?: ChatWorkshopContext | null;
  onClose?: () => void;
  onMessageActivity?: (conversationId: string, latestMessage: ChatMessage) => void;
  onMessageDeleted?: (conversationId: string, latestMessage: ChatMessage | null) => void;
  onMessagesRead?: (conversationId: string) => void;
  showOpenInboxLink?: boolean;
  className?: string;
}

export default function ChatWindow({
  conversationId,
  conversationType,
  currentUser,
  otherParty,
  artworkContext = null,
  workshopContext = null,
  onClose,
  onMessageActivity,
  onMessageDeleted,
  onMessagesRead,
  showOpenInboxLink = false,
  className = "",
}: ChatWindowProps) {
  const isArtistToArtist =
    conversationType === "artist_artist" ||
    (currentUser.role === "artist" && otherParty.role === "artist");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<
    "connecting" | "live" | "error"
  >("connecting");
  const [dismissedArtworkId, setDismissedArtworkId] = useState<number | null>(
    null
  );
  const [dismissedWorkshopId, setDismissedWorkshopId] = useState<number | null>(
    null
  );

  const showArtworkRef = Boolean(
    artworkContext?.art_id && dismissedArtworkId !== artworkContext.art_id
  );
  const showWorkshopRef = Boolean(
    workshopContext?.workshop_id &&
      dismissedWorkshopId !== workshopContext.workshop_id
  );

  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const artworkCacheRef = useRef<Map<number, ChatArtworkContext>>(new Map());
  const workshopCacheRef = useRef<Map<number, ChatWorkshopContext>>(new Map());

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Seed caches with active context if provided
  useEffect(() => {
    if (artworkContext?.art_id) {
      artworkCacheRef.current.set(artworkContext.art_id, artworkContext);
    }
    if (workshopContext?.workshop_id) {
      workshopCacheRef.current.set(workshopContext.workshop_id, workshopContext);
    }
  }, [artworkContext, workshopContext]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    requestAnimationFrame(() => {
      endRef.current?.scrollIntoView({ behavior, block: "end" });
    });
  }, []);

  // Load initial messages and mark unread as read
  useEffect(() => {
    let active = true;

    async function load() {
      setIsLoading(true);
      setError(null);

      const { data, error: fetchError } = await fetchMessages(conversationId);
      if (!active) return;

      if (fetchError) {
        setError(fetchError);
        setIsLoading(false);
        return;
      }

      for (const msg of data) {
        if (msg.artwork?.art_id) {
          artworkCacheRef.current.set(msg.artwork.art_id, msg.artwork);
        }
        if (msg.workshop?.workshop_id) {
          workshopCacheRef.current.set(msg.workshop.workshop_id, msg.workshop);
        }
      }

      setMessages(data);
      setIsLoading(false);
      scrollToBottom("auto");

      const hasUnread = data.some(
        (m) => !m.is_read && m.sender_auth_id !== currentUser.authId
      );
      if (hasUnread) {
        await markConversationAsRead(conversationId, currentUser.authId);
        onMessagesRead?.(conversationId);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [conversationId, currentUser.authId, onMessagesRead, scrollToBottom]);

  // Subscribe to real-time INSERT / UPDATE events on messages for this conversation
  useEffect(() => {
    const channel = supabase
      .channel(`chat-messages-${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        async (payload) => {
          const raw = payload.new as Record<string, unknown>;
          const incomingId = String(raw.id);
          const incomingArtworkId =
            raw.artwork_id != null ? Number(raw.artwork_id) : null;
          const incomingWorkshopId =
            raw.workshop_id != null ? Number(raw.workshop_id) : null;

          let artworkInfo: ChatArtworkContext | null = null;
          if (incomingArtworkId) {
            const cached = artworkCacheRef.current.get(incomingArtworkId);
            if (cached) {
              artworkInfo = cached;
            } else {
              const { data: artRow } = await supabase
                .from("artwork")
                .select("art_id, title, price, image_path")
                .eq("art_id", incomingArtworkId)
                .maybeSingle();

              if (artRow) {
                artworkInfo = {
                  art_id: Number(artRow.art_id),
                  title: artRow.title,
                  price: artRow.price ?? null,
                  image_path: artRow.image_path ?? null,
                };
                artworkCacheRef.current.set(incomingArtworkId, artworkInfo);
              }
            }
          }

          let workshopInfo: ChatWorkshopContext | null = null;
          if (incomingWorkshopId) {
            const cached = workshopCacheRef.current.get(incomingWorkshopId);
            if (cached) {
              workshopInfo = cached;
            } else {
              const { data: wsRow } = await supabase
                .from("workshop")
                .select("workshop_id, title, date, image_url")
                .eq("workshop_id", incomingWorkshopId)
                .maybeSingle();

              if (wsRow) {
                workshopInfo = {
                  workshop_id: Number(wsRow.workshop_id),
                  title: wsRow.title,
                  date: wsRow.date ?? null,
                  image_url: wsRow.image_url ?? null,
                };
                workshopCacheRef.current.set(incomingWorkshopId, workshopInfo);
              }
            }
          }

          const incomingMessage: ChatMessage = {
            id: incomingId,
            conversation_id: String(raw.conversation_id),
            sender_auth_id: String(raw.sender_auth_id),
            sender_role: raw.sender_role as "customer" | "artist",
            content: String(raw.content),
            artwork_id: incomingArtworkId,
            workshop_id: incomingWorkshopId,
            is_read: Boolean(raw.is_read),
            read_at: raw.read_at ? String(raw.read_at) : null,
            created_at: String(raw.created_at),
            artwork: artworkInfo,
            workshop: workshopInfo,
          };

          setMessages((prev) => {
            if (prev.some((m) => m.id === incomingId)) return prev;
            return [...prev, incomingMessage];
          });

          onMessageActivity?.(conversationId, incomingMessage);
          scrollToBottom("smooth");

          if (incomingMessage.sender_auth_id !== currentUser.authId) {
            await markConversationAsRead(conversationId, currentUser.authId);
            onMessagesRead?.(conversationId);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const raw = payload.new as Record<string, unknown>;
          const updatedId = String(raw.id);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === updatedId
                ? {
                    ...m,
                    is_read: Boolean(raw.is_read),
                    read_at: raw.read_at ? String(raw.read_at) : null,
                  }
                : m
            )
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const raw = payload.old as Record<string, unknown>;
          const deletedId = raw?.id ? String(raw.id) : null;
          if (!deletedId) return;

          const current = messagesRef.current;
          if (!current.some((m) => m.id === deletedId)) return;

          const next = current.filter((m) => m.id !== deletedId);
          messagesRef.current = next;
          setMessages(next);
          onMessageDeleted?.(
            conversationId,
            next.length > 0 ? next[next.length - 1] : null
          );
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnectionStatus("live");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnectionStatus("error");
        } else if (status === "CLOSED") {
          setConnectionStatus("connecting");
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [
    conversationId,
    currentUser.authId,
    onMessageActivity,
    onMessageDeleted,
    onMessagesRead,
    scrollToBottom,
  ]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    setError(null);

    const attachedArtworkId =
      showArtworkRef && artworkContext?.art_id ? artworkContext.art_id : null;
    const attachedWorkshopId =
      showWorkshopRef && workshopContext?.workshop_id
        ? workshopContext.workshop_id
        : null;

    const { data, error: sendError } = await sendMessage({
      conversationId,
      senderAuthId: currentUser.authId,
      senderRole: currentUser.role,
      content: trimmed,
      artworkId: attachedArtworkId,
      workshopId: attachedWorkshopId,
    });

    if (sendError || !data) {
      setError(sendError || "Could not send message. Please try again.");
      setIsSending(false);
      return;
    }

    setDraft("");
    if (attachedArtworkId) {
      setDismissedArtworkId(attachedArtworkId);
    }
    if (attachedWorkshopId) {
      setDismissedWorkshopId(attachedWorkshopId);
    }
    setMessages((prev) => {
      if (prev.some((m) => m.id === data.id)) return prev;
      return [...prev, data];
    });
    onMessageActivity?.(conversationId, data);
    scrollToBottom("smooth");
    setIsSending(false);
    textareaRef.current?.focus();
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (deletingId) return;
    setDeletingId(messageId);
    setError(null);

    const { error: deleteError } = await deleteMessage(messageId);
    if (deleteError) {
      setError(deleteError);
      setDeletingId(null);
      setConfirmDeleteId(null);
      return;
    }

    setConfirmDeleteId(null);
    setDeletingId(null);
    const next = messagesRef.current.filter((m) => m.id !== messageId);
    messagesRef.current = next;
    setMessages(next);
    onMessageDeleted?.(
      conversationId,
      next.length > 0 ? next[next.length - 1] : null
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  let lastDateLabel = "";

  return (
    <div className={`flex flex-col bg-white h-full overflow-hidden ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-200 bg-white shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-full overflow-hidden border flex items-center justify-center shrink-0 ${
              isArtistToArtist
                ? "bg-gradient-to-br from-indigo-100 to-purple-100 border-indigo-300"
                : "bg-gradient-to-br from-purple-100 to-blue-100 border-purple-200"
            }`}
          >
            {otherParty.avatarUrl ? (
              <img
                src={otherParty.avatarUrl}
                alt={otherParty.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-sm font-bold text-purple-700 uppercase">
                {otherParty.name.charAt(0) || "U"}
              </span>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {otherParty.role === "artist" ? (
                <Link
                  href={`/artists/${otherParty.id}`}
                  className="font-bold text-slate-900 text-sm truncate hover:text-purple-600 transition"
                >
                  {otherParty.name}
                </Link>
              ) : (
                <h3 className="font-bold text-slate-900 text-sm truncate">
                  {otherParty.name}
                </h3>
              )}

              {isArtistToArtist ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700 border border-indigo-200 shrink-0">
                  <Palette size={10} />
                  Artist ↔ Artist
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 shrink-0">
                  {otherParty.role}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === "live"
                    ? "bg-emerald-500"
                    : connectionStatus === "error"
                    ? "bg-amber-500"
                    : "bg-slate-300 animate-pulse"
                }`}
              />
              <span>
                {connectionStatus === "live"
                  ? "Live"
                  : connectionStatus === "error"
                  ? "Reconnecting..."
                  : "Connecting..."}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {showOpenInboxLink && (
            <Link
              href={`/messages?conversation=${conversationId}`}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-600 hover:text-purple-700 hover:bg-purple-50 px-2.5 py-1.5 rounded-lg transition"
              title="Open in full Messages inbox"
            >
              <ExternalLink size={13} />
              <span className="hidden sm:inline">Inbox</span>
            </Link>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Clear indicator banner when both participants are artists */}
      {isArtistToArtist && (
        <div className="px-4 py-2 bg-indigo-50/90 border-b border-indigo-100 flex items-center gap-2 text-[11px] text-indigo-800 shrink-0">
          <Palette size={13} className="text-indigo-600 shrink-0" />
          <span>
            <strong>Artist-to-Artist Chat</strong> — Both you and{" "}
            <span className="font-semibold">{otherParty.name}</span> are
            registered artists.
          </span>
        </div>
      )}

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/70">
        {isLoading ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2 py-12">
            <Loader2 size={24} className="animate-spin text-purple-600" />
            <p className="text-xs font-medium">Loading conversation...</p>
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-1.5">
            <div className="flex items-center gap-2 font-bold">
              <AlertCircle size={15} />
              <span>Unable to load chat</span>
            </div>
            <p>{error}</p>
            {isMissingChatTableError(error) && (
              <p className="text-red-600/90 pt-1">
                Run the SQL migration in{" "}
                <code className="bg-red-100 px-1 py-0.5 rounded">
                  supabase/migrations/20261225_live_chat.sql
                </code>{" "}
                inside your Supabase SQL Editor to enable live chat tables.
              </p>
            )}
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 ${
                isArtistToArtist
                  ? "bg-indigo-100 text-indigo-600"
                  : "bg-purple-100 text-purple-600"
              }`}
            >
              {isArtistToArtist ? (
                <Palette size={22} />
              ) : (
                <MessageSquare size={22} />
              )}
            </div>
            <h4 className="font-bold text-slate-800 text-sm">
              {isArtistToArtist
                ? `Connect with fellow artist ${otherParty.name}`
                : `Start a conversation with ${otherParty.name}`}
            </h4>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              {isArtistToArtist
                ? "Discuss collaborations, techniques, workshops, or exhibitions directly."
                : "Ask about availability, framing, workshops, custom commissions, or shipping directly."}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_auth_id === currentUser.authId;
            const dateLabel = formatMessageDateLabel(msg.created_at);
            const showDateDivider = dateLabel !== lastDateLabel;
            lastDateLabel = dateLabel;

            return (
              <React.Fragment key={msg.id}>
                {showDateDivider && (
                  <div className="flex items-center justify-center my-2">
                    <span className="px-3 py-0.5 rounded-full bg-slate-200/80 text-slate-600 text-[10px] font-semibold uppercase tracking-wide">
                      {dateLabel}
                    </span>
                  </div>
                )}

                <div
                  className={`group flex flex-col ${isMine ? "items-end" : "items-start"}`}
                >
                  {msg.artwork && (
                    <Link
                      href={`/artworks/${msg.artwork.art_id}`}
                      className={`mb-1 max-w-[82%] flex items-center gap-2.5 p-2 rounded-xl border bg-white hover:border-purple-300 transition shadow-2xs ${
                        isMine ? "border-purple-200" : "border-slate-200"
                      }`}
                    >
                      {msg.artwork.image_path && (
                        <img
                          src={msg.artwork.image_path}
                          alt={msg.artwork.title}
                          className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-100"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-purple-600">
                          Artwork Inquiry
                        </p>
                        <p className="text-xs font-bold text-slate-800 truncate">
                          {msg.artwork.title}
                        </p>
                        {msg.artwork.price != null && (
                          <p className="text-[11px] font-semibold text-slate-500">
                            {Number(msg.artwork.price).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                            })}{" "}
                            LKR
                          </p>
                        )}
                      </div>
                    </Link>
                  )}

                  {msg.workshop && (
                    <Link
                      href={`/workshops/${msg.workshop.workshop_id}`}
                      className={`mb-1 max-w-[82%] flex items-center gap-2.5 p-2 rounded-xl border bg-white hover:border-indigo-300 transition shadow-2xs ${
                        isMine ? "border-indigo-200" : "border-slate-200"
                      }`}
                    >
                      {msg.workshop.image_url && (
                        <img
                          src={msg.workshop.image_url}
                          alt={msg.workshop.title}
                          className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-100"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                          Workshop Inquiry
                        </p>
                        <p className="text-xs font-bold text-slate-800 truncate">
                          {msg.workshop.title}
                        </p>
                        {msg.workshop.date && (
                          <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                            <Calendar size={10} />
                            {new Date(msg.workshop.date).toLocaleDateString(
                              "en-US",
                              { month: "short", day: "numeric", year: "numeric" }
                            )}
                          </p>
                        )}
                      </div>
                    </Link>
                  )}

                  <div
                    className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words shadow-2xs ${
                      isMine
                        ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-br-sm"
                        : "bg-white text-slate-800 border border-slate-200 rounded-bl-sm"
                    }`}
                  >
                    {msg.content}
                  </div>

                  <div
                    className={`flex items-center gap-1.5 mt-1 px-1 text-[10px] text-slate-400 ${
                      isMine ? "justify-end" : "justify-start"
                    }`}
                  >
                    {isMine &&
                      (confirmDeleteId === msg.id ? (
                        <span className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 text-red-700 px-2 py-0.5 rounded-full">
                          <span>Delete?</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(msg.id)}
                            disabled={deletingId === msg.id}
                            className="font-bold text-red-700 hover:text-red-900 cursor-pointer disabled:opacity-50 inline-flex items-center gap-0.5"
                          >
                            {deletingId === msg.id ? (
                              <Loader2 size={10} className="animate-spin" />
                            ) : (
                              "Yes"
                            )}
                          </button>
                          <span className="text-red-300">|</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={deletingId === msg.id}
                            className="font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(msg.id)}
                          aria-label="Delete message"
                          title="Delete message"
                          className="p-0.5 rounded text-slate-400 hover:text-red-600 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 transition cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      ))}
                    <span>{formatMessageTime(msg.created_at)}</span>
                    {isMine &&
                      (msg.is_read ? (
                        <CheckCheck size={12} className="text-blue-500" />
                      ) : (
                        <Check size={12} className="text-slate-400" />
                      ))}
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Artwork attachment preview chip before sending */}
      {showArtworkRef && artworkContext && (
        <div className="px-4 py-2 bg-purple-50/80 border-t border-purple-100 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {artworkContext.image_path && (
              <img
                src={artworkContext.image_path}
                alt={artworkContext.title}
                className="w-8 h-8 rounded-md object-cover shrink-0 border border-purple-200"
              />
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-purple-600">
                Attaching Artwork Context
              </p>
              <p className="text-xs font-semibold text-slate-800 truncate">
                {artworkContext.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setDismissedArtworkId(artworkContext?.art_id ?? null)
            }
            aria-label="Remove artwork attachment"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-purple-100 transition cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Workshop attachment preview chip before sending */}
      {showWorkshopRef && workshopContext && (
        <div className="px-4 py-2 bg-indigo-50/80 border-t border-indigo-100 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {workshopContext.image_url && (
              <img
                src={workshopContext.image_url}
                alt={workshopContext.title}
                className="w-8 h-8 rounded-md object-cover shrink-0 border border-indigo-200"
              />
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Attaching Workshop Context
              </p>
              <p className="text-xs font-semibold text-slate-800 truncate">
                {workshopContext.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setDismissedWorkshopId(workshopContext?.workshop_id ?? null)
            }
            aria-label="Remove workshop attachment"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-indigo-100 transition cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Message composer */}
      <form
        onSubmit={handleSend}
        className="p-3 border-t border-slate-200 bg-white shrink-0"
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder={
              isArtistToArtist
                ? `Message fellow artist ${otherParty.name}...`
                : `Write a message to ${otherParty.name}...`
            }
            disabled={isSending || isLoading || Boolean(error)}
            className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-purple-500 focus:bg-white transition max-h-28 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isSending || isLoading || Boolean(error)}
            className="h-10 w-10 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white flex items-center justify-center shrink-0 transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            aria-label="Send message"
          >
            {isSending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Send size={16} />
            )}
          </button>
        </div>
        <p className="text-[10px] text-slate-400 mt-1.5 px-1">
          Press Enter to send &middot; Shift + Enter for a new line
        </p>
      </form>
    </div>
  );
}
