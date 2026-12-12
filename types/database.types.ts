export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Insert, Update = Partial<Row>> = {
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
        {
          achievement_pk: number;
          id: string;
          title: Json;
          description: Json;
          icon: string;
          xp_reward: number;
          sort_order: number;
          is_active: boolean;
          created_at: string;
        },
        {
          achievement_pk?: never;
          id: string;
          title: Json;
          description?: Json;
          icon: string;
          xp_reward?: number;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
        }
      >;
      calendar_events: Table<
        {
          event_id: number;
          title: string;
          description: string | null;
          start_time: string;
          end_time: string | null;
          location: string | null;
          is_all_day: boolean;
          category: string;
          created_at: string;
        },
        {
          event_id?: never;
          title: string;
          description?: string | null;
          start_time: string;
          end_time?: string | null;
          location?: string | null;
          is_all_day?: boolean;
          category?: string;
          created_at?: string;
        }
      >;
      player_achievements: Table<
        { id: number; player_id: string; achievement_id: string; unlocked_at: string },
        { id?: never; player_id: string; achievement_id: string; unlocked_at?: string }
      >;
      profiles: Table<
        {
          profile_id: number;
          id: string;
          display_name: string | null;
          created_at: string;
          leaderboard_opt_in: boolean;
        },
        {
          profile_id?: never;
          id: string;
          display_name?: string | null;
          created_at?: string;
          leaderboard_opt_in?: boolean;
        }
      >;
      quest_completions: Table<
        { id: number; player_id: string; quest_id: string; xp_awarded: number; completed_at: string },
        { id?: never; player_id: string; quest_id: string; xp_awarded: number; completed_at?: string }
      >;
      quests: Table<
        {
          quest_pk: number;
          id: string;
          title: Json;
          description: Json | null;
          phase: number;
          location: Json | null;
          latitude: number | null;
          longitude: number | null;
          radius_meters: number;
          xp_reward: number;
          is_active: boolean;
          created_at: string;
          qr_code_id: string | null;
          gps_required: boolean;
        },
        {
          quest_pk?: never;
          id: string;
          title: Json;
          description?: Json | null;
          phase: number;
          location?: Json | null;
          latitude?: number | null;
          longitude?: number | null;
          radius_meters?: number;
          xp_reward?: number;
          is_active?: boolean;
          created_at?: string;
          qr_code_id?: string | null;
          gps_required?: boolean;
        }
      >;
      quest_step_stats: Table<
        {
          id: number;
          user_id: string;
          steps_by_phase: Json;
          distance_meters_by_phase: Json;
          calories_by_phase: Json;
          total_steps: number;
          total_distance_meters: number;
          total_calories: number;
          bonus_xp: number;
          weight_kg: number;
          height_cm: number | null;
          updated_at: string;
        },
        {
          id?: never;
          user_id: string;
          steps_by_phase: Json;
          distance_meters_by_phase: Json;
          calories_by_phase: Json;
          total_steps?: number;
          total_distance_meters?: number;
          total_calories?: number;
          bonus_xp?: number;
          weight_kg?: number;
          height_cm?: number | null;
          updated_at?: string;
        }
      >;
      user_roles: Table<
        { id: number; user_id: string; role: string; created_at: string },
        { id?: never; user_id: string; role: string; created_at?: string }
      >;
      verification_attempts: Table<
        {
          id: number;
          player_id: string | null;
          quest_id: string | null;
          method: string;
          succeeded: boolean;
          failure_reason: string | null;
          distance_meters: number | null;
          created_at: string;
        },
        {
          id?: never;
          player_id?: string | null;
          quest_id?: string | null;
          method: string;
          succeeded: boolean;
          failure_reason?: string | null;
          distance_meters?: number | null;
          created_at?: string;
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
      wallet_connections: Table<
        { id: number; user_id: string; public_key: string; network: string; linked_at: string },
        { id?: never; user_id: string; public_key: string; network?: string; linked_at?: string }
      >;
      wallet_transactions: Table<
        {
          id: number;
          signature: string;
          user_id: string;
          public_key: string;
          network: string;
          transaction_type: string;
          metadata: Json;
          recorded_at: string;
        },
        {
          id?: never;
          signature: string;
          user_id: string;
          public_key: string;
          network: string;
          transaction_type: string;
          metadata?: Json;
          recorded_at?: string;
        }
      >;
    };
    Views: Record<never, never>;
    Functions: {
      complete_tuzla_quest: {
        Args: { p_quest_id: string; p_qr_payload: string; p_lat?: number | null; p_lon?: number | null };
        Returns: Json;
      };
      get_tuzla_leaderboard: {
        Args: Record<never, never>;
        Returns: { display_name: string | null; total_xp: number; achievements_unlocked: number }[];
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
