export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          avatar_style: "sage" | "olive" | "clay" | "sky";
          has_completed_onboarding: boolean;
          is_demo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          avatar_style?: "sage" | "olive" | "clay" | "sky";
          has_completed_onboarding?: boolean;
          is_demo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          avatar_style?: "sage" | "olive" | "clay" | "sky";
          has_completed_onboarding?: boolean;
          is_demo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      dev_clock_overrides: {
        Row: {
          user_id: string;
          day_offset: number;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          day_offset: number;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          day_offset?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_preferences: {
        Row: {
          user_id: string;
          age_group:
            | "under_18"
            | "18_24"
            | "25_34"
            | "35_44"
            | "45_plus"
            | "prefer_not_to_say"
            | null;
          interests: (
            | "games"
            | "books"
            | "movies"
            | "music"
            | "sports"
            | "technology"
            | "nature"
            | "relationships"
            | "career"
            | "art"
          )[];
          occupation_status:
            | "student"
            | "employed"
            | "self_employed"
            | "between_jobs"
            | "other"
            | "prefer_not_to_say"
            | null;
          philosophy_level: "beginner" | "general" | "advanced" | null;
          conversation_tone: "friendly" | "calm" | "serious";
          question_difficulty: "beginner" | "normal" | "advanced";
          counterargument_strength: "gentle" | "balanced" | "challenging";
          conversation_length: "short" | "normal" | "deep";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          age_group?:
            | "under_18"
            | "18_24"
            | "25_34"
            | "35_44"
            | "45_plus"
            | "prefer_not_to_say"
            | null;
          interests?: (
            | "games"
            | "books"
            | "movies"
            | "music"
            | "sports"
            | "technology"
            | "nature"
            | "relationships"
            | "career"
            | "art"
          )[];
          occupation_status?:
            | "student"
            | "employed"
            | "self_employed"
            | "between_jobs"
            | "other"
            | "prefer_not_to_say"
            | null;
          philosophy_level?: "beginner" | "general" | "advanced" | null;
          conversation_tone?: "friendly" | "calm" | "serious";
          question_difficulty?: "beginner" | "normal" | "advanced";
          counterargument_strength?: "gentle" | "balanced" | "challenging";
          conversation_length?: "short" | "normal" | "deep";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          age_group?:
            | "under_18"
            | "18_24"
            | "25_34"
            | "35_44"
            | "45_plus"
            | "prefer_not_to_say"
            | null;
          interests?: (
            | "games"
            | "books"
            | "movies"
            | "music"
            | "sports"
            | "technology"
            | "nature"
            | "relationships"
            | "career"
            | "art"
          )[];
          occupation_status?:
            | "student"
            | "employed"
            | "self_employed"
            | "between_jobs"
            | "other"
            | "prefer_not_to_say"
            | null;
          philosophy_level?: "beginner" | "general" | "advanced" | null;
          conversation_tone?: "friendly" | "calm" | "serious";
          question_difficulty?: "beginner" | "normal" | "advanced";
          counterargument_strength?: "gentle" | "balanced" | "challenging";
          conversation_length?: "short" | "normal" | "deep";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      daily_questions: {
        Row: {
          id: string;
          title: string;
          scenario: string;
          question_text: string;
          is_test_question: boolean;
          publication_date: string;
          notification_text: string;
          philosophical_concepts: string[];
          counterexample: string | null;
          philosophical_perspectives: string[];
          reference_materials: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          scenario: string;
          question_text: string;
          is_test_question?: boolean;
          publication_date: string;
          notification_text: string;
          philosophical_concepts?: string[];
          counterexample?: string | null;
          philosophical_perspectives?: string[];
          reference_materials?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          scenario?: string;
          question_text?: string;
          is_test_question?: boolean;
          publication_date?: string;
          notification_text?: string;
          philosophical_concepts?: string[];
          counterexample?: string | null;
          philosophical_perspectives?: string[];
          reference_materials?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      question_options: {
        Row: {
          id: string;
          question_id: string;
          option_text: string;
          display_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          question_id: string;
          option_text: string;
          display_order: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          question_id?: string;
          option_text?: string;
          display_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      daily_statistics: {
        Row: {
          question_id: string;
          option_id: string;
          data_scope: "community" | "demo";
          response_count: number;
          respondent_count: number;
          response_percentage: number;
          updated_at: string;
        };
        Insert: {
          question_id: string;
          option_id: string;
          data_scope?: "community" | "demo";
          response_count?: number;
          respondent_count?: number;
          response_percentage?: number;
          updated_at?: string;
        };
        Update: {
          question_id?: string;
          option_id?: string;
          data_scope?: "community" | "demo";
          response_count?: number;
          respondent_count?: number;
          response_percentage?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      daily_statistics_runs: {
        Row: {
          question_id: string;
          data_scope: "community" | "demo";
          respondent_count: number;
          distribution_public: boolean;
          aggregated_at: string;
        };
        Insert: {
          question_id: string;
          data_scope: "community" | "demo";
          respondent_count?: number;
          distribution_public?: boolean;
          aggregated_at?: string;
        };
        Update: {
          question_id?: string;
          data_scope?: "community" | "demo";
          respondent_count?: number;
          distribution_public?: boolean;
          aggregated_at?: string;
        };
        Relationships: [];
      };
      discussion_sessions: {
        Row: {
          id: string;
          user_id: string;
          question_id: string;
          current_step: number;
          created_at: string;
          updated_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          question_id: string;
          current_step?: number;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          question_id?: string;
          current_step?: number;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      discussion_results: {
        Row: {
          id: string;
          discussion_session_id: string;
          user_id: string;
          question_id: string;
          initial_option_id: string | null;
          initial_reason: string | null;
          provisional_option_id: string | null;
          provisional_reason: string | null;
          provisional_completed_at: string | null;
          public_statement: string | null;
          public_reason: string | null;
          statistics_consent: boolean;
          publication_consent: boolean;
          reason_publication_consent: boolean;
          final_option_id: string | null;
          final_statement: string | null;
          perspective_question: string | null;
          reflection_note: string | null;
          reflection_draft: string | null;
          comparison_commonality: string | null;
          comparison_difference: string | null;
          related_perspectives: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          discussion_session_id: string;
          user_id: string;
          question_id: string;
          initial_option_id?: string | null;
          initial_reason?: string | null;
          provisional_option_id?: string | null;
          provisional_reason?: string | null;
          provisional_completed_at?: string | null;
          public_statement?: string | null;
          public_reason?: string | null;
          statistics_consent?: boolean;
          publication_consent?: boolean;
          reason_publication_consent?: boolean;
          final_option_id?: string | null;
          final_statement?: string | null;
          perspective_question?: string | null;
          reflection_note?: string | null;
          reflection_draft?: string | null;
          comparison_commonality?: string | null;
          comparison_difference?: string | null;
          related_perspectives?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          discussion_session_id?: string;
          user_id?: string;
          question_id?: string;
          initial_option_id?: string | null;
          initial_reason?: string | null;
          provisional_option_id?: string | null;
          provisional_reason?: string | null;
          provisional_completed_at?: string | null;
          public_statement?: string | null;
          public_reason?: string | null;
          statistics_consent?: boolean;
          publication_consent?: boolean;
          reason_publication_consent?: boolean;
          final_option_id?: string | null;
          final_statement?: string | null;
          perspective_question?: string | null;
          reflection_note?: string | null;
          reflection_draft?: string | null;
          comparison_commonality?: string | null;
          comparison_difference?: string | null;
          related_perspectives?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      eponymoi_posts: {
        Row: {
          id: string;
          question_id: string;
          source_result_id: string;
          option_id: string;
          keywords: string[];
          public_statement: string;
          public_reason: string | null;
          reason_publication_consent: boolean;
          published_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          question_id: string;
          source_result_id: string;
          option_id: string;
          keywords?: string[];
          public_statement: string;
          public_reason?: string | null;
          reason_publication_consent?: boolean;
          published_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          question_id?: string;
          source_result_id?: string;
          option_id?: string;
          keywords?: string[];
          public_statement?: string;
          public_reason?: string | null;
          reason_publication_consent?: boolean;
          published_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      agora_posts: {
        Row: {
          id: string;
          user_id: string;
          source_result_id: string;
          thought_brick_id: string;
          question_id: string;
          option_id: string;
          is_anonymous: boolean;
          author_name: string | null;
          is_demo: boolean;
          final_statement: string;
          share_reason: boolean;
          public_reason: string | null;
          published_at: string;
          is_hidden: boolean;
          hidden_at: string | null;
          hidden_by: string | null;
          reaction_count: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          source_result_id: string;
          thought_brick_id: string;
          question_id: string;
          option_id: string;
          is_anonymous?: boolean;
          author_name?: string | null;
          is_demo?: boolean;
          final_statement: string;
          share_reason?: boolean;
          public_reason?: string | null;
          published_at?: string;
          is_hidden?: boolean;
          hidden_at?: string | null;
          hidden_by?: string | null;
          reaction_count?: number;
        };
        Update: {
          id?: string;
          user_id?: string;
          source_result_id?: string;
          thought_brick_id?: string;
          question_id?: string;
          option_id?: string;
          is_anonymous?: boolean;
          author_name?: string | null;
          is_demo?: boolean;
          final_statement?: string;
          share_reason?: boolean;
          public_reason?: string | null;
          published_at?: string;
          is_hidden?: boolean;
          hidden_at?: string | null;
          hidden_by?: string | null;
          reaction_count?: number;
        };
        Relationships: [];
      };
      reactions: {
        Row: {
          post_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          post_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          post_id?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      friendships: {
        Row: {
          id: string;
          user_low: string;
          user_high: string;
          requester_id: string;
          addressee_id: string;
          status: "pending" | "accepted" | "rejected";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_low: string;
          user_high: string;
          requester_id: string;
          addressee_id: string;
          status?: "pending" | "accepted" | "rejected";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_low?: string;
          user_high?: string;
          requester_id?: string;
          addressee_id?: string;
          status?: "pending" | "accepted" | "rejected";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_blocks: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          created_at?: string;
        };
        Update: {
          blocker_id?: string;
          blocked_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      agora_post_reports: {
        Row: {
          id: string;
          post_id: string;
          reporter_id: string;
          reason:
            | "personal_information"
            | "harassment"
            | "hate_speech"
            | "spam"
            | "other";
          details: string | null;
          status: "open" | "reviewed" | "dismissed";
          created_at: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
        };
        Insert: {
          id?: string;
          post_id: string;
          reporter_id: string;
          reason:
            | "personal_information"
            | "harassment"
            | "hate_speech"
            | "spam"
            | "other";
          details?: string | null;
          status?: "open" | "reviewed" | "dismissed";
          created_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
        };
        Update: {
          id?: string;
          post_id?: string;
          reporter_id?: string;
          reason?:
            | "personal_information"
            | "harassment"
            | "hate_speech"
            | "spam"
            | "other";
          details?: string | null;
          status?: "open" | "reviewed" | "dismissed";
          created_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
        };
        Relationships: [];
      };
      perspective_selections: {
        Row: {
          discussion_session_id: string;
          question_id: string;
          selected_post_id: string | null;
          selection_mode: "community" | "reference";
          selected_at: string;
        };
        Insert: {
          discussion_session_id: string;
          question_id: string;
          selected_post_id?: string | null;
          selection_mode?: "community" | "reference";
          selected_at?: string;
        };
        Update: {
          discussion_session_id?: string;
          question_id?: string;
          selected_post_id?: string | null;
          selection_mode?: "community" | "reference";
          selected_at?: string;
        };
        Relationships: [];
      };
      onboarding_responses: {
        Row: {
          id: string;
          user_id: string;
          question_id: string;
          option_id: string;
          selected_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          question_id: string;
          option_id: string;
          selected_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          question_id?: string;
          option_id?: string;
          selected_at?: string;
        };
        Relationships: [];
      };
      thought_bricks: {
        Row: {
          id: string;
          user_id: string;
          discussion_result_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          discussion_result_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          discussion_result_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      chat_sessions: {
        Row: {
          id: string;
          user_id: string;
          discussion_session_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          discussion_session_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          discussion_session_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_sessions_discussion_session_id_fkey";
            columns: ["discussion_session_id"];
            isOneToOne: false;
            referencedRelation: "discussion_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          id: string;
          chat_session_id: string;
          role: "user" | "assistant";
          content: string;
          client_message_id: string | null;
          reply_to_message_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          chat_session_id: string;
          role: "user" | "assistant";
          content: string;
          client_message_id?: string | null;
          reply_to_message_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          chat_session_id?: string;
          role?: "user" | "assistant";
          content?: string;
          client_message_id?: string | null;
          reply_to_message_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_chat_session_id_fkey";
            columns: ["chat_session_id"];
            isOneToOne: false;
            referencedRelation: "chat_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_reply_to_message_id_chat_session_id_fkey";
            columns: ["reply_to_message_id", "chat_session_id"];
            isOneToOne: true;
            referencedRelation: "messages";
            referencedColumns: ["id", "chat_session_id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      reset_classroom_experience: { Args: Record<string, never>; Returns: boolean };
      complete_discussion: {
        Args: {
          p_discussion_session_id: string;
          p_option_id: string;
          p_statement: string;
        };
        Returns: {
          result_completed_at: string;
          result_brick_id: string;
          result_brick_created_at: string;
          brick_added: boolean;
        }[];
      };
      delete_own_discussion: {
        Args: {
          p_discussion_session_id: string;
        };
        Returns: boolean;
      };
      aggregate_daily_statistics: {
        Args: {
          p_question_id: string;
          p_service_date: string;
        };
        Returns: Json;
      };
      toggle_agora_reaction: {
        Args: {
          p_post_id: string;
        };
        Returns: {
          liked: boolean;
          current_reaction_count: number;
        }[];
      };
      get_own_social_profile: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          display_name: string | null;
          avatar_style: "sage" | "olive" | "clay" | "sky";
        }[];
      };
      is_blocked_with_user: {
        Args: { p_target_id: string };
        Returns: boolean;
      };
      search_friend_users: {
        Args: { p_query: string };
        Returns: {
          user_id: string;
          display_name: string | null;
          avatar_style: "sage" | "olive" | "clay" | "sky";
          relationship_state: string;
        }[];
      };
      list_my_social_people: {
        Args: { p_category: string };
        Returns: {
          user_id: string;
          display_name: string | null;
          avatar_style: "sage" | "olive" | "clay" | "sky";
          friendship_id: string | null;
          status: string;
          created_at: string;
        }[];
      };
      request_friendship: {
        Args: { p_target_id: string };
        Returns: { friendship_id: string; status: string }[];
      };
      respond_to_friendship: {
        Args: { p_friendship_id: string; p_decision: string };
        Returns: { status: string }[];
      };
      remove_friendship: {
        Args: { p_target_id: string };
        Returns: boolean;
      };
      block_user: {
        Args: { p_target_id: string };
        Returns: boolean;
      };
      unblock_user: {
        Args: { p_target_id: string };
        Returns: boolean;
      };
      get_friend_profile: {
        Args: { p_target_id: string };
        Returns: {
          user_id: string;
          display_name: string | null;
          avatar_style: "sage" | "olive" | "clay" | "sky";
          public_brick_count: number;
        }[];
      };
      get_friend_public_posts: {
        Args: { p_target_id: string };
        Returns: {
          id: string;
          question_title: string;
          question_text: string;
          option_text: string;
          final_statement: string;
          public_reason: string | null;
          published_at: string;
          thought_brick_id: string;
          reaction_count: number;
          is_demo: boolean;
        }[];
      };
      list_agora_feed: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          thought_brick_id: string;
          question_id: string;
          option_id: string;
          is_anonymous: boolean;
          author_name: string | null;
          is_demo: boolean;
          final_statement: string;
          share_reason: boolean;
          public_reason: string | null;
          published_at: string;
          is_hidden: boolean;
          reaction_count: number;
          is_mine: boolean;
        }[];
      };
      get_own_agora_post: {
        Args: {
          p_source_result_id: string;
        };
        Returns: {
          id: string;
          is_anonymous: boolean;
          author_name: string | null;
          share_reason: boolean;
          public_reason: string | null;
          published_at: string;
          is_hidden: boolean;
        }[];
      };
      publish_agora_post: {
        Args: {
          p_discussion_session_id: string;
          p_is_anonymous: boolean;
          p_author_name: string | null;
          p_share_reason: boolean;
          p_public_reason: string | null;
        };
        Returns: {
          post_id: string;
          published_at: string;
          is_hidden: boolean;
        }[];
      };
      moderate_agora_post: {
        Args: {
          p_post_id: string;
          p_moderator_id: string;
          p_is_hidden: boolean;
        };
        Returns: {
          post_id: string;
          is_hidden: boolean;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
