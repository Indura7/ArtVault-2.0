import { supabase } from "@/lib/supabase";
import type {
  ChatArtworkContext,
  ChatMessage,
  ChatRole,
  ChatWorkshopContext,
  ConversationSummary,
  ConversationType,
  CurrentChatUser,
} from "@/types/chat";

function buildFullName(
  first?: string | null,
  last?: string | null,
  fallback = "User"
): string {
  const combined = `${first || ""} ${last || ""}`.trim();
  return combined || fallback;
}

function unwrapRelation<T>(value: unknown): T | null {
  if (!value) return null;
  const item = Array.isArray(value) ? value[0] : value;
  return (item as T) ?? null;
}

function normalizeArtwork(raw: unknown): ChatArtworkContext | null {
  const obj = unwrapRelation<Record<string, unknown>>(raw);
  if (!obj || obj.art_id == null) return null;
  return {
    art_id: Number(obj.art_id),
    title: String(obj.title || "Untitled Artwork"),
    price: obj.price != null ? Number(obj.price) : null,
    image_path: obj.image_path ? String(obj.image_path) : null,
  };
}

function normalizeWorkshop(raw: unknown): ChatWorkshopContext | null {
  const obj = unwrapRelation<Record<string, unknown>>(raw);
  if (!obj || obj.workshop_id == null) return null;
  return {
    workshop_id: Number(obj.workshop_id),
    title: String(obj.title || "Workshop"),
    date: obj.date ? String(obj.date) : null,
    price: obj.price != null ? Number(obj.price) : null,
    image_url: obj.image_url ? String(obj.image_url) : null,
  };
}

export function isMissingChatTableError(message?: string | null): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("does not exist") ||
    lower.includes("could not find the table") ||
    lower.includes("schema cache")
  );
}

/**
 * Resolves the currently signed-in Supabase user into either an Artist or Customer chat profile.
 * Returns null if not signed in or if no linked profile exists.
 */
export async function getCurrentChatUser(): Promise<CurrentChatUser | null> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  // 1. Check artist table first
  const { data: artist } = await supabase
    .from("artist")
    .select("artist_id, first_name, last_name, avatar_url")
    .eq("auth_id", user.id)
    .maybeSingle();

  if (artist) {
    return {
      authId: user.id,
      role: "artist",
      profileId: Number(artist.artist_id),
      displayName: buildFullName(artist.first_name, artist.last_name, "Artist"),
      avatarUrl: artist.avatar_url || null,
    };
  }

  // 2. Check customer table by auth_id
  let { data: customer } = await supabase
    .from("customer")
    .select("customer_id, first_name, last_name, profile_image")
    .eq("auth_id", user.id)
    .maybeSingle();

  // Fallback by email to match existing wishlist/dashboard behavior
  if (!customer && user.email) {
    const { data: byEmail } = await supabase
      .from("customer")
      .select("customer_id, first_name, last_name, profile_image")
      .eq("email", user.email)
      .limit(1);

    if (byEmail && byEmail.length > 0) {
      customer = byEmail[0];
      await supabase
        .from("customer")
        .update({ auth_id: user.id })
        .eq("customer_id", customer.customer_id);
    }
  }

  if (customer) {
    return {
      authId: user.id,
      role: "customer",
      profileId: Number(customer.customer_id),
      displayName: buildFullName(customer.first_name, customer.last_name, "Customer"),
      avatarUrl: customer.profile_image || null,
    };
  }

  return null;
}

/**
 * Finds the existing conversation between a customer and an artist, or creates one.
 */
