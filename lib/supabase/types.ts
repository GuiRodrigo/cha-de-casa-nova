export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      gift_categories: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      gift_selections: {
        Row: {
          created_at: string
          gift_id: string
          group_id: string
          id: string
          quantity: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          gift_id: string
          group_id: string
          id?: string
          quantity?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          gift_id?: string
          group_id?: string
          id?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_selections_gift_id_fkey"
            columns: ["gift_id"]
            isOneToOne: false
            referencedRelation: "gifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_selections_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "guest_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      gifts: {
        Row: {
          category_id: string | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          max_per_group: number
          name: string
          price_cents: number | null
          sort_order: number
          store_url: string | null
          total_limit: number
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_per_group?: number
          name: string
          price_cents?: number | null
          sort_order?: number
          store_url?: string | null
          total_limit?: number
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_per_group?: number
          name?: string
          price_cents?: number | null
          sort_order?: number
          store_url?: string | null
          total_limit?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gifts_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "gift_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_groups: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      guests: {
        Row: {
          confirmed_at: string | null
          created_at: string
          declined_at: string | null
          group_id: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          confirmed_at?: string | null
          created_at?: string
          declined_at?: string | null
          group_id: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          confirmed_at?: string | null
          created_at?: string
          declined_at?: string | null
          group_id?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guests_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "guest_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          address: string | null
          admin_password_hash: string | null
          event_date: string | null
          event_time: string | null
          favicon_source_url: string | null
          favicon_url: string | null
          hero_image_mobile_source_url: string | null
          hero_image_mobile_url: string | null
          hero_image_source_url: string | null
          hero_image_url: string | null
          home_image_mobile_source_url: string | null
          home_image_mobile_url: string | null
          home_image_source_url: string | null
          home_image_url: string | null
          id: number
          maps_lat: number | null
          maps_lng: number | null
          maps_url: string | null
          pix_city: string | null
          pix_key: string | null
          pix_key_type: string | null
          pix_owner_name: string | null
          rsvp_deadline: string | null
          site_texts: Json
          updated_at: string
        }
        Insert: {
          address?: string | null
          admin_password_hash?: string | null
          event_date?: string | null
          event_time?: string | null
          favicon_source_url?: string | null
          favicon_url?: string | null
          hero_image_mobile_source_url?: string | null
          hero_image_mobile_url?: string | null
          hero_image_source_url?: string | null
          hero_image_url?: string | null
          home_image_mobile_source_url?: string | null
          home_image_mobile_url?: string | null
          home_image_source_url?: string | null
          home_image_url?: string | null
          id?: number
          maps_lat?: number | null
          maps_lng?: number | null
          maps_url?: string | null
          pix_city?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          pix_owner_name?: string | null
          rsvp_deadline?: string | null
          site_texts?: Json
          updated_at?: string
        }
        Update: {
          address?: string | null
          admin_password_hash?: string | null
          event_date?: string | null
          event_time?: string | null
          favicon_source_url?: string | null
          favicon_url?: string | null
          hero_image_mobile_source_url?: string | null
          hero_image_mobile_url?: string | null
          hero_image_source_url?: string | null
          hero_image_url?: string | null
          home_image_mobile_source_url?: string | null
          home_image_mobile_url?: string | null
          home_image_source_url?: string | null
          home_image_url?: string | null
          id?: number
          maps_lat?: number | null
          maps_lng?: number | null
          maps_url?: string | null
          pix_city?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          pix_owner_name?: string | null
          rsvp_deadline?: string | null
          site_texts?: Json
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      select_gift: {
        Args: { p_gift_id: string; p_group_id: string; p_quantity: number }
        Returns: undefined
      }
      unselect_gift: {
        Args: { p_gift_id: string; p_group_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
