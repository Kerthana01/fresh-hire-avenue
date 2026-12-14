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
      user_profiles: {
        Row: {
          user_id: string
          display_name: string | null
          career_level: string | null
          preferred_roles: string | null
          preferred_locations: string | null
          skills: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          display_name?: string | null
          career_level?: string | null
          preferred_roles?: string | null
          preferred_locations?: string | null
          skills?: string | null
        }
        Update: {
          display_name?: string | null
          career_level?: string | null
          preferred_roles?: string | null
          preferred_locations?: string | null
          skills?: string | null
        }
        Relationships: []
      }
      saved_jobs: {
        Row: { user_id: string; job_id: string; created_at: string }
        Insert: { user_id: string; job_id: string }
        Update: { [_ in never]: never }
        Relationships: []
      }
      job_applications: {
        Row: {
          id: string
          user_id: string
          job_id: string | null
          job_title: string
          company_name: string
          application_date: string | null
          status:
            | "saved"
            | "applied"
            | "shortlisted"
            | "interview_scheduled"
            | "offer_received"
            | "accepted"
            | "rejected"
            | "withdrawn"
          interview_at: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          user_id: string
          job_id?: string | null
          job_title: string
          company_name: string
          application_date?: string | null
          status?:
            | "saved"
            | "applied"
            | "shortlisted"
            | "interview_scheduled"
            | "offer_received"
            | "accepted"
            | "rejected"
            | "withdrawn"
          interview_at?: string | null
          notes?: string | null
        }
        Update: {
          job_title?: string
          company_name?: string
          application_date?: string | null
          status?:
            | "saved"
            | "applied"
            | "shortlisted"
            | "interview_scheduled"
            | "offer_received"
            | "accepted"
            | "rejected"
            | "withdrawn"
          interview_at?: string | null
          notes?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          id: string
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      jobs: {
        Row: {
          apply_link: string
          category_id: string | null
          company_logo: string | null
          company_name: string
          created_at: string
          custom_sections: Json
          eligibility: string | null
          experience: string | null
          id: string
          is_featured: boolean
          is_published: boolean
          is_trending: boolean
          job_description: string
          job_title: string
          last_date: string | null
          location: string | null
          meta_description: string | null
          meta_title: string | null
          qualification: string | null
          responsibilities: string | null
          salary: string | null
          selection_process: string | null
          skills: string | null
          slug: string
          updated_at: string
          view_count: number
        }
        Insert: {
          apply_link: string
          category_id?: string | null
          company_logo?: string | null
          company_name: string
          created_at?: string
          custom_sections?: Json
          eligibility?: string | null
          experience?: string | null
          id?: string
          is_featured?: boolean
          is_published?: boolean
          is_trending?: boolean
          job_description: string
          job_title: string
          last_date?: string | null
          location?: string | null
          meta_description?: string | null
          meta_title?: string | null
          qualification?: string | null
          responsibilities?: string | null
          salary?: string | null
          selection_process?: string | null
          skills?: string | null
          slug: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          apply_link?: string
          category_id?: string | null
          company_logo?: string | null
          company_name?: string
          created_at?: string
          custom_sections?: Json
          eligibility?: string | null
          experience?: string | null
          id?: string
          is_featured?: boolean
          is_published?: boolean
          is_trending?: boolean
          job_description?: string
          job_title?: string
          last_date?: string | null
          location?: string | null
          meta_description?: string | null
          meta_title?: string | null
          qualification?: string | null
          responsibilities?: string | null
          salary?: string | null
          selection_process?: string | null
          skills?: string | null
          slug?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "jobs_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      dashboard_published_jobs: {
        Row: {
          id: string
          slug: string
          company_name: string
          company_logo: string | null
          job_title: string
          location: string | null
          experience: string | null
          salary: string | null
          created_at: string
          is_featured: boolean
        }
        Relationships: []
      }
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