export async function getOrCreateConversation(params: {
  customerId: number;
  artistId: number;
  artworkId?: number | null;
  workshopId?: number | null;
}): Promise<{ conversationId: string | null; error: string | null }> {
  const { customerId, artistId, artworkId, workshopId } = params;

  const { data: existing, error: fetchError } = await supabase
    .from("conversations")
    .select("id, artwork_id, workshop_id")
    .eq("conversation_type", "customer_artist")
    .eq("customer_id", customerId)
    .eq("artist_id", artistId)
    .maybeSingle();

  if (fetchError) {
    return { conversationId: null, error: fetchError.message };
  }

  if (existing) {
    const updates: Record<string, unknown> = {};
    if (artworkId && existing.artwork_id !== artworkId) updates.artwork_id = artworkId;
    if (workshopId && existing.workshop_id !== workshopId) updates.workshop_id = workshopId;
    if (Object.keys(updates).length > 0) {
      updates.updated_at = new Date().toISOString();
      await supabase.from("conversations").update(updates).eq("id", existing.id);
    }
    return { conversationId: existing.id, error: null };
  }

  const { data: created, error: insertError } = await supabase
    .from("conversations")
    .insert({
      conversation_type: "customer_artist",
      customer_id: customerId,
      initiator_artist_id: null,
      artist_id: artistId,
      artwork_id: artworkId ?? null,
      workshop_id: workshopId ?? null,
    })
    .select("id")
    .single();

  if (insertError) {
    const { data: retry } = await supabase
      .from("conversations")
      .select("id")
      .eq("conversation_type", "customer_artist")
      .eq("customer_id", customerId)
      .eq("artist_id", artistId)
      .maybeSingle();

    if (retry) {
      return { conversationId: retry.id, error: null };
    }
    return { conversationId: null, error: insertError.message };
  }

  return { conversationId: created.id, error: null };
}

/**
 * Finds or creates a canonical artist-to-artist conversation.
 * Always stores the smaller ID in initiator_artist_id and the larger in artist_id
 * so both artists share one unified thread regardless of who initiated it.
 */
export async function getOrCreateArtistConversation(params: {
  currentArtistId: number;
  targetArtistId: number;
  artworkId?: number | null;
  workshopId?: number | null;
}): Promise<{ conversationId: string | null; error: string | null }> {
  const { currentArtistId, targetArtistId, artworkId, workshopId } = params;

  if (currentArtistId === targetArtistId) {
    return { conversationId: null, error: "You cannot start a chat with yourself." };
  }

  const lowId = Math.min(currentArtistId, targetArtistId);
  const highId = Math.max(currentArtistId, targetArtistId);

  const { data: existing, error: fetchError } = await supabase
    .from("conversations")
    .select("id, artwork_id, workshop_id")
    .eq("conversation_type", "artist_artist")
    .eq("initiator_artist_id", lowId)
    .eq("artist_id", highId)
    .maybeSingle();

  if (fetchError) {
    return { conversationId: null, error: fetchError.message };
  }

  if (existing) {
    const updates: Record<string, unknown> = {};
    if (artworkId && existing.artwork_id !== artworkId) updates.artwork_id = artworkId;
    if (workshopId && existing.workshop_id !== workshopId) updates.workshop_id = workshopId;
    if (Object.keys(updates).length > 0) {
      updates.updated_at = new Date().toISOString();
      await supabase.from("conversations").update(updates).eq("id", existing.id);
    }
    return { conversationId: existing.id, error: null };
  }

  const { data: created, error: insertError } = await supabase
    .from("conversations")
    .insert({
      conversation_type: "artist_artist",
      customer_id: null,
      initiator_artist_id: lowId,
      artist_id: highId,
      artwork_id: artworkId ?? null,
      workshop_id: workshopId ?? null,
    })
    .select("id")
    .single();

  if (insertError) {
    const { data: retry } = await supabase
      .from("conversations")
      .select("id")
      .eq("conversation_type", "artist_artist")
      .eq("initiator_artist_id", lowId)
      .eq("artist_id", highId)
      .maybeSingle();

    if (retry) {
      return { conversationId: retry.id, error: null };
    }
    return { conversationId: null, error: insertError.message };
  }

  return { conversationId: created.id, error: null };
}

/**
 * Fetches all conversations (customer-artist and artist-artist) for the signed-in user.
 */
