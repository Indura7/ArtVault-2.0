"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, Loader2, AlertCircle, X } from "lucide-react";
import ChatWindow from "@/components/modules/chat/chat-window";
import {
  getCurrentChatUser,
  getOrCreateArtistConversation,
  getOrCreateConversation,
  isMissingChatTableError,
} from "@/lib/chat";
import type {
  ChatArtworkContext,
  ChatWorkshopContext,
  ConversationType,
  CurrentChatUser,
} from "@/types/chat";

interface MessageArtistButtonProps {
  artistId: number;
  artistName: string;
  artistAvatarUrl?: string | null;
  artwork?: ChatArtworkContext | null;
  workshop?: ChatWorkshopContext | null;
  label?: string;
  variant?: "primary" | "outline";
  className?: string;
}

export default function MessageArtistButton({
  artistId,
  artistName,
  artistAvatarUrl = null,
  artwork = null,
  workshop = null,
  label = "Message Artist",
  variant = "outline",
  className = "",
}: MessageArtistButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [currentUser, setCurrentUser] = useState<CurrentChatUser | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationType, setConversationType] =
    useState<ConversationType>("customer_artist");
  const [error, setError] = useState<string | null>(null);

  // Close drawer with Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const handleOpenChat = async () => {
    if (isPreparing || !artistId) return;
    setIsPreparing(true);
    setError(null);

    try {
      const chatUser = await getCurrentChatUser();

      if (!chatUser) {
        router.push("/auth/login");
        return;
      }

      // If viewing your own artwork/workshop/profile, go straight to inbox
      if (chatUser.role === "artist" && chatUser.profileId === Number(artistId)) {
        router.push("/messages");
        return;
      }

      setCurrentUser(chatUser);

      if (chatUser.role === "artist") {
        // Artist-to-artist conversation
        const { conversationId: convId, error: convError } =
          await getOrCreateArtistConversation({
            currentArtistId: chatUser.profileId,
            targetArtistId: Number(artistId),
            artworkId: artwork?.art_id ?? null,
            workshopId: workshop?.workshop_id ?? null,
          });

        if (convError || !convId) {
          setError(convError || "Unable to start artist conversation.");
          setIsOpen(true);
          return;
        }

        setConversationType("artist_artist");
        setConversationId(convId);
        setIsOpen(true);
      } else {
        // Customer-to-artist conversation
        const { conversationId: convId, error: convError } =
          await getOrCreateConversation({
            customerId: chatUser.profileId,
            artistId: Number(artistId),
            artworkId: artwork?.art_id ?? null,
            workshopId: workshop?.workshop_id ?? null,
          });

        if (convError || !convId) {
          setError(convError || "Unable to start chat conversation.");
          setIsOpen(true);
          return;
        }

        setConversationType("customer_artist");
        setConversationId(convId);
        setIsOpen(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open chat.");
      setIsOpen(true);
    } finally {
      setIsPreparing(false);
    }
  };

  const baseStyles =
    "py-3.5 px-5 rounded-xl font-bold transition-all duration-200 flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer shadow-sm disabled:opacity-60 disabled:cursor-not-allowed";

  const variantStyles =
    variant === "primary"
      ? "bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white"
      : "bg-white border border-blue-200 text-blue-600 hover:bg-blue-50 hover:border-blue-300";

  return (
    <>
      <button
        type="button"
        onClick={handleOpenChat}
        disabled={isPreparing}
        className={`${baseStyles} ${variantStyles} ${className}`}
      >
        {isPreparing ? (
          <Loader2 size={17} className="animate-spin" />
        ) : (
          <MessageCircle size={17} />
        )}
        <span>{isPreparing ? "Opening..." : label}</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-end bg-slate-900/40 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setIsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Chat with ${artistName}`}
        >
          <div
            className="w-full sm:w-[420px] h-[85vh] sm:h-[620px] bg-white sm:rounded-2xl rounded-t-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {error || !currentUser || !conversationId ? (
              <div className="flex flex-col h-full">
                <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200">
                  <h3 className="font-bold text-sm text-slate-900">
                    Chat with {artistName}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition cursor-pointer"
                    aria-label="Close chat"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="p-6 flex-1 flex items-center justify-center">
                  <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-2 max-w-sm">
                    <div className="flex items-center gap-2 font-bold">
                      <AlertCircle size={16} />
                      <span>Could not start conversation</span>
                    </div>
                    <p>{error || "Please make sure you are signed in."}</p>
                    {isMissingChatTableError(error) && (
                      <p className="text-red-600/90">
                        Apply{" "}
                        <code className="bg-red-100 px-1 py-0.5 rounded">
                          supabase/migrations/20261225_live_chat.sql
                        </code>{" "}
                        in Supabase SQL Editor first.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <ChatWindow
                conversationId={conversationId}
                conversationType={conversationType}
                currentUser={currentUser}
                otherParty={{
                  id: Number(artistId),
                  role: "artist",
                  name: artistName,
                  avatarUrl: artistAvatarUrl,
                }}
                artworkContext={artwork}
                workshopContext={workshop}
                showOpenInboxLink
                onClose={() => setIsOpen(false)}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}
