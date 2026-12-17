// Generated from the database (postgres-meta). Do not edit by hand.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      admin_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          detail: Json
          id: string
          target_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          detail?: Json
          id?: string
          target_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          detail?: Json
          id?: string
          target_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_events_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_runs: {
        Row: {
          acted_at: string | null
          audience: string
          case_id: string
          cost: number | null
          created_at: string
          created_by: string | null
          duration_ms: number | null
          error: string | null
          feature: string
          human_action: string | null
          id: string
          input_masked: string
          masked_count: number
          model: string
          output: Json | null
          status: string
          tokens_in: number | null
          tokens_out: number | null
        }
        Insert: {
          acted_at?: string | null
          audience: string
          case_id: string
          cost?: number | null
          created_at?: string
          created_by?: string | null
          duration_ms?: number | null
          error?: string | null
          feature: string
          human_action?: string | null
          id?: string
          input_masked?: string
          masked_count?: number
          model: string
          output?: Json | null
          status: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Update: {
          acted_at?: string | null
          audience?: string
          case_id?: string
          cost?: number | null
          created_at?: string
          created_by?: string | null
          duration_ms?: number | null
          error?: string | null
          feature?: string
          human_action?: string | null
          id?: string
          input_masked?: string
          masked_count?: number
          model?: string
          output?: Json | null
          status?: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_runs_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_settings: {
        Row: {
          effort: string
          enabled: boolean
          features: Json
          id: number
          interview_checks: Json
          interview_review: boolean
          model: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          effort?: string
          enabled?: boolean
          features?: Json
          id?: number
          interview_checks?: Json
          interview_review?: boolean
          model?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          effort?: string
          enabled?: boolean
          features?: Json
          id?: number
          interview_checks?: Json
          interview_review?: boolean
          model?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assessor_profiles: {
        Row: {
          availability: string
          bio: string
          capacity: number
          expertise: string[]
          user_id: string
        }
        Insert: {
          availability?: string
          bio?: string
          capacity?: number
          expertise?: string[]
          user_id: string
        }
        Update: {
          availability?: string
          bio?: string
          capacity?: number
          expertise?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessor_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      case_assessors: {
        Row: {
          assessor_id: string
          assigned_at: string
          case_id: string
          role: Database["public"]["Enums"]["assessor_role"]
        }
        Insert: {
          assessor_id: string
          assigned_at?: string
          case_id: string
          role: Database["public"]["Enums"]["assessor_role"]
        }
        Update: {
          assessor_id?: string
          assigned_at?: string
          case_id?: string
          role?: Database["public"]["Enums"]["assessor_role"]
        }
        Relationships: [
          {
            foreignKeyName: "case_assessors_assessor_id_fkey"
            columns: ["assessor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_assessors_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      case_awards: {
        Row: {
          case_id: string
          decided_at: string | null
          decided_by: string | null
          final_courses: string[]
          final_lower: number | null
          final_reason: string
          final_upper: number | null
          recommended_at: string | null
          recommended_courses: string[]
          recommended_lower: number | null
          recommended_reason: string
          recommended_upper: number | null
        }
        Insert: {
          case_id: string
          decided_at?: string | null
          decided_by?: string | null
          final_courses?: string[]
          final_lower?: number | null
          final_reason?: string
          final_upper?: number | null
          recommended_at?: string | null
          recommended_courses?: string[]
          recommended_lower?: number | null
          recommended_reason?: string
          recommended_upper?: number | null
        }
        Update: {
          case_id?: string
          decided_at?: string | null
          decided_by?: string | null
          final_courses?: string[]
          final_lower?: number | null
          final_reason?: string
          final_upper?: number | null
          recommended_at?: string | null
          recommended_courses?: string[]
          recommended_lower?: number | null
          recommended_reason?: string
          recommended_upper?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "case_awards_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: true
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_awards_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      case_courses: {
        Row: {
          case_id: string
          course_id: string
        }
        Insert: {
          case_id: string
          course_id: string
        }
        Update: {
          case_id?: string
          course_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "case_courses_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_courses_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      case_decisions: {
        Row: {
          case_id: string
          created_at: string
          decided_by: string | null
          decision: string
          id: string
          kind: string
          reason: string | null
        }
        Insert: {
          case_id: string
          created_at?: string
          decided_by?: string | null
          decision: string
          id?: string
          kind: string
          reason?: string | null
        }
        Update: {
          case_id?: string
          created_at?: string
          decided_by?: string | null
          decision?: string
          id?: string
          kind?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "case_decisions_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_decisions_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      case_events: {
        Row: {
          actor_id: string | null
          audience: string
          case_id: string
          detail: string | null
          id: string
          kind: string
          occurred_at: string
          title: string
        }
        Insert: {
          actor_id?: string | null
          audience?: string
          case_id: string
          detail?: string | null
          id?: string
          kind: string
          occurred_at?: string
          title: string
        }
        Update: {
          actor_id?: string | null
          audience?: string
          case_id?: string
          detail?: string | null
          id?: string
          kind?: string
          occurred_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "case_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_events_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      cases: {
        Row: {
          advisor_id: string | null
          approved_at: string | null
          closed_at: string | null
          closed_reason: string | null
          created_at: string
          credit_level: Database["public"]["Enums"]["credit_level"]
          credit_recorded_at: string | null
          credit_requested_at: string | null
          degree_works_at: string | null
          degree_works_by: string | null
          degree_works_name: string | null
          degree_works_path: string | null
          degree_works_text: string | null
          due_on: string | null
          evidence_count: number
          fee_paid_at: string | null
          id: string
          pathway: string
          program_id: string
          recommendation: string | null
          recommendation_note: string | null
          recommended_at: string | null
          reference: string
          registered_at: string | null
          released_at: string | null
          requested_lower: number
          requested_upper: number
          room_lower: number | null
          room_upper: number | null
          sections_done: number
          sections_total: number
          stage: Database["public"]["Enums"]["case_stage"]
          started_on: string
          statement_name: string | null
          statement_signed_at: string | null
          student_choice: string | null
          student_id: string
          submitted_at: string | null
          t_id: string | null
          updated_at: string
        }
        Insert: {
          advisor_id?: string | null
          approved_at?: string | null
          closed_at?: string | null
          closed_reason?: string | null
          created_at?: string
          credit_level: Database["public"]["Enums"]["credit_level"]
          credit_recorded_at?: string | null
          credit_requested_at?: string | null
          degree_works_at?: string | null
          degree_works_by?: string | null
          degree_works_name?: string | null
          degree_works_path?: string | null
          degree_works_text?: string | null
          due_on?: string | null
          evidence_count?: number
          fee_paid_at?: string | null
          id?: string
          pathway?: string
          program_id: string
          recommendation?: string | null
          recommendation_note?: string | null
          recommended_at?: string | null
          reference: string
          registered_at?: string | null
          released_at?: string | null
          requested_lower?: number
          requested_upper?: number
          room_lower?: number | null
          room_upper?: number | null
          sections_done?: number
          sections_total?: number
          stage?: Database["public"]["Enums"]["case_stage"]
          started_on?: string
          statement_name?: string | null
          statement_signed_at?: string | null
          student_choice?: string | null
          student_id: string
          submitted_at?: string | null
          t_id?: string | null
          updated_at?: string
        }
        Update: {
          advisor_id?: string | null
          approved_at?: string | null
          closed_at?: string | null
          closed_reason?: string | null
          created_at?: string
          credit_level?: Database["public"]["Enums"]["credit_level"]
          credit_recorded_at?: string | null
          credit_requested_at?: string | null
          degree_works_at?: string | null
          degree_works_by?: string | null
          degree_works_name?: string | null
          degree_works_path?: string | null
          degree_works_text?: string | null
          due_on?: string | null
          evidence_count?: number
          fee_paid_at?: string | null
          id?: string
          pathway?: string
          program_id?: string
          recommendation?: string | null
          recommendation_note?: string | null
          recommended_at?: string | null
          reference?: string
          registered_at?: string | null
          released_at?: string | null
          requested_lower?: number
          requested_upper?: number
          room_lower?: number | null
          room_upper?: number | null
          sections_done?: number
          sections_total?: number
          stage?: Database["public"]["Enums"]["case_stage"]
          started_on?: string
          statement_name?: string | null
          statement_signed_at?: string | null
          student_choice?: string | null
          student_id?: string
          submitted_at?: string | null
          t_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cases_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cases_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cases_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_items: {
        Row: {
          case_id: string
          checked_at: string | null
          checked_by: string | null
          key: string
          label: string
          note: string | null
          position: number
          state: string
        }
        Insert: {
          case_id: string
          checked_at?: string | null
          checked_by?: string | null
          key: string
          label: string
          note?: string | null
          position?: number
          state?: string
        }
        Update: {
          case_id?: string
          checked_at?: string | null
          checked_by?: string | null
          key?: string
          label?: string
          note?: string | null
          position?: number
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_items_checked_by_fkey"
            columns: ["checked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      concerns: {
        Row: {
          case_id: string
          created_at: string
          detail: string
          id: string
          kind: string
          raised_by: string | null
          resolution: string | null
          resolved_at: string | null
          status: string
        }
        Insert: {
          case_id: string
          created_at?: string
          detail: string
          id?: string
          kind: string
          raised_by?: string | null
          resolution?: string | null
          resolved_at?: string | null
          status?: string
        }
        Update: {
          case_id?: string
          created_at?: string
          detail?: string
          id?: string
          kind?: string
          raised_by?: string | null
          resolution?: string | null
          resolved_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "concerns_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concerns_raised_by_fkey"
            columns: ["raised_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          assessments: string[]
          code: string
          created_at: string
          credits: number
          description: string
          id: string
          level: Database["public"]["Enums"]["credit_level"]
          recommended: string | null
          source_url: string | null
          title: string
          topics: string[]
        }
        Insert: {
          assessments?: string[]
          code: string
          created_at?: string
          credits?: number
          description?: string
          id?: string
          level: Database["public"]["Enums"]["credit_level"]
          recommended?: string | null
          source_url?: string | null
          title: string
          topics?: string[]
        }
        Update: {
          assessments?: string[]
          code?: string
          created_at?: string
          credits?: number
          description?: string
          id?: string
          level?: Database["public"]["Enums"]["credit_level"]
          recommended?: string | null
          source_url?: string | null
          title?: string
          topics?: string[]
        }
        Relationships: []
      }
      criteria: {
        Row: {
          code: string
          course_id: string | null
          id: string
          kind: string
          lower_text: string
          position: number
          title: string
          upper_text: string
        }
        Insert: {
          code: string
          course_id?: string | null
          id?: string
          kind: string
          lower_text?: string
          position: number
          title: string
          upper_text?: string
        }
        Update: {
          code?: string
          course_id?: string | null
          id?: string
          kind?: string
          lower_text?: string
          position?: number
          title?: string
          upper_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "criteria_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      document_versions: {
        Row: {
          case_id: string
          content: string
          document_id: string
          file_path: string | null
          id: string
          saved_at: string
          version: number
        }
        Insert: {
          case_id: string
          content: string
          document_id: string
          file_path?: string | null
          id?: string
          saved_at?: string
          version: number
        }
        Update: {
          case_id?: string
          content?: string
          document_id?: string
          file_path?: string | null
          id?: string
          saved_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_versions_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          bytes: number | null
          case_id: string
          content: string
          created_at: string
          created_by: string | null
          criterion_id: string | null
          description: string
          evidence_no: string | null
          file_name: string | null
          file_path: string | null
          id: string
          kind: string
          locked: boolean
          mime: string | null
          status: string
          title: string
          updated_at: string
          version: number
        }
        Insert: {
          bytes?: number | null
          case_id: string
          content?: string
          created_at?: string
          created_by?: string | null
          criterion_id?: string | null
          description?: string
          evidence_no?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          kind: string
          locked?: boolean
          mime?: string | null
          status?: string
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          bytes?: number | null
          case_id?: string
          content?: string
          created_at?: string
          created_by?: string | null
          criterion_id?: string | null
          description?: string
          evidence_no?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          kind?: string
          locked?: boolean
          mime?: string | null
          status?: string
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "documents_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "criteria"
            referencedColumns: ["id"]
          },
        ]
      }
      extensions: {
        Row: {
          case_id: string
          decided_at: string | null
          decided_by: string | null
          id: string
          reason: string
          requested_at: string
          status: string
          weeks: number
        }
        Insert: {
          case_id: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          reason: string
          requested_at?: string
          status?: string
          weeks: number
        }
        Update: {
          case_id?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          reason?: string
          requested_at?: string
          status?: string
          weeks?: number
        }
        Relationships: [
          {
            foreignKeyName: "extensions_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extensions_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_comments: {
        Row: {
          body: string
          case_id: string
          created_at: string
          created_by: string | null
          criterion_id: string | null
          document_id: string | null
          id: string
          kind: string
          quote: string | null
          resolved: boolean
          round_id: string
          source: string
          state: string
        }
        Insert: {
          body: string
          case_id: string
          created_at?: string
          created_by?: string | null
          criterion_id?: string | null
          document_id?: string | null
          id?: string
          kind?: string
          quote?: string | null
          resolved?: boolean
          round_id: string
          source?: string
          state?: string
        }
        Update: {
          body?: string
          case_id?: string
          created_at?: string
          created_by?: string | null
          criterion_id?: string | null
          document_id?: string | null
          id?: string
          kind?: string
          quote?: string | null
          resolved?: boolean
          round_id?: string
          source?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_comments_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_comments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_comments_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "criteria"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_comments_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_comments_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "feedback_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_rounds: {
        Row: {
          case_id: string
          id: string
          kind: string
          released_at: string | null
          released_by: string | null
          requested_at: string
          status: string
          student_note: string | null
          summary: string
        }
        Insert: {
          case_id: string
          id?: string
          kind: string
          released_at?: string | null
          released_by?: string | null
          requested_at?: string
          status?: string
          student_note?: string | null
          summary?: string
        }
        Update: {
          case_id?: string
          id?: string
          kind?: string
          released_at?: string | null
          released_by?: string | null
          requested_at?: string
          status?: string
          student_note?: string | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_rounds_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_rounds_released_by_fkey"
            columns: ["released_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      final_ratings: {
        Row: {
          case_id: string
          criterion_id: string
          reason: string
          updated_at: string
          value_lower: string | null
          value_upper: string | null
        }
        Insert: {
          case_id: string
          criterion_id: string
          reason?: string
          updated_at?: string
          value_lower?: string | null
          value_upper?: string | null
        }
        Update: {
          case_id?: string
          criterion_id?: string
          reason?: string
          updated_at?: string
          value_lower?: string | null
          value_upper?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "final_ratings_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "final_ratings_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "criteria"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_attempts: {
        Row: {
          activity: Json
          case_id: string
          created_at: string
          ended_at: string | null
          explained_at: string | null
          explanation: string | null
          face_checks: Json
          id: string
          id_check: Json | null
          id_history: Json
          id_tries: number
          interview_id: string
          live_model: string | null
          minutes: number
          progress: Json
          review: Json | null
          review_error: string | null
          review_model: string | null
          review_status: string | null
          reviewed_at: string | null
          started_at: string | null
          status: string
          talked_seconds: number | null
          transcript: Json
          usage: Json | null
          video_bytes: number | null
          video_parts: number
          video_type: string | null
          voice: string | null
        }
        Insert: {
          activity?: Json
          case_id: string
          created_at?: string
          ended_at?: string | null
          explained_at?: string | null
          explanation?: string | null
          face_checks?: Json
          id?: string
          id_check?: Json | null
          id_history?: Json
          id_tries?: number
          interview_id: string
          live_model?: string | null
          minutes: number
          progress?: Json
          review?: Json | null
          review_error?: string | null
          review_model?: string | null
          review_status?: string | null
          reviewed_at?: string | null
          started_at?: string | null
          status?: string
          talked_seconds?: number | null
          transcript?: Json
          usage?: Json | null
          video_bytes?: number | null
          video_parts?: number
          video_type?: string | null
          voice?: string | null
        }
        Update: {
          activity?: Json
          case_id?: string
          created_at?: string
          ended_at?: string | null
          explained_at?: string | null
          explanation?: string | null
          face_checks?: Json
          id?: string
          id_check?: Json | null
          id_history?: Json
          id_tries?: number
          interview_id?: string
          live_model?: string | null
          minutes?: number
          progress?: Json
          review?: Json | null
          review_error?: string | null
          review_model?: string | null
          review_status?: string | null
          reviewed_at?: string | null
          started_at?: string | null
          status?: string
          talked_seconds?: number | null
          transcript?: Json
          usage?: Json | null
          video_bytes?: number | null
          video_parts?: number
          video_type?: string | null
          voice?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "interview_attempts_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_attempts_interview_id_fkey"
            columns: ["interview_id"]
            isOneToOne: false
            referencedRelation: "interviews"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_lab_sessions: {
        Row: {
          id: string
          created_by: string | null
          created_at: string
          resume_label: string
          resume_sent: string
          masked: number
          hidden_name: string
          summary: string
          questions: Json
          voice: string
          live_model: string
          plan_model: string
          transcript: Json
          talked_seconds: number
          usage: Json | null
          progress: Json
          activity: Json
          video_path: string | null
          video_type: string | null
          video_bytes: number | null
          grade: Json | null
          graded_at: string | null
        }
        Insert: {
          id?: string
          created_by?: string | null
          created_at?: string
          resume_label?: string
          resume_sent?: string
          masked?: number
          hidden_name?: string
          summary?: string
          questions?: Json
          voice?: string
          live_model?: string
          plan_model?: string
          transcript?: Json
          talked_seconds?: number
          usage?: Json | null
          progress?: Json
          activity?: Json
          video_path?: string | null
          video_type?: string | null
          video_bytes?: number | null
          grade?: Json | null
          graded_at?: string | null
        }
        Update: {
          id?: string
          created_by?: string | null
          created_at?: string
          resume_label?: string
          resume_sent?: string
          masked?: number
          hidden_name?: string
          summary?: string
          questions?: Json
          voice?: string
          live_model?: string
          plan_model?: string
          transcript?: Json
          talked_seconds?: number
          usage?: Json | null
          progress?: Json
          activity?: Json
          video_path?: string | null
          video_type?: string | null
          video_bytes?: number | null
          grade?: Json | null
          graded_at?: string | null
        }
        Relationships: []
      }
      interview_notes: {
        Row: {
          assessor_id: string
          body: string
          case_id: string
          criterion_id: string
          updated_at: string
        }
        Insert: {
          assessor_id?: string
          body?: string
          case_id: string
          criterion_id: string
          updated_at?: string
        }
        Update: {
          assessor_id?: string
          body?: string
          case_id?: string
          criterion_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_notes_assessor_id_fkey"
            columns: ["assessor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_notes_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_notes_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "criteria"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_questions: {
        Row: {
          author_id: string | null
          body: string
          case_id: string
          chosen: boolean
          created_at: string
          criterion_id: string | null
          discuss: boolean
          id: string
          slot: string | null
          source: string
        }
        Insert: {
          author_id?: string | null
          body: string
          case_id: string
          chosen?: boolean
          created_at?: string
          criterion_id?: string | null
          discuss?: boolean
          id?: string
          slot?: string | null
          source?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          case_id?: string
          chosen?: boolean
          created_at?: string
          criterion_id?: string | null
          discuss?: boolean
          id?: string
          slot?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_questions_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_questions_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_questions_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "criteria"
            referencedColumns: ["id"]
          },
        ]
      }
      interviews: {
        Row: {
          attempts_allowed: number
          booked_by: string | null
          case_id: string
          created_at: string
          duration_minutes: number
          id: string
          identity_at: string | null
          identity_by: string | null
          identity_method: string | null
          identity_status: string
          mode: Database["public"]["Enums"]["interview_mode"]
          scheduled_at: string
          status: string
          window_closes_at: string | null
        }
        Insert: {
          attempts_allowed?: number
          booked_by?: string | null
          case_id: string
          created_at?: string
          duration_minutes?: number
          id?: string
          identity_at?: string | null
          identity_by?: string | null
          identity_method?: string | null
          identity_status?: string
          mode?: Database["public"]["Enums"]["interview_mode"]
          scheduled_at: string
          status?: string
          window_closes_at?: string | null
        }
        Update: {
          attempts_allowed?: number
          booked_by?: string | null
          case_id?: string
          created_at?: string
          duration_minutes?: number
          id?: string
          identity_at?: string | null
          identity_by?: string | null
          identity_method?: string | null
          identity_status?: string
          mode?: Database["public"]["Enums"]["interview_mode"]
          scheduled_at?: string
          status?: string
          window_closes_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "interviews_booked_by_fkey"
            columns: ["booked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_identity_by_fkey"
            columns: ["identity_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          case_id: string
          created_at: string
          id: string
          sender_id: string | null
        }
        Insert: {
          body: string
          case_id: string
          created_at?: string
          id?: string
          sender_id?: string | null
        }
        Update: {
          body?: string
          case_id?: string
          created_at?: string
          id?: string
          sender_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_courses: {
        Row: {
          area: string
          case_id: string
          code: string
          credits: number
          id: string
          level: Database["public"]["Enums"]["credit_level"]
          note: string | null
          position: number
          status: string
          title: string
        }
        Insert: {
          area?: string
          case_id: string
          code: string
          credits?: number
          id?: string
          level: Database["public"]["Enums"]["credit_level"]
          note?: string | null
          position?: number
          status: string
          title: string
        }
        Update: {
          area?: string
          case_id?: string
          code?: string
          credits?: number
          id?: string
          level?: Database["public"]["Enums"]["credit_level"]
          note?: string | null
          position?: number
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_courses_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      prep_boards: {
        Row: {
          case_id: string
          due_on: string | null
          meeting_at: string | null
          meeting_by: string | null
          meeting_link: string | null
          meeting_note: string | null
          settle_note: string | null
          settle_reason: string | null
          settle_requested_at: string | null
          settle_requested_by: string | null
          settled_at: string | null
          settled_by: string | null
          updated_at: string
        }
        Insert: {
          case_id: string
          due_on?: string | null
          meeting_at?: string | null
          meeting_by?: string | null
          meeting_link?: string | null
          meeting_note?: string | null
          settle_note?: string | null
          settle_reason?: string | null
          settle_requested_at?: string | null
          settle_requested_by?: string | null
          settled_at?: string | null
          settled_by?: string | null
          updated_at?: string
        }
        Update: {
          case_id?: string
          due_on?: string | null
          meeting_at?: string | null
          meeting_by?: string | null
          meeting_link?: string | null
          meeting_note?: string | null
          settle_note?: string | null
          settle_reason?: string | null
          settle_requested_at?: string | null
          settle_requested_by?: string | null
          settled_at?: string | null
          settled_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prep_boards_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: true
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prep_boards_meeting_by_fkey"
            columns: ["meeting_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prep_boards_settle_requested_by_fkey"
            columns: ["settle_requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prep_boards_settled_by_fkey"
            columns: ["settled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      prep_comments: {
        Row: {
          author_id: string | null
          body: string
          case_id: string
          created_at: string
          id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          case_id: string
          created_at?: string
          id?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          case_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prep_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prep_comments_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          preferred_name: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name?: string
          id: string
          preferred_name?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          preferred_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      plar_requests: {
        Row: {
          advisor_id: string | null
          case_id: string | null
          courses: string[]
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decline_reason: string | null
          email: string
          full_name: string
          id: string
          note: string
          pathway: string
          program_id: string
          requested_lower: number
          requested_upper: number
          status: string
          student_number: string
        }
        Insert: never
        Update: never
        Relationships: [
          { foreignKeyName: "plar_requests_advisor_id_fkey"; columns: ["advisor_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "plar_requests_program_id_fkey"; columns: ["program_id"]; isOneToOne: false; referencedRelation: "programs"; referencedColumns: ["id"] },
          { foreignKeyName: "plar_requests_case_id_fkey"; columns: ["case_id"]; isOneToOne: false; referencedRelation: "cases"; referencedColumns: ["id"] },
        ]
      }
      program_advisors: {
        Row: {
          advisor_id: string
          program_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: never
        Update: never
        Relationships: [
          { foreignKeyName: "program_advisors_advisor_id_fkey"; columns: ["advisor_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "program_advisors_program_id_fkey"; columns: ["program_id"]; isOneToOne: true; referencedRelation: "programs"; referencedColumns: ["id"] },
        ]
      }
      program_courses: {
        Row: {
          course_id: string
          program_id: string
        }
        Insert: {
          course_id: string
          program_id: string
        }
        Update: {
          course_id?: string
          program_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_courses_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_courses_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      programs: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          source_url: string | null
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          source_url?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          source_url?: string | null
        }
        Relationships: []
      }
      questionnaire_questions: {
        Row: {
          body: string
          criterion_code: string
          level: Database["public"]["Enums"]["credit_level"]
          position: number
        }
        Insert: {
          body: string
          criterion_code: string
          level: Database["public"]["Enums"]["credit_level"]
          position: number
        }
        Update: {
          body?: string
          criterion_code?: string
          level?: Database["public"]["Enums"]["credit_level"]
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "questionnaire_questions_criterion_code_fkey"
            columns: ["criterion_code"]
            isOneToOne: false
            referencedRelation: "criteria"
            referencedColumns: ["code"]
          },
        ]
      }
      questionnaire_responses: {
        Row: {
          answers: Json
          case_id: string
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          answers?: Json
          case_id: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          answers?: Json
          case_id?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "questionnaire_responses_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: true
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_sheets: {
        Row: {
          assessor_id: string
          board_seen_at: string | null
          case_id: string
          estimate_lower: number | null
          estimate_upper: number | null
          overall_note: string
          ready_at: string | null
          submitted_at: string | null
        }
        Insert: {
          assessor_id: string
          board_seen_at?: string | null
          case_id: string
          estimate_lower?: number | null
          estimate_upper?: number | null
          overall_note?: string
          ready_at?: string | null
          submitted_at?: string | null
        }
        Update: {
          assessor_id?: string
          board_seen_at?: string | null
          case_id?: string
          estimate_lower?: number | null
          estimate_upper?: number | null
          overall_note?: string
          ready_at?: string | null
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_sheets_assessor_id_fkey"
            columns: ["assessor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_sheets_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      ratings: {
        Row: {
          assessor_id: string
          case_id: string
          criterion_id: string
          note: string
          updated_at: string
          value_lower: string | null
          value_upper: string | null
        }
        Insert: {
          assessor_id?: string
          case_id: string
          criterion_id: string
          note?: string
          updated_at?: string
          value_lower?: string | null
          value_upper?: string | null
        }
        Update: {
          assessor_id?: string
          case_id?: string
          criterion_id?: string
          note?: string
          updated_at?: string
          value_lower?: string | null
          value_upper?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ratings_assessor_id_fkey"
            columns: ["assessor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ratings_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ratings_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "criteria"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          case_id: string
          chair_note: string | null
          endorsed_at: string | null
          endorsed_by: string | null
          logged_at: string | null
          logged_by: string | null
          office_note: string | null
          sections: Json
          status: string
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          case_id: string
          chair_note?: string | null
          endorsed_at?: string | null
          endorsed_by?: string | null
          logged_at?: string | null
          logged_by?: string | null
          office_note?: string | null
          sections?: Json
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          case_id?: string
          chair_note?: string | null
          endorsed_at?: string | null
          endorsed_by?: string | null
          logged_at?: string | null
          logged_by?: string | null
          office_note?: string | null
          sections?: Json
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: true
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_endorsed_by_fkey"
            columns: ["endorsed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_logged_by_fkey"
            columns: ["logged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_assignments: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_assignments_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      standard_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          section: string
          uses: number
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          section: string
          uses?: number
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          section?: string
          uses?: number
        }
        Relationships: []
      }
      tasks: {
        Row: {
          ai_assisted: boolean
          assignee_id: string
          case_id: string
          created_at: string
          detail: string | null
          due_on: string | null
          id: string
          kind: string
          link: string | null
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        Insert: {
          ai_assisted?: boolean
          assignee_id: string
          case_id: string
          created_at?: string
          detail?: string | null
          due_on?: string | null
          id?: string
          kind?: string
          link?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          ai_assisted?: boolean
          assignee_id?: string
          case_id?: string
          created_at?: string
          detail?: string | null
          due_on?: string | null
          id?: string
          kind?: string
          link?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_settings: {
        Row: {
          deadlines: Json
          holders: Json
          id: number
          portfolio_weeks: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          deadlines?: Json
          holders?: Json
          id?: number
          portfolio_weeks?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          deadlines?: Json
          holders?: Json
          id?: number
          portfolio_weeks?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workflow_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      server_review_input: { Args: { p_attempt: string }; Returns: Json }
      server_record_review: { Args: { p_attempt: string; p_error: string; p_model: string; p_review: Json; p_status: string }; Returns: undefined }
      student_interrupt_interview: { Args: { p_activity: Json; p_attempt: string; p_model: string; p_progress: Json; p_talked: number; p_transcript: Json; p_usage: Json; p_video_bytes: number; p_video_parts: number; p_video_type: string; p_voice: string }; Returns: Json }
      server_student_names: { Args: { p_attempt: string }; Returns: Json }
      server_record_face_check: { Args: { p_at: number; p_attempt: string; p_note: string; p_score: number }; Returns: undefined }
      advisor_setup_ai_interview: { Args: { p_case: string; p_days: number | null; p_minutes: number }; Returns: undefined }
      advisor_reopen_ai_interview: { Args: { p_case: string; p_days: number | null; p_note: string }; Returns: undefined }
      student_begin_interview: { Args: { p_case: string }; Returns: string }
      server_record_id_check: { Args: { p_attempt: string; p_result: Json }; Returns: Json }
      server_interview_script: { Args: { p_attempt: string }; Returns: Json }
      student_explain_id: { Args: { p_attempt: string; p_explanation: string }; Returns: undefined }
      student_start_call: { Args: { p_attempt: string }; Returns: Json }
      student_save_interview: { Args: { p_activity: Json; p_attempt: string; p_model: string; p_progress: Json; p_talked: number; p_transcript: Json; p_usage: Json; p_video_bytes: number; p_video_parts: number; p_video_type: string; p_voice: string }; Returns: undefined }
      board_place_question: { Args: { p_question: string; p_slot: string }; Returns: undefined }
      board_flag_question: { Args: { p_discuss: boolean; p_question: string }; Returns: undefined }
      board_seen: { Args: { p_case: string }; Returns: undefined }
      assessor_lock_questions: { Args: { p_case: string }; Returns: undefined }
      assessor_unlock_questions: { Args: { p_case: string }; Returns: undefined }
      assessor_plan_meeting: { Args: { p_at: string | null; p_case: string; p_link: string; p_note: string }; Returns: undefined }
      assessor_ask_settle: { Args: { p_case: string; p_reason: string }; Returns: undefined }
      office_settle_questions: { Args: { p_case: string; p_note: string }; Returns: undefined }
      office_reopen_questions: { Args: { p_case: string; p_reason: string }; Returns: undefined }
      admin_ai_usage: {
        Args: never
        Returns: {
          cost: number
          created_at: string
          duration_ms: number
          feature: string
          human_action: string
          id: string
          masked_count: number
          model: string
          person: string
          reference: string
          status: string
          tokens_in: number
          tokens_out: number
        }[]
      }
      admin_case_status: {
        Args: never
        Returns: {
          advisor: string
          due_on: string
          pathway: string
          program: string
          reference: string
          stage: Database["public"]["Enums"]["case_stage"]
          started_on: string
          student: string
          updated_at: string
        }[]
      }
      admin_case_files: { Args: { p_case: string }; Returns: string[] }
      admin_delete_snapshot: { Args: { p_snapshot: string }; Returns: string[] }
      admin_erase_case: { Args: { p_case: string }; Returns: undefined }
      admin_delete_student: { Args: { p_user: string }; Returns: undefined }
      admin_student_cases: { Args: { p_user: string }; Returns: string[] }
      admin_test_students: {
        Args: never
        Returns: {
          case_id: string | null
          created_at: string
          email: string
          id: string
          last_sign_in_at: string | null
          must_change_password: boolean
          name: string
          password_set_at: string | null
          reference: string | null
          stage: Database["public"]["Enums"]["case_stage"] | null
        }[]
      }
      account_status: {
        Args: { p_ids: string[] }
        Returns: { id: string; last_sign_in_at: string | null; must_change_password: boolean; password_set_at: string | null }[]
      }
      advisor_set_degree_works: { Args: { p_case: string; p_name: string; p_path: string; p_text: string }; Returns: string | null }
      advisor_update_case: {
        Args: { p_case: string; p_courses: string[]; p_email: string; p_full_name: string; p_lower: number; p_pathway: string; p_program: string; p_reason: string; p_upper: number }
        Returns: undefined
      }
      admin_restore_replaces: {
        Args: { p_snapshot: string }
        Returns: { id: string; reference: string; stage: Database["public"]["Enums"]["case_stage"] }[]
      }
      admin_restore_snapshot: { Args: { p_snapshot: string }; Returns: string }
      admin_snapshot_case: { Args: { p_case: string; p_label: string }; Returns: string }
      admin_snapshot_files: { Args: { p_snapshot: string }; Returns: string[] }
      admin_snapshots: {
        Args: never
        Returns: {
          built_in: boolean
          created_at: string
          files: number
          id: string
          label: string
          reference: string
          rows: number
          stage: Database["public"]["Enums"]["case_stage"]
          student: string
          taken_by: string
        }[]
      }
      admin_test_cases: {
        Args: never
        Returns: {
          email: string
          files: number
          id: string
          pathway: string
          reference: string
          stage: Database["public"]["Enums"]["case_stage"]
          student: string
          updated_at: string
        }[]
      }
      admin_create_person: {
        Args: {
          p_email: string
          p_full_name: string
          p_password: string
          p_roles: Database["public"]["Enums"]["app_role"][]
        }
        Returns: string
      }
      admin_delete_person: { Args: { p_user: string }; Returns: undefined }
      admin_list_people: {
        Args: never
        Returns: {
          active: boolean
          can_sign_in: boolean
          created_at: string
          email: string
          full_name: string
          id: string
          last_sign_in_at: string
          must_change_password: boolean
          roles: Database["public"]["Enums"]["app_role"][]
        }[]
      }
      admin_reset_password: {
        Args: { p_password: string; p_user: string }
        Returns: undefined
      }
      admin_set_active: {
        Args: { p_active: boolean; p_user: string }
        Returns: undefined
      }
      admin_set_roles: {
        Args: {
          p_roles: Database["public"]["Enums"]["app_role"][]
          p_user: string
        }
        Returns: undefined
      }
      admin_sign_out_everywhere: {
        Args: { p_user: string }
        Returns: undefined
      }
      admin_update_person: {
        Args: { p_email: string; p_full_name: string; p_user: string }
        Returns: undefined
      }
      advisor_add_student: {
        Args: {
          p_courses: string[]
          p_email: string
          p_full_name: string
          p_lower: number
          p_password: string
          p_pathway: string
          p_program: string
          p_upper: number
        }
        Returns: string
      }
      advisor_book_interview: {
        Args: {
          p_at: string
          p_case: string
          p_minutes: number
          p_mode: Database["public"]["Enums"]["interview_mode"]
        }
        Returns: undefined
      }
      advisor_claim_case: { Args: { p_case: string }; Returns: undefined }
      advisor_confirm_identity: {
        Args: { p_case: string; p_method: string; p_status: string }
        Returns: undefined
      }
      advisor_credit_step: {
        Args: { p_case: string; p_step: string }
        Returns: undefined
      }
      advisor_decide_extension: {
        Args: { p_approve: boolean; p_extension: string }
        Returns: undefined
      }
      advisor_log_report: { Args: { p_case: string }; Returns: undefined }
      advisor_recommend: {
        Args: { p_case: string; p_note: string; p_recommendation: string }
        Returns: undefined
      }
      advisor_record_credit_room: {
        Args: {
          p_case: string
          p_has_room: boolean
          p_lower: number
          p_note: string
          p_upper: number
        }
        Returns: undefined
      }
      advisor_release_feedback: {
        Args: { p_case: string; p_summary: string }
        Returns: undefined
      }
      advisor_send_for_approval: {
        Args: { p_case: string; p_note: string }
        Returns: undefined
      }
      advisor_update_onboarding: {
        Args: { p_case: string; p_fee: boolean; p_registered: boolean }
        Returns: undefined
      }
      assessor_chair_decide: {
        Args: { p_case: string; p_note: string; p_submit: boolean }
        Returns: undefined
      }
      assessor_complete_interview: {
        Args: { p_case: string }
        Returns: undefined
      }
      assessor_ready: { Args: { p_case: string }; Returns: undefined }
      assessor_send_to_chair: { Args: { p_case: string }; Returns: undefined }
      assessor_set_award: {
        Args: {
          p_case: string
          p_courses: string[]
          p_lower: number
          p_reason: string
          p_upper: number
        }
        Returns: undefined
      }
      assessor_submit_ratings: { Args: { p_case: string }; Returns: undefined }
      complete_password_change: { Args: never; Returns: undefined }
      director_update_concern: {
        Args: { p_concern: string; p_resolution: string; p_status: string }
        Returns: undefined
      }
      my_result: {
        Args: { p_case: string }
        Returns: {
          final_courses: string[]
          final_lower: number
          final_upper: number
          ratings: Json
          released_at: string
          report: Json
        }[]
      }
      office_approve: {
        Args: { p_approve: boolean; p_case: string; p_note: string }
        Returns: undefined
      }
      office_assign: {
        Args: {
          p_case: string
          p_chair: string
          p_note: string
          p_writer: string
        }
        Returns: undefined
      }
      submit_plar_request: {
        Args: { p_full_name: string; p_email: string; p_student_number: string; p_program: string; p_pathway: string; p_courses: string[]; p_lower: number; p_upper: number; p_note: string }
        Returns: undefined
      }
      advisor_accept_request: {
        Args: { p_request: string; p_email: string; p_full_name: string; p_student_number: string; p_password: string; p_program: string; p_pathway: string; p_courses: string[]; p_lower: number; p_upper: number }
        Returns: string
      }
      advisor_decline_request: { Args: { p_request: string; p_reason: string }; Returns: undefined }
      admin_set_program_advisor: { Args: { p_program: string; p_advisor: string | null }; Returns: undefined }
      admin_delete_request: { Args: { p_request: string }; Returns: undefined }
      office_reassign: {
        Args: {
          p_case: string
          p_chair: string
          p_note: string
          p_writer: string
        }
        Returns: undefined
      }
      office_decide: {
        Args: {
          p_case: string
          p_courses: string[]
          p_lower: number
          p_reason: string
          p_upper: number
        }
        Returns: undefined
      }
      office_release: { Args: { p_case: string }; Returns: undefined }
      office_review_report: {
        Args: { p_case: string; p_endorse: boolean; p_note: string }
        Returns: undefined
      }
      raise_concern: {
        Args: { p_case: string; p_detail: string; p_kind: string }
        Returns: undefined
      }
      rating_progress: { Args: { p_case: string }; Returns: number }
      student_choose: {
        Args: { p_case: string; p_proceed: boolean }
        Returns: undefined
      }
      student_send_new_resume: { Args: { p_case: string }; Returns: undefined }
      student_mark_comment: {
        Args: { p_comment: string; p_done: boolean }
        Returns: undefined
      }
      student_request_extension: {
        Args: { p_case: string; p_reason: string; p_weeks: number }
        Returns: undefined
      }
      student_request_feedback: {
        Args: { p_case: string; p_note: string }
        Returns: undefined
      }
      student_sign_statement: {
        Args: { p_case: string; p_name: string }
        Returns: undefined
      }
      student_start_case: {
        Args: {
          p_courses: string[]
          p_lower: number
          p_pathway: string
          p_program: string
          p_upper: number
        }
        Returns: string
      }
      student_submit_final: { Args: { p_case: string }; Returns: undefined }
      student_submit_questionnaire: {
        Args: { p_case: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "student"
        | "advisor"
        | "assessor"
        | "manager"
        | "director"
        | "admin"
      assessor_role: "chair" | "writer"
      case_stage:
        | "intake"
        | "readiness"
        | "onboarding"
        | "portfolio"
        | "feedback"
        | "approval"
        | "assessment"
        | "interview"
        | "report"
        | "review"
        | "decision"
        | "credit"
        | "closed"
      credit_level: "lower" | "upper"
      interview_mode: "built_in" | "zoom" | "phone" | "ai"
      task_status: "todo" | "ready" | "due_soon" | "review" | "waiting" | "done"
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
      app_role: [
        "student",
        "advisor",
        "assessor",
        "manager",
        "director",
        "admin",
      ],
      assessor_role: ["chair", "writer"],
      case_stage: [
        "intake",
        "readiness",
        "onboarding",
        "portfolio",
        "feedback",
        "approval",
        "assessment",
        "interview",
        "report",
        "review",
        "decision",
        "credit",
        "closed",
      ],
      credit_level: ["lower", "upper"],
      interview_mode: ["built_in", "zoom", "phone", "ai"],
      task_status: ["todo", "ready", "due_soon", "review", "waiting", "done"],
    },
  },
} as const

