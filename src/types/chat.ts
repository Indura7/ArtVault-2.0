export type ChatRole = "customer" | "artist";
export type ConversationType = "customer_artist" | "artist_artist";

export interface CurrentChatUser {
  authId: string;
  role: ChatRole;
  profileId: number;
  displayName: string;
  avatarUrl: string | null;
}

export interface ChatArtworkContext {
  art_id: number;
  title: string;
  price?: number | null;
  image_path?: string | null;
}

export interface ChatWorkshopContext {
  workshop_id: number;
  title: string;
  date?: string | null;
  price?: number | null;
  image_url?: string | null;
}

export interface ChatParticipant {
  id: number;
  role: ChatRole;
  name: string;
  avatarUrl: string | null;
}

export interface ConversationSummary {
  id: string;
  conversation_type: ConversationType;
  customer_id: number | null;
  initiator_artist_id: number | null;
  artist_id: number;
  artwork_id: number | null;
  workshop_id: number | null;
  last_message_text: string | null;
  last_message_at: string;
  created_at: string;
  updated_at: string;
  otherParty: ChatParticipant;
  artwork: ChatArtworkContext | null;
  workshop: ChatWorkshopContext | null;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_auth_id: string;
  sender_role: ChatRole;
  content: string;
  artwork_id: number | null;
  workshop_id: number | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  artwork?: ChatArtworkContext | null;
  workshop?: ChatWorkshopContext | null;
}