export async function fetchConversations(
  currentUser: CurrentChatUser
): Promise<{ data: ConversationSummary[]; error: string | null }> {
  let query = supabase
    .from("conversations")
    .select(`
      id,
      conversation_type,
      customer_id,
      initiator_artist_id,
      artist_id,
      artwork_id,
      workshop_id,
      last_message_text,
      last_message_at,
      created_at,
      updated_at,
      customer:customer (
        customer_id,
        first_name,
        last_name,
        profile_image
      ),
      artist:artist!conversations_artist_id_fkey (
        artist_id,
        first_name,
        last_name,
        avatar_url
      ),
      initiator_artist:artist!conversations_initiator_artist_id_fkey (
        artist_id,
        first_name,
        last_name,
        avatar_url
      ),
      artwork:artwork (
        art_id,
        title,
        price,
        image_path
      ),
      workshop:workshop (
        workshop_id,
        title,
        date,
        image_url
      )
    `);

  if (currentUser.role === "artist") {
    query = query.or(
      `artist_id.eq.${currentUser.profileId},initiator_artist_id.eq.${currentUser.profileId}`
    );
  } else {
    query = query.eq("customer_id", currentUser.profileId);
  }

  const { data: rows, error } = await query.order("last_message_at", {
    ascending: false,
  });

  if (error) {
    return { data: [], error: error.message };
  }

  const rawRows = (rows || []) as Array<Record<string, unknown>>;
  const conversationIds = rawRows.map((r) => String(r.id));

  // Fetch unread message counts in one query
  const unreadByConv = new Map<string, number>();
  if (conversationIds.length > 0) {
    const { data: unreadRows } = await supabase
      .from("messages")
      .select("conversation_id")
      .in("conversation_id", conversationIds)
      .eq("is_read", false)
      .neq("sender_auth_id", currentUser.authId);

    for (const row of unreadRows || []) {
      const convId = String(row.conversation_id);
      unreadByConv.set(convId, (unreadByConv.get(convId) || 0) + 1);
    }
  }

  const summaries: ConversationSummary[] = rawRows.map((row) => {
    const convType = (row.conversation_type || "customer_artist") as ConversationType;
    const artistObj = unwrapRelation<{
      artist_id?: number;
      first_name?: string;
      last_name?: string;
      avatar_url?: string;
    }>(row.artist);
    const initiatorArtistObj = unwrapRelation<{
      artist_id?: number;
      first_name?: string;
      last_name?: string;
      avatar_url?: string;
    }>(row.initiator_artist);
    const customerObj = unwrapRelation<{
      customer_id?: number;
      first_name?: string;
      last_name?: string;
      profile_image?: string;
    }>(row.customer);

    let otherParty;
    if (convType === "artist_artist") {
      const targetObj =
        Number(row.artist_id) === currentUser.profileId
          ? initiatorArtistObj
          : artistObj;
      const targetId =
        Number(row.artist_id) === currentUser.profileId
          ? Number(row.initiator_artist_id)
          : Number(row.artist_id);
      otherParty = {
        id: Number(targetObj?.artist_id ?? targetId),
        role: "artist" as ChatRole,
        name: buildFullName(targetObj?.first_name, targetObj?.last_name, "Artist"),
        avatarUrl: targetObj?.avatar_url || null,
      };
    } else if (currentUser.role === "customer") {
      otherParty = {
        id: Number(artistObj?.artist_id ?? row.artist_id),
        role: "artist" as ChatRole,
        name: buildFullName(artistObj?.first_name, artistObj?.last_name, "Artist"),
        avatarUrl: artistObj?.avatar_url || null,
      };
    } else {
      otherParty = {
        id: Number(customerObj?.customer_id ?? row.customer_id),
        role: "customer" as ChatRole,
        name: buildFullName(
          customerObj?.first_name,
          customerObj?.last_name,
          "Customer"
        ),
        avatarUrl: customerObj?.profile_image || null,
      };
    }

    return {
      id: String(row.id),
      conversation_type: convType,
      customer_id: row.customer_id != null ? Number(row.customer_id) : null,
      initiator_artist_id:
        row.initiator_artist_id != null ? Number(row.initiator_artist_id) : null,
      artist_id: Number(row.artist_id),
      artwork_id: row.artwork_id != null ? Number(row.artwork_id) : null,
      workshop_id: row.workshop_id != null ? Number(row.workshop_id) : null,
      last_message_text: row.last_message_text ? String(row.last_message_text) : null,
      last_message_at: String(row.last_message_at),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      otherParty,
      artwork: normalizeArtwork(row.artwork),
      workshop: normalizeWorkshop(row.workshop),
      unreadCount: unreadByConv.get(String(row.id)) || 0,
    };
  });

  return { data: summaries, error: null };
}

/**
 * Fetches all messages for a conversation in chronological order.
 */
