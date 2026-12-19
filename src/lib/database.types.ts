
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "class_codes": {
                  Row: {
                    "class_id": string,"code": string,"created_at": string,"school_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"code": string,"created_at"?: string,"school_id": string
                  }
                  Update: {
                    "class_id"?: string,"code"?: string,"created_at"?: string,"school_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_codes_class_id_school_id_fkey"
      columns: ["class_id","school_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id","school_id"]
    }
                  ]
                },"class_sessions": {
                  Row: {
                    "class_id": string,"created_at": string,"id": string,"logged_by": string | null,"minutes": number,"read_on": string,"school_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"created_at"?: string,"id"?: string,"logged_by"?: string | null,"minutes": number,"read_on": string,"school_id": string
                  }
                  Update: {
                    "class_id"?: string,"created_at"?: string,"id"?: string,"logged_by"?: string | null,"minutes"?: number,"read_on"?: string,"school_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_sessions_class_id_school_id_fkey"
      columns: ["class_id","school_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id","school_id"]
    }
                  ]
                },"class_teachers": {
                  Row: {
                    "class_id": string,"created_at": string,"school_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"created_at"?: string,"school_id": string,"user_id": string
                  }
                  Update: {
                    "class_id"?: string,"created_at"?: string,"school_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_teachers_class_id_school_id_fkey"
      columns: ["class_id","school_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id","school_id"]
    }
                  ]
                },"classes": {
                  Row: {
                    "created_at": string,"event_id": string,"grade": number,"id": string,"name": string,"school_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"grade": number,"id"?: string,"name": string,"school_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"grade"?: number,"id"?: string,"name"?: string,"school_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "classes_event_id_school_id_fkey"
      columns: ["event_id","school_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","school_id"]
    }
                  ]
                },"district_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"events": {
                  Row: {
                    "created_at": string,"daily_cap_minutes": number,"default_goal_minutes": number,"edit_grace_days": number,"ends_on": string,"id": string,"name": string,"roster_approved_at": string | null,"roster_approved_by": string | null,"school_id": string,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"daily_cap_minutes"?: number,"default_goal_minutes"?: number,"edit_grace_days"?: number,"ends_on": string,"id"?: string,"name": string,"roster_approved_at"?: string | null,"roster_approved_by"?: string | null,"school_id": string,"starts_on": string
                  }
                  Update: {
                    "created_at"?: string,"daily_cap_minutes"?: number,"default_goal_minutes"?: number,"edit_grace_days"?: number,"ends_on"?: string,"id"?: string,"name"?: string,"roster_approved_at"?: string | null,"roster_approved_by"?: string | null,"school_id"?: string,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"link_attempts": {
                  Row: {
                    "attempted_at": string,"class_id": string | null,"code": string | null,"id": number,"school_id": string | null,"succeeded": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempted_at"?: string,"class_id"?: string | null,"code"?: string | null,"id"?: never,"school_id"?: string | null,"succeeded": boolean,"user_id": string
                  }
                  Update: {
                    "attempted_at"?: string,"class_id"?: string | null,"code"?: string | null,"id"?: never,"school_id"?: string | null,"succeeded"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "link_attempts_class_fk"
      columns: ["class_id","school_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id","school_id"]
    }
                  ]
                },"parent_links": {
                  Row: {
                    "created_at": string,"school_id": string,"status": string,"student_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"school_id": string,"status"?: string,"student_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"school_id"?: string,"status"?: string,"student_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "parent_links_student_id_school_id_fkey"
      columns: ["student_id","school_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id","school_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string,"id": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reading_logs": {
                  Row: {
                    "class_session_id": string | null,"created_at": string,"id": string,"logged_by": string | null,"minutes": number,"read_on": string,"school_id": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_session_id"?: string | null,"created_at"?: string,"id"?: string,"logged_by"?: string | null,"minutes": number,"read_on": string,"school_id": string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "class_session_id"?: string | null,"created_at"?: string,"id"?: string,"logged_by"?: string | null,"minutes"?: number,"read_on"?: string,"school_id"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reading_logs_class_session_id_school_id_fkey"
      columns: ["class_session_id","school_id"]
isOneToOne: false
      referencedRelation: "class_sessions"
      referencedColumns: ["id","school_id"]
    },{
      foreignKeyName: "reading_logs_student_id_school_id_fkey"
      columns: ["student_id","school_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id","school_id"]
    }
                  ]
                },"school_staff": {
                  Row: {
                    "created_at": string,"id": string,"role": string,"school_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"role": string,"school_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"role"?: string,"school_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "school_staff_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"schools": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"slug": string,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"slug": string,"timezone"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"slug"?: string,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"staff_invites": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"class_id": string | null,"created_at": string,"display_name": string | null,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"role": string,"school_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"class_id"?: string | null,"created_at"?: string,"display_name"?: string | null,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"role": string,"school_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"class_id"?: string | null,"created_at"?: string,"display_name"?: string | null,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"role"?: string,"school_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_invites_class_id_school_id_fkey"
      columns: ["class_id","school_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id","school_id"]
    },{
      foreignKeyName: "staff_invites_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"students": {
                  Row: {
                    "active": boolean,"class_id": string,"created_at": string,"first_name": string,"goal_minutes": number | null,"grade": number,"hide_from_leaderboards": boolean,"id": string,"last_name": string,"school_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"class_id": string,"created_at"?: string,"first_name": string,"goal_minutes"?: number | null,"grade": number,"hide_from_leaderboards"?: boolean,"id"?: string,"last_name": string,"school_id": string
                  }
                  Update: {
                    "active"?: boolean,"class_id"?: string,"created_at"?: string,"first_name"?: string,"goal_minutes"?: number | null,"grade"?: number,"hide_from_leaderboards"?: boolean,"id"?: string,"last_name"?: string,"school_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "students_class_id_school_id_fkey"
      columns: ["class_id","school_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id","school_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "approve_roster":
{ Args: { "p_approved": boolean,"p_event": string }; Returns: undefined
                           },
"cancel_invite":
{ Args: { "p_invite": string }; Returns: undefined
                           },
"claim_child":
{ Args: { "p_code": string,"p_first_name": string,"p_last_name": string }; Returns: Json
                           },
"claim_my_invites":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"class_parent_links":
{ Args: { "p_class": string }; Returns: {
              "display_name": string,"linked_at": string,"student_id": string,"user_id": string
            }[]
                           },
"class_reading":
{ Args: { "p_class": string }; Returns: {
              "goal_minutes": number,"minutes_read": number,"student_id": string
            }[]
                           },
"import_roster":
{ Args: { "p_dry_run": boolean,"p_event": string,"p_rows": Json }; Returns: Json
                           },
"import_staff_invites":
{ Args: { "p_dry_run": boolean,"p_event": string,"p_rows": Json }; Returns: Json
                           },
"invite_staff":
{ Args: { "p_class"?: string,"p_display_name"?: string,"p_email": string,"p_role": string,"p_school": string }; Returns: string
                           },
"log_class_session":
{ Args: { "p_class": string,"p_minutes": number,"p_read_on": string,"p_student_ids": (string)[] }; Returns: string
                           },
"my_children":
{ Args: Record<PropertyKey, never>; Returns: {
              "class_name": string,"first_name": string,"grade": number,"last_name": string,"linked_at": string,"other_adults": number,"school_name": string,"student_id": string
            }[]
                           },
"my_reading":
{ Args: Record<PropertyKey, never>; Returns: {
              "can_edit": boolean,"can_log": boolean,"daily_cap_minutes": number,"edit_until": string,"ends_on": string,"event_name": string,"first_name": string,"goal_is_default": boolean,"goal_minutes": number,"last_name": string,"log_from": string,"log_until": string,"minutes_read": number,"minutes_today": number,"starts_on": string,"student_id": string,"today": string
            }[]
                           },
"regenerate_class_code":
{ Args: { "p_class": string }; Returns: string
                           },
"remove_parent_link":
{ Args: { "p_student": string,"p_user": string }; Returns: undefined
                           },
"set_student_preferences":
{ Args: { "p_goal_minutes": number,"p_hide_from_leaderboards": boolean,"p_student": string }; Returns: undefined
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
