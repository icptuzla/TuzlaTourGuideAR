export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  __InternalSupabase: { PostgrestVersion: '17.1' };
  public: {
    Tables: {
      achievements: Table<
        { id: string; title: Json; description: Json; icon: string; sort_order: number; is_active: boolean },
        { id: string; title: Json; description: Json; icon?: string; sort_order?: number; is_active?: boolean }
      >;
      player_achievements: Table<
        { user_id: string; achievement_id: string; unlocked_at: string },
        { user_id: string; achievement_id: string; unlocked_at?: string }
      >;
      profiles: Table<
        { id: string; display_name: string | null; created_at: string },
        { id: string; display_name?: string | null; created_at?: string }
      >;
      quest_completions: Table<
        { id: string; user_id: string; quest_id: string; xp_awarded: number; completed_at: string },
        { id?: string; user_id: string; quest_id: string; xp_awarded: number; completed_at?: string }
      >;
      quests: Table<
        {
          id: string;
          title: Json;
          description: Json;
          phase: number;
          latitude: number;
          longitude: number;
          radius_meters: number;
          xp_reward: number;
          qr_code_hash: string;
          is_active: boolean;
          gps_required: boolean;
          created_at: string;
        },
        {
          id: string;
          title: Json;
          description?: Json;
          phase: number;
          latitude: number;
          longitude: number;
          radius_meters?: number;
          xp_reward?: number;
          qr_code_hash: string;
          is_active?: boolean;
          gps_required?: boolean;
          created_at?: string;
        }
      >;
      verification_attempts: Table<
        {
          id: number;
          user_id: string | null;
          quest_id: string | null;
          method: string;
          succeeded: boolean;
          failure_reason: string | null;
          distance_meters: number | null;
          created_at: string;
        },
        {
          id?: never;
          user_id?: string | null;
          quest_id?: string | null;
          method: string;
          succeeded: boolean;
          failure_reason?: string | null;
          distance_meters?: number | null;
          created_at?: string;
        }
      >;
      wallet_connections: Table<
        { user_id: string; public_key: string; network: string; linked_at: string },
        { user_id: string; public_key: string; network: string; linked_at?: string }
      >;
      wallet_transactions: Table<
        {
          signature: string;
          user_id: string;
          public_key: string;
          network: string;
          transaction_type: string;
          metadata: Json;
          recorded_at: string;
        },
        {
          signature: string;
          user_id: string;
          public_key: string;
          network: string;
          transaction_type: string;
          metadata?: Json;
          recorded_at?: string;
        }
      >;
      xp_transactions: Table<
        {
          id: number;
          user_id: string;
          amount: number;
          reason: string;
          quest_id: string | null;
          phase: number | null;
          idempotency_key: string;
          description: string | null;
          created_at: string;
        },
        {
          id?: never;
          user_id: string;
          amount: number;
          reason: string;
          quest_id?: string | null;
          phase?: number | null;
          idempotency_key: string;
          description?: string | null;
          created_at?: string;
        }
      >;
    };
    Views: Record<never, never>;
    Functions: {
      complete_tuzla_quest: {
        Args: { p_quest_id: string; p_qr_payload: string; p_lat?: number | null; p_lon?: number | null };
        Returns: Json;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