export async function fetchMessages(
  conversationId: string
): Promise<{ data: ChatMessage[]; error: string | null }> {
  const { data, error } = await supabase
    .from("messages")
    .select(`
      id,
      conversation_id,
      sender_auth_id,
      sender_role,
      content,
      artwork_id,
      workshop_id,
      is_read,
      read_at,
      created_at,
      artwork:artwork (
        art_id,
        title,
        price,
        image_path
      ),
      workshop:workshop (
        workshop_id,
        title,
        date,
        image_url
      )
    `)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (error) {
    return { data: [], error: error.message };
  }

  const normalized: ChatMessage[] = ((data || []) as Array<Record<string, unknown>>).map(
    (row) => ({
      id: String(row.id),
      conversation_id: String(row.conversation_id),
      sender_auth_id: String(row.sender_auth_id),
      sender_role: row.sender_role as ChatRole,
      content: String(row.content),
      artwork_id: row.artwork_id != null ? Number(row.artwork_id) : null,
      workshop_id: row.workshop_id != null ? Number(row.workshop_id) : null,
      is_read: Boolean(row.is_read),
      read_at: row.read_at ? String(row.read_at) : null,
      created_at: String(row.created_at),
      artwork: normalizeArtwork(row.artwork),
      workshop: normalizeWorkshop(row.workshop),
    })
  );

  return { data: normalized, error: null };
}

/**
 * Inserts a new message into a conversation.
 */
export async function sendMessage(params: {
  conversationId: string;
  senderAuthId: string;
  senderRole: ChatRole;
  content: string;
  artworkId?: number | null;
  workshopId?: number | null;
}): Promise<{ data: ChatMessage | null; error: string | null }> {
  const trimmed = params.content.trim();
  if (!trimmed) {
    return { data: null, error: "Message cannot be empty." };
  }

  const { data, error } = await supabase
    .from("messages")
    .insert({
      conversation_id: params.conversationId,
      sender_auth_id: params.senderAuthId,
      sender_role: params.senderRole,
      content: trimmed,
      artwork_id: params.artworkId ?? null,
      workshop_id: params.workshopId ?? null,
    })
    .select(`
      id,
      conversation_id,
      sender_auth_id,
      sender_role,
      content,
      artwork_id,
      workshop_id,
      is_read,
      read_at,
      created_at,
      artwork:artwork (
        art_id,
        title,
        price,
        image_path
      ),
      workshop:workshop (
        workshop_id,
        title,
        date,
        image_url
      )
    `)
    .single();

  if (error || !data) {
    return { data: null, error: error?.message || "Failed to send message." };
  }

  const row = data as Record<string, unknown>;
  return {
    data: {
      id: String(row.id),
      conversation_id: String(row.conversation_id),
      sender_auth_id: String(row.sender_auth_id),
      sender_role: row.sender_role as ChatRole,
      content: String(row.content),
      artwork_id: row.artwork_id != null ? Number(row.artwork_id) : null,
      workshop_id: row.workshop_id != null ? Number(row.workshop_id) : null,
      is_read: Boolean(row.is_read),
      read_at: row.read_at ? String(row.read_at) : null,
      created_at: String(row.created_at),
      artwork: normalizeArtwork(row.artwork),
      workshop: normalizeWorkshop(row.workshop),
    },
    error: null,
  };
}

/**
 * Deletes a message sent by the current user.
 * Protected by RLS so only the original sender can delete their message.
 */
export async function deleteMessage(
  messageId: string
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from("messages")
    .delete()
    .eq("id", messageId)
    .select("id");

  if (error) {
    return { error: error.message };
  }

  if (!data || data.length === 0) {
    return {
      error:
        "Message could not be deleted. Confirm the sender DELETE policy is applied in Supabase.",
    };
  }

  return { error: null };
}

/**
 * Marks all unread messages sent by the other participant as read.
 */
export async function markConversationAsRead(
  conversationId: string,
  currentAuthId: string
): Promise<void> {
  await supabase
    .from("messages")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .eq("is_read", false)
    .neq("sender_auth_id", currentAuthId);
}

/**
 * Counts unread messages across all conversations for the signed-in user.
 */
export async function getTotalUnreadCount(
  currentUser: CurrentChatUser
): Promise<number> {
  let query = supabase.from("conversations").select("id");
  if (currentUser.role === "artist") {
    query = query.or(
      `artist_id.eq.${currentUser.profileId},initiator_artist_id.eq.${currentUser.profileId}`
    );
  } else {
    query = query.eq("customer_id", currentUser.profileId);
  }

  const { data: convs, error } = await query;
  if (error || !convs || convs.length === 0) return 0;

  const ids = convs.map((c) => c.id);
  const { count } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .in("conversation_id", ids)
    .eq("is_read", false)
    .neq("sender_auth_id", currentUser.authId);

  return count || 0;
}

export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatMessageDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  if (isToday) return "Today";

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";

  return date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return "now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d`;

  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}
