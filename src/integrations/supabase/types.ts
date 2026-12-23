export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  _analytics: {
    Tables: {
      alert_queries: {
        Row: {
          cron: string | null
          description: string | null
          id: number
          inserted_at: string
          language: string | null
          name: string | null
          query: string | null
          slack_hook_url: string | null
          source_mapping: Json | null
          token: string | null
          updated_at: string
          user_id: number | null
          webhook_notification_url: string | null
        }
        Insert: {
          cron?: string | null
          description?: string | null
          id?: number
          inserted_at: string
          language?: string | null
          name?: string | null
          query?: string | null
          slack_hook_url?: string | null
          source_mapping?: Json | null
          token?: string | null
          updated_at: string
          user_id?: number | null
          webhook_notification_url?: string | null
        }
        Update: {
          cron?: string | null
          description?: string | null
          id?: number
          inserted_at?: string
          language?: string | null
          name?: string | null
          query?: string | null
          slack_hook_url?: string | null
          source_mapping?: Json | null
          token?: string | null
          updated_at?: string
          user_id?: number | null
          webhook_notification_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alert_queries_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      alert_queries_backends: {
        Row: {
          alert_query_id: number | null
          backend_id: number | null
          id: number
        }
        Insert: {
          alert_query_id?: number | null
          backend_id?: number | null
          id?: number
        }
        Update: {
          alert_query_id?: number | null
          backend_id?: number | null
          id?: number
        }
        Relationships: [
          {
            foreignKeyName: "alert_queries_backends_alert_query_id_fkey"
            columns: ["alert_query_id"]
            referencedRelation: "alert_queries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_queries_backends_backend_id_fkey"
            columns: ["backend_id"]
            referencedRelation: "backends"
            referencedColumns: ["id"]
          },
        ]
      }
      backends: {
        Row: {
          config: Json | null
          config_encrypted: string | null
          default_ingest: boolean | null
          description: string | null
          id: number
          inserted_at: string
          metadata: Json | null
          name: string | null
          token: string
          type: string | null
          updated_at: string
          user_id: number | null
        }
        Insert: {
          config?: Json | null
          config_encrypted?: string | null
          default_ingest?: boolean | null
          description?: string | null
          id?: number
          inserted_at: string
          metadata?: Json | null
          name?: string | null
          token: string
          type?: string | null
          updated_at: string
          user_id?: number | null
        }
        Update: {
          config?: Json | null
          config_encrypted?: string | null
          default_ingest?: boolean | null
          description?: string | null
          id?: number
          inserted_at?: string
          metadata?: Json | null
          name?: string | null
          token?: string
          type?: string | null
          updated_at?: string
          user_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "backends_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_accounts: {
        Row: {
          custom_invoice_fields: Json[] | null
          default_payment_method: string | null
          id: number
          inserted_at: string
          latest_successful_stripe_session: Json | null
          lifetime_plan: boolean
          lifetime_plan_invoice: string | null
          "lifetime_plan?": boolean | null
          stripe_customer: string | null
          stripe_invoices: Json | null
          stripe_subscriptions: Json | null
          updated_at: string
          user_id: number | null
        }
        Insert: {
          custom_invoice_fields?: Json[] | null
          default_payment_method?: string | null
          id?: number
          inserted_at: string
          latest_successful_stripe_session?: Json | null
          lifetime_plan?: boolean
          lifetime_plan_invoice?: string | null
          "lifetime_plan?"?: boolean | null
          stripe_customer?: string | null
          stripe_invoices?: Json | null
          stripe_subscriptions?: Json | null
          updated_at: string
          user_id?: number | null
        }
        Update: {
          custom_invoice_fields?: Json[] | null
          default_payment_method?: string | null
          id?: number
          inserted_at?: string
          latest_successful_stripe_session?: Json | null
          lifetime_plan?: boolean
          lifetime_plan_invoice?: string | null
          "lifetime_plan?"?: boolean | null
          stripe_customer?: string | null
          stripe_invoices?: Json | null
          stripe_subscriptions?: Json | null
          updated_at?: string
          user_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_accounts_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_counts: {
        Row: {
          count: number | null
          id: number
          inserted_at: string
          node: string | null
          source_id: number | null
          updated_at: string
          user_id: number | null
        }
        Insert: {
          count?: number | null
          id?: number
          inserted_at: string
          node?: string | null
          source_id?: number | null
          updated_at: string
          user_id?: number | null
        }
        Update: {
          count?: number | null
          id?: number
          inserted_at?: string
          node?: string | null
          source_id?: number | null
          updated_at?: string
          user_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_counts_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      endpoint_queries: {
        Row: {
          backend_id: number | null
          cache_duration_seconds: number | null
          description: string | null
          enable_auth: boolean | null
          id: number
          inserted_at: string
          labels: string | null
          language: string
          max_limit: number | null
          name: string | null
          proactive_requerying_seconds: number | null
          query: string | null
          redact_pii: boolean
          sandbox_query_id: number | null
          sandboxable: boolean | null
          source_mapping: Json
          token: string | null
          updated_at: string
          user_id: number | null
        }
        Insert: {
          backend_id?: number | null
          cache_duration_seconds?: number | null
          description?: string | null
          enable_auth?: boolean | null
          id?: number
          inserted_at: string
          labels?: string | null
          language: string
          max_limit?: number | null
          name?: string | null
          proactive_requerying_seconds?: number | null
          query?: string | null
          redact_pii?: boolean
          sandbox_query_id?: number | null
          sandboxable?: boolean | null
          source_mapping?: Json
          token?: string | null
          updated_at: string
          user_id?: number | null
        }
        Update: {
          backend_id?: number | null
          cache_duration_seconds?: number | null
          description?: string | null
          enable_auth?: boolean | null
          id?: number
          inserted_at?: string
          labels?: string | null
          language?: string
          max_limit?: number | null
          name?: string | null
          proactive_requerying_seconds?: number | null
          query?: string | null
          redact_pii?: boolean
          sandbox_query_id?: number | null
          sandboxable?: boolean | null
          source_mapping?: Json
          token?: string | null
          updated_at?: string
          user_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_queries_backend_id_fkey"
            columns: ["backend_id"]
            referencedRelation: "backends"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_queries_sandbox_query_id_fkey"
            columns: ["sandbox_query_id"]
            referencedRelation: "endpoint_queries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_queries_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      log_events_1ebeba70_2c72_4b02_8a0f_5746ad6b072e: {
        Row: {
          body: Json | null
          event_message: string | null
          id: string
          timestamp: string | null
        }
        Insert: {
          body?: Json | null
          event_message?: string | null
          id: string
          timestamp?: string | null
        }
        Update: {
          body?: Json | null
          event_message?: string | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      log_events_273d3320_b244_42e8_8dff_faf348b29274: {
        Row: {
          body: Json | null
          event_message: string | null
          id: string
          timestamp: string | null
        }
        Insert: {
          body?: Json | null
          event_message?: string | null
          id: string
          timestamp?: string | null
        }
        Update: {
          body?: Json | null
          event_message?: string | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      log_events_2e02f0c8_3ba6_499b_86b8_af5bd0989029: {
        Row: {
          body: Json | null
          event_message: string | null
          id: string
          timestamp: string | null
        }
        Insert: {
          body?: Json | null
          event_message?: string | null
          id: string
          timestamp?: string | null
        }
        Update: {
          body?: Json | null
          event_message?: string | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      log_events_31754d4d_8b53_4362_a051_a6eec9357746: {
        Row: {
          body: Json | null
          event_message: string | null
          id: string
          timestamp: string | null
        }
        Insert: {
          body?: Json | null
          event_message?: string | null
          id: string
          timestamp?: string | null
        }
        Update: {
          body?: Json | null
          event_message?: string | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      log_events_55283cd0_6465_4e6c_8d71_593aa93d84aa: {
        Row: {
          body: Json | null
          event_message: string | null
          id: string
          timestamp: string | null
        }
        Insert: {
          body?: Json | null
          event_message?: string | null
          id: string
          timestamp?: string | null
        }
        Update: {
          body?: Json | null
          event_message?: string | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      log_events_6024827e_5c08_4776_b0c3_69e7356db65f: {
        Row: {
          body: Json | null
          event_message: string | null
          id: string
          timestamp: string | null
        }
        Insert: {
          body?: Json | null
          event_message?: string | null
          id: string
          timestamp?: string | null
        }
        Update: {
          body?: Json | null
          event_message?: string | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      log_events_a784006e_7b2b_4df0_8335_cacc24911b97: {
        Row: {
          body: Json | null
          event_message: string | null
          id: string
          timestamp: string | null
        }
        Insert: {
          body?: Json | null
          event_message?: string | null
          id: string
          timestamp?: string | null
        }
        Update: {
          body?: Json | null
          event_message?: string | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      log_events_d4a6082a_39cf_46a3_b5b8_a910e71935b4: {
        Row: {
          body: Json | null
          event_message: string | null
          id: string
          timestamp: string | null
        }
        Insert: {
          body?: Json | null
          event_message?: string | null
          id: string
          timestamp?: string | null
        }
        Update: {
          body?: Json | null
          event_message?: string | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      log_events_f57f3f54_a667_4ccc_bb01_5ddf47c8a7b7: {
        Row: {
          body: Json | null
          event_message: string | null
          id: string
          timestamp: string | null
        }
        Insert: {
          body?: Json | null
          event_message?: string | null
          id: string
          timestamp?: string | null
        }
        Update: {
          body?: Json | null
          event_message?: string | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      oauth_access_grants: {
        Row: {
          application_id: number | null
          expires_in: number
          id: number
          inserted_at: string
          redirect_uri: string
          resource_owner_id: number
          revoked_at: string | null
          scopes: string | null
          token: string
        }
        Insert: {
          application_id?: number | null
          expires_in: number
          id?: number
          inserted_at: string
          redirect_uri: string
          resource_owner_id: number
          revoked_at?: string | null
          scopes?: string | null
          token: string
        }
        Update: {
          application_id?: number | null
          expires_in?: number
          id?: number
          inserted_at?: string
          redirect_uri?: string
          resource_owner_id?: number
          revoked_at?: string | null
          scopes?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_access_grants_application_id_fkey"
            columns: ["application_id"]
            referencedRelation: "oauth_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_access_tokens: {
        Row: {
          application_id: number | null
          description: string | null
          expires_in: number | null
          id: number
          inserted_at: string
          previous_refresh_token: string
          refresh_token: string | null
          resource_owner_id: number | null
          revoked_at: string | null
          scopes: string | null
          token: string
          updated_at: string
        }
        Insert: {
          application_id?: number | null
          description?: string | null
          expires_in?: number | null
          id?: number
          inserted_at: string
          previous_refresh_token?: string
          refresh_token?: string | null
          resource_owner_id?: number | null
          revoked_at?: string | null
          scopes?: string | null
          token: string
          updated_at: string
        }
        Update: {
          application_id?: number | null
          description?: string | null
          expires_in?: number | null
          id?: number
          inserted_at?: string
          previous_refresh_token?: string
          refresh_token?: string | null
          resource_owner_id?: number | null
          revoked_at?: string | null
          scopes?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_access_tokens_application_id_fkey"
            columns: ["application_id"]
            referencedRelation: "oauth_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_applications: {
        Row: {
          id: number
          inserted_at: string
          name: string
          owner_id: number
          redirect_uri: string
          scopes: string
          secret: string
          uid: string
          updated_at: string
        }
        Insert: {
          id?: number
          inserted_at: string
          name: string
          owner_id: number
          redirect_uri: string
          scopes?: string
          secret?: string
          uid: string
          updated_at: string
        }
        Update: {
          id?: number
          inserted_at?: string
          name?: string
          owner_id?: number
          redirect_uri?: string
          scopes?: string
          secret?: string
          uid?: string
          updated_at?: string
        }
        Relationships: []
      }
      partner_users: {
        Row: {
          id: number
          partner_id: number | null
          upgraded: boolean
          user_id: number | null
        }
        Insert: {
          id?: number
          partner_id?: number | null
          upgraded?: boolean
          user_id?: number | null
        }
        Update: {
          id?: number
          partner_id?: number | null
          upgraded?: boolean
          user_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_users_partner_id_fkey"
            columns: ["partner_id"]
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_users_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          id: number
          name: string | null
          token: string | null
        }
        Insert: {
          id?: number
          name?: string | null
          token?: string | null
        }
        Update: {
          id?: number
          name?: string | null
          token?: string | null
        }
        Relationships: []
      }
      payment_methods: {
        Row: {
          brand: string | null
          customer_id: string | null
          exp_month: number | null
          exp_year: number | null
          id: number
          inserted_at: string
          last_four: string | null
          price_id: string | null
          stripe_id: string | null
          updated_at: string
        }
        Insert: {
          brand?: string | null
          customer_id?: string | null
          exp_month?: number | null
          exp_year?: number | null
          id?: number
          inserted_at: string
          last_four?: string | null
          price_id?: string | null
          stripe_id?: string | null
          updated_at: string
        }
        Update: {
          brand?: string | null
          customer_id?: string | null
          exp_month?: number | null
          exp_year?: number | null
          id?: number
          inserted_at?: string
          last_four?: string | null
          price_id?: string | null
          stripe_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_methods_customer_id_fkey"
            columns: ["customer_id"]
            referencedRelation: "billing_accounts"
            referencedColumns: ["stripe_customer"]
          },
        ]
      }
      plans: {
        Row: {
          id: number
          inserted_at: string
          limit_alert_freq: number | null
          limit_rate_limit: number | null
          limit_saved_search_limit: number | null
          limit_source_fields_limit: number | null
          limit_source_rate_limit: number | null
          limit_source_ttl: number | null
          limit_sources: number | null
          limit_team_users_limit: number | null
          name: string | null
          period: string | null
          price: number | null
          stripe_id: string | null
          type: string | null
          updated_at: string
        }
        Insert: {
          id?: number
          inserted_at: string
          limit_alert_freq?: number | null
          limit_rate_limit?: number | null
          limit_saved_search_limit?: number | null
          limit_source_fields_limit?: number | null
          limit_source_rate_limit?: number | null
          limit_source_ttl?: number | null
          limit_sources?: number | null
          limit_team_users_limit?: number | null
          name?: string | null
          period?: string | null
          price?: number | null
          stripe_id?: string | null
          type?: string | null
          updated_at: string
        }
        Update: {
          id?: number
          inserted_at?: string
          limit_alert_freq?: number | null
          limit_rate_limit?: number | null
          limit_saved_search_limit?: number | null
          limit_source_fields_limit?: number | null
          limit_source_rate_limit?: number | null
          limit_source_ttl?: number | null
          limit_sources?: number | null
          limit_team_users_limit?: number | null
          name?: string | null
          period?: string | null
          price?: number | null
          stripe_id?: string | null
          type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      rules: {
        Row: {
          backend_id: number | null
          id: number
          inserted_at: string
          lql_filters: string
          lql_string: string
          regex: string | null
          regex_struct: string | null
          sink: string | null
          source_id: number
          token: string | null
          updated_at: string
        }
        Insert: {
          backend_id?: number | null
          id?: number
          inserted_at: string
          lql_filters?: string
          lql_string?: string
          regex?: string | null
          regex_struct?: string | null
          sink?: string | null
          source_id: number
          token?: string | null
          updated_at: string
        }
        Update: {
          backend_id?: number | null
          id?: number
          inserted_at?: string
          lql_filters?: string
          lql_string?: string
          regex?: string | null
          regex_struct?: string | null
          sink?: string | null
          source_id?: number
          token?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rules_backend_id_fkey"
            columns: ["backend_id"]
            referencedRelation: "backends"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rules_sink_fkey"
            columns: ["sink"]
            referencedRelation: "sources"
            referencedColumns: ["token"]
          },
          {
            foreignKeyName: "rules_source_id_fkey"
            columns: ["source_id"]
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_search_counters: {
        Row: {
          granularity: string
          id: number
          non_tailing_count: number | null
          saved_search_id: number
          tailing_count: number | null
          timestamp: string
        }
        Insert: {
          granularity?: string
          id?: number
          non_tailing_count?: number | null
          saved_search_id: number
          tailing_count?: number | null
          timestamp: string
        }
        Update: {
          granularity?: string
          id?: number
          non_tailing_count?: number | null
          saved_search_id?: number
          tailing_count?: number | null
          timestamp?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_search_counters_saved_search_id_fkey"
            columns: ["saved_search_id"]
            referencedRelation: "saved_searches"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_searches: {
        Row: {
          id: number
          inserted_at: string
          lql_charts: Json | null
          lql_filters: Json | null
          querystring: string | null
          saved_by_user: boolean | null
          source_id: number | null
          tailing: boolean
          "tailing?": boolean
          updated_at: string
        }
        Insert: {
          id?: number
          inserted_at: string
          lql_charts?: Json | null
          lql_filters?: Json | null
          querystring?: string | null
          saved_by_user?: boolean | null
          source_id?: number | null
          tailing?: boolean
          "tailing?"?: boolean
          updated_at: string
        }
        Update: {
          id?: number
          inserted_at?: string
          lql_charts?: Json | null
          lql_filters?: Json | null
          querystring?: string | null
          saved_by_user?: boolean | null
          source_id?: number | null
          tailing?: boolean
          "tailing?"?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_searches_source_id_fkey"
            columns: ["source_id"]
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      schema_migrations: {
        Row: {
          inserted_at: string | null
          version: number
        }
        Insert: {
          inserted_at?: string | null
          version: number
        }
        Update: {
          inserted_at?: string | null
          version?: number
        }
        Relationships: []
      }
      source_backends: {
        Row: {
          config: Json | null
          id: number
          inserted_at: string
          source_id: number | null
          type: string | null
          updated_at: string
        }
        Insert: {
          config?: Json | null
          id?: number
          inserted_at: string
          source_id?: number | null
          type?: string | null
          updated_at: string
        }
        Update: {
          config?: Json | null
          id?: number
          inserted_at?: string
          source_id?: number | null
          type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "source_backends_source_id_fkey"
            columns: ["source_id"]
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      source_schemas: {
        Row: {
          bigquery_schema: string | null
          id: number
          inserted_at: string
          schema_flat_map: string | null
          source_id: number | null
          updated_at: string
        }
        Insert: {
          bigquery_schema?: string | null
          id?: number
          inserted_at: string
          schema_flat_map?: string | null
          source_id?: number | null
          updated_at: string
        }
        Update: {
          bigquery_schema?: string | null
          id?: number
          inserted_at?: string
          schema_flat_map?: string | null
          source_id?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "source_schemas_source_id_fkey"
            columns: ["source_id"]
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      sources: {
        Row: {
          api_quota: number
          bigquery_clustering_fields: string | null
          bigquery_schema: string | null
          bigquery_table_ttl: number | null
          bq_storage_write_api: boolean | null
          bq_table_partition_type: string | null
          custom_event_message_keys: string | null
          default_ingest_backend_enabled: boolean | null
          disable_tailing: boolean | null
          drop_lql_filters: string
          drop_lql_string: string | null
          favorite: boolean
          id: number
          inserted_at: string
          lock_schema: boolean | null
          log_events_updated_at: string | null
          name: string | null
          notifications: Json
          notifications_every: number | null
          public_token: string | null
          service_name: string | null
          slack_hook_url: string | null
          suggested_keys: string | null
          token: string
          transform_copy_fields: string | null
          updated_at: string
          user_id: number
          v2_pipeline: boolean | null
          validate_schema: boolean | null
          webhook_notification_url: string | null
        }
        Insert: {
          api_quota?: number
          bigquery_clustering_fields?: string | null
          bigquery_schema?: string | null
          bigquery_table_ttl?: number | null
          bq_storage_write_api?: boolean | null
          bq_table_partition_type?: string | null
          custom_event_message_keys?: string | null
          default_ingest_backend_enabled?: boolean | null
          disable_tailing?: boolean | null
          drop_lql_filters?: string
          drop_lql_string?: string | null
          favorite?: boolean
          id?: number
          inserted_at: string
          lock_schema?: boolean | null
          log_events_updated_at?: string | null
          name?: string | null
          notifications?: Json
          notifications_every?: number | null
          public_token?: string | null
          service_name?: string | null
          slack_hook_url?: string | null
          suggested_keys?: string | null
          token: string
          transform_copy_fields?: string | null
          updated_at: string
          user_id: number
          v2_pipeline?: boolean | null
          validate_schema?: boolean | null
          webhook_notification_url?: string | null
        }
        Update: {
          api_quota?: number
          bigquery_clustering_fields?: string | null
          bigquery_schema?: string | null
          bigquery_table_ttl?: number | null
          bq_storage_write_api?: boolean | null
          bq_table_partition_type?: string | null
          custom_event_message_keys?: string | null
          default_ingest_backend_enabled?: boolean | null
          disable_tailing?: boolean | null
          drop_lql_filters?: string
          drop_lql_string?: string | null
          favorite?: boolean
          id?: number
          inserted_at?: string
          lock_schema?: boolean | null
          log_events_updated_at?: string | null
          name?: string | null
          notifications?: Json
          notifications_every?: number | null
          public_token?: string | null
          service_name?: string | null
          slack_hook_url?: string | null
          suggested_keys?: string | null
          token?: string
          transform_copy_fields?: string | null
          updated_at?: string
          user_id?: number
          v2_pipeline?: boolean | null
          validate_schema?: boolean | null
          webhook_notification_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sources_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sources_backends: {
        Row: {
          backend_id: number | null
          id: number
          source_id: number | null
        }
        Insert: {
          backend_id?: number | null
          id?: number
          source_id?: number | null
        }
        Update: {
          backend_id?: number | null
          id?: number
          source_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sources_backends_backend_id_fkey"
            columns: ["backend_id"]
            referencedRelation: "backends"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sources_backends_source_id_fkey"
            columns: ["source_id"]
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      system_metrics: {
        Row: {
          all_logs_logged: number | null
          id: number
          inserted_at: string
          node: string | null
          updated_at: string
        }
        Insert: {
          all_logs_logged?: number | null
          id?: number
          inserted_at: string
          node?: string | null
          updated_at: string
        }
        Update: {
          all_logs_logged?: number | null
          id?: number
          inserted_at?: string
          node?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      team_users: {
        Row: {
          email: string | null
          email_me_product: boolean
          email_preferred: string | null
          id: number
          image: string | null
          inserted_at: string
          name: string | null
          phone: string | null
          preferences: Json | null
          provider: string | null
          provider_uid: string | null
          team_id: number | null
          token: string | null
          updated_at: string
          valid_google_account: boolean
        }
        Insert: {
          email?: string | null
          email_me_product?: boolean
          email_preferred?: string | null
          id?: number
          image?: string | null
          inserted_at: string
          name?: string | null
          phone?: string | null
          preferences?: Json | null
          provider?: string | null
          provider_uid?: string | null
          team_id?: number | null
          token?: string | null
          updated_at: string
          valid_google_account?: boolean
        }
        Update: {
          email?: string | null
          email_me_product?: boolean
          email_preferred?: string | null
          id?: number
          image?: string | null
          inserted_at?: string
          name?: string | null
          phone?: string | null
          preferences?: Json | null
          provider?: string | null
          provider_uid?: string | null
          team_id?: number | null
          token?: string | null
          updated_at?: string
          valid_google_account?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "team_users_team_id_fkey"
            columns: ["team_id"]
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          id: number
          inserted_at: string
          name: string | null
          token: string | null
          updated_at: string
          user_id: number | null
        }
        Insert: {
          id?: number
          inserted_at: string
          name?: string | null
          token?: string | null
          updated_at: string
          user_id?: number | null
        }
        Update: {
          id?: number
          inserted_at?: string
          name?: string | null
          token?: string | null
          updated_at?: string
          user_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          admin: boolean
          api_key: string
          api_quota: number
          bigquery_dataset_id: string | null
          bigquery_dataset_location: string | null
          bigquery_enable_managed_service_accounts: boolean | null
          bigquery_processed_bytes_limit: number
          bigquery_project_id: string | null
          bigquery_reservation_alerts: string | null
          bigquery_reservation_search: string | null
          bigquery_udfs_hash: string
          billing_enabled: boolean
          "billing_enabled?": boolean
          company: string | null
          email: string | null
          email_me_product: boolean
          email_preferred: string | null
          endpoints_beta: boolean | null
          id: number
          image: string | null
          inserted_at: string
          metadata: Json | null
          name: string | null
          old_api_key: string | null
          partner_id: number | null
          partner_upgraded: boolean | null
          phone: string | null
          preferences: Json | null
          provider: string
          provider_uid: string
          token: string
          updated_at: string
          valid_google_account: boolean | null
        }
        Insert: {
          admin?: boolean
          api_key: string
          api_quota?: number
          bigquery_dataset_id?: string | null
          bigquery_dataset_location?: string | null
          bigquery_enable_managed_service_accounts?: boolean | null
          bigquery_processed_bytes_limit?: number
          bigquery_project_id?: string | null
          bigquery_reservation_alerts?: string | null
          bigquery_reservation_search?: string | null
          bigquery_udfs_hash?: string
          billing_enabled?: boolean
          "billing_enabled?"?: boolean
          company?: string | null
          email?: string | null
          email_me_product?: boolean
          email_preferred?: string | null
          endpoints_beta?: boolean | null
          id?: number
          image?: string | null
          inserted_at: string
          metadata?: Json | null
          name?: string | null
          old_api_key?: string | null
          partner_id?: number | null
          partner_upgraded?: boolean | null
          phone?: string | null
          preferences?: Json | null
          provider: string
          provider_uid: string
          token: string
          updated_at: string
          valid_google_account?: boolean | null
        }
        Update: {
          admin?: boolean
          api_key?: string
          api_quota?: number
          bigquery_dataset_id?: string | null
          bigquery_dataset_location?: string | null
          bigquery_enable_managed_service_accounts?: boolean | null
          bigquery_processed_bytes_limit?: number
          bigquery_project_id?: string | null
          bigquery_reservation_alerts?: string | null
          bigquery_reservation_search?: string | null
          bigquery_udfs_hash?: string
          billing_enabled?: boolean
          "billing_enabled?"?: boolean
          company?: string | null
          email?: string | null
          email_me_product?: boolean
          email_preferred?: string | null
          endpoints_beta?: boolean | null
          id?: number
          image?: string | null
          inserted_at?: string
          metadata?: Json | null
          name?: string | null
          old_api_key?: string | null
          partner_id?: number | null
          partner_upgraded?: boolean | null
          phone?: string | null
          preferences?: Json | null
          provider?: string
          provider_uid?: string
          token?: string
          updated_at?: string
          valid_google_account?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "users_partner_id_fkey"
            columns: ["partner_id"]
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      vercel_auths: {
        Row: {
          access_token: string | null
          id: number
          inserted_at: string
          installation_id: string | null
          team_id: string | null
          token_type: string | null
          updated_at: string
          user_id: number | null
          vercel_user_id: string | null
        }
        Insert: {
          access_token?: string | null
          id?: number
          inserted_at: string
          installation_id?: string | null
          team_id?: string | null
          token_type?: string | null
          updated_at: string
          user_id?: number | null
          vercel_user_id?: string | null
        }
        Update: {
          access_token?: string | null
          id?: number
          inserted_at?: string
          installation_id?: string | null
          team_id?: string | null
          token_type?: string | null
          updated_at?: string
          user_id?: number | null
          vercel_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vercel_auths_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cleanup_old_logs: {
        Args: { days_to_keep?: number; max_table_size_mb?: number }
        Returns: {
          deleted_rows: number
          reason: string
          table_name: string
          table_size_mb: number
        }[]
      }
      show_table_sizes: {
        Args: { max_table_size_mb?: number }
        Returns: {
          row_count: number
          size_mb: number
          status: string
          table_name: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  _realtime: {
    Tables: {
      extensions: {
        Row: {
          id: string
          inserted_at: string
          settings: Json | null
          tenant_external_id: string | null
          type: string | null
          updated_at: string
        }
        Insert: {
          id: string
          inserted_at: string
          settings?: Json | null
          tenant_external_id?: string | null
          type?: string | null
          updated_at: string
        }
        Update: {
          id?: string
          inserted_at?: string
          settings?: Json | null
          tenant_external_id?: string | null
          type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "extensions_tenant_external_id_fkey"
            columns: ["tenant_external_id"]
            referencedRelation: "tenants"
            referencedColumns: ["external_id"]
          },
        ]
      }
      schema_migrations: {
        Row: {
          inserted_at: string | null
          version: number
        }
        Insert: {
          inserted_at?: string | null
          version: number
        }
        Update: {
          inserted_at?: string | null
          version?: number
        }
        Relationships: []
      }
      tenants: {
        Row: {
          broadcast_adapter: string | null
          external_id: string | null
          id: string
          inserted_at: string
          jwt_jwks: Json | null
          jwt_secret: string | null
          max_bytes_per_second: number
          max_channels_per_client: number
          max_concurrent_users: number
          max_events_per_second: number
          max_joins_per_second: number
          max_payload_size_in_kb: number | null
          max_presence_events_per_second: number | null
          migrations_ran: number | null
          name: string | null
          notify_private_alpha: boolean | null
          postgres_cdc_default: string | null
          private_only: boolean
          suspend: boolean | null
          updated_at: string
        }
        Insert: {
          broadcast_adapter?: string | null
          external_id?: string | null
          id: string
          inserted_at: string
          jwt_jwks?: Json | null
          jwt_secret?: string | null
          max_bytes_per_second?: number
          max_channels_per_client?: number
          max_concurrent_users?: number
          max_events_per_second?: number
          max_joins_per_second?: number
          max_payload_size_in_kb?: number | null
          max_presence_events_per_second?: number | null
          migrations_ran?: number | null
          name?: string | null
          notify_private_alpha?: boolean | null
          postgres_cdc_default?: string | null
          private_only?: boolean
          suspend?: boolean | null
          updated_at: string
        }
        Update: {
          broadcast_adapter?: string | null
          external_id?: string | null
          id?: string
          inserted_at?: string
          jwt_jwks?: Json | null
          jwt_secret?: string | null
          max_bytes_per_second?: number
          max_channels_per_client?: number
          max_concurrent_users?: number
          max_events_per_second?: number
          max_joins_per_second?: number
          max_payload_size_in_kb?: number | null
          max_presence_events_per_second?: number | null
          migrations_ran?: number | null
          name?: string | null
          notify_private_alpha?: boolean | null
          postgres_cdc_default?: string | null
          private_only?: boolean
          suspend?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  auth: {
    Tables: {
      audit_log_entries: {
        Row: {
          created_at: string | null
          id: string
          instance_id: string | null
          ip_address: string
          payload: Json | null
        }
        Insert: {
          created_at?: string | null
          id: string
          instance_id?: string | null
          ip_address?: string
          payload?: Json | null
        }
        Update: {
          created_at?: string | null
          id?: string
          instance_id?: string | null
          ip_address?: string
          payload?: Json | null
        }
        Relationships: []
      }
      config_settings: {
        Row: {
          created_at: string
          id: string
          is_secret: boolean
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_secret?: boolean
          key: string
          updated_at?: string
          value?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_secret?: boolean
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      custom_oauth_providers: {
        Row: {
          acceptable_client_ids: string[]
          attribute_mapping: Json
          authorization_params: Json
          authorization_url: string | null
          cached_discovery: Json | null
          client_id: string
          client_secret: string
          created_at: string
          discovery_cached_at: string | null
          discovery_url: string | null
          email_optional: boolean
          enabled: boolean
          id: string
          identifier: string
          issuer: string | null
          jwks_uri: string | null
          name: string
          pkce_enabled: boolean
          provider_type: string
          scopes: string[]
          skip_nonce_check: boolean
          token_url: string | null
          updated_at: string
          userinfo_url: string | null
        }
        Insert: {
          acceptable_client_ids?: string[]
          attribute_mapping?: Json
          authorization_params?: Json
          authorization_url?: string | null
          cached_discovery?: Json | null
          client_id: string
          client_secret: string
          created_at?: string
          discovery_cached_at?: string | null
          discovery_url?: string | null
          email_optional?: boolean
          enabled?: boolean
          id?: string
          identifier: string
          issuer?: string | null
          jwks_uri?: string | null
          name: string
          pkce_enabled?: boolean
          provider_type: string
          scopes?: string[]
          skip_nonce_check?: boolean
          token_url?: string | null
          updated_at?: string
          userinfo_url?: string | null
        }
        Update: {
          acceptable_client_ids?: string[]
          attribute_mapping?: Json
          authorization_params?: Json
          authorization_url?: string | null
          cached_discovery?: Json | null
          client_id?: string
          client_secret?: string
          created_at?: string
          discovery_cached_at?: string | null
          discovery_url?: string | null
          email_optional?: boolean
          enabled?: boolean
          id?: string
          identifier?: string
          issuer?: string | null
          jwks_uri?: string | null
          name?: string
          pkce_enabled?: boolean
          provider_type?: string
          scopes?: string[]
          skip_nonce_check?: boolean
          token_url?: string | null
          updated_at?: string
          userinfo_url?: string | null
        }
        Relationships: []
      }
      flow_state: {
        Row: {
          auth_code: string | null
          auth_code_issued_at: string | null
          authentication_method: string
          code_challenge: string | null
          code_challenge_method:
            | Database["auth"]["Enums"]["code_challenge_method"]
            | null
          created_at: string | null
          email_optional: boolean
          id: string
          invite_token: string | null
          linking_target_id: string | null
          oauth_client_state_id: string | null
          provider_access_token: string | null
          provider_refresh_token: string | null
          provider_type: string
          referrer: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          auth_code?: string | null
          auth_code_issued_at?: string | null
          authentication_method: string
          code_challenge?: string | null
          code_challenge_method?:
            | Database["auth"]["Enums"]["code_challenge_method"]
            | null
          created_at?: string | null
          email_optional?: boolean
          id: string
          invite_token?: string | null
          linking_target_id?: string | null
          oauth_client_state_id?: string | null
          provider_access_token?: string | null
          provider_refresh_token?: string | null
          provider_type: string
          referrer?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          auth_code?: string | null
          auth_code_issued_at?: string | null
          authentication_method?: string
          code_challenge?: string | null
          code_challenge_method?:
            | Database["auth"]["Enums"]["code_challenge_method"]
            | null
          created_at?: string | null
          email_optional?: boolean
          id?: string
          invite_token?: string | null
          linking_target_id?: string | null
          oauth_client_state_id?: string | null
          provider_access_token?: string | null
          provider_refresh_token?: string | null
          provider_type?: string
          referrer?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      identities: {
        Row: {
          created_at: string | null
          email: string | null
          id: string
          identity_data: Json
          last_sign_in_at: string | null
          provider: string
          provider_id: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          email?: string | null
          id?: string
          identity_data: Json
          last_sign_in_at?: string | null
          provider: string
          provider_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string
          identity_data?: Json
          last_sign_in_at?: string | null
          provider?: string
          provider_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "identities_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      instances: {
        Row: {
          created_at: string | null
          id: string
          raw_base_config: string | null
          updated_at: string | null
          uuid: string | null
        }
        Insert: {
          created_at?: string | null
          id: string
          raw_base_config?: string | null
          updated_at?: string | null
          uuid?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          raw_base_config?: string | null
          updated_at?: string | null
          uuid?: string | null
        }
        Relationships: []
      }
      mfa_amr_claims: {
        Row: {
          authentication_method: string
          created_at: string
          id: string
          session_id: string
          updated_at: string
        }
        Insert: {
          authentication_method: string
          created_at: string
          id: string
          session_id: string
          updated_at: string
        }
        Update: {
          authentication_method?: string
          created_at?: string
          id?: string
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mfa_amr_claims_session_id_fkey"
            columns: ["session_id"]
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_challenges: {
        Row: {
          created_at: string
          factor_id: string
          id: string
          ip_address: unknown
          otp_code: string | null
          verified_at: string | null
          web_authn_session_data: Json | null
        }
        Insert: {
          created_at: string
          factor_id: string
          id: string
          ip_address: unknown
          otp_code?: string | null
          verified_at?: string | null
          web_authn_session_data?: Json | null
        }
        Update: {
          created_at?: string
          factor_id?: string
          id?: string
          ip_address?: unknown
          otp_code?: string | null
          verified_at?: string | null
          web_authn_session_data?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "mfa_challenges_auth_factor_id_fkey"
            columns: ["factor_id"]
            referencedRelation: "mfa_factors"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_factors: {
        Row: {
          created_at: string
          factor_type: Database["auth"]["Enums"]["factor_type"]
          friendly_name: string | null
          id: string
          last_challenged_at: string | null
          last_webauthn_challenge_data: Json | null
          phone: string | null
          secret: string | null
          status: Database["auth"]["Enums"]["factor_status"]
          updated_at: string
          user_id: string
          web_authn_aaguid: string | null
          web_authn_credential: Json | null
        }
        Insert: {
          created_at: string
          factor_type: Database["auth"]["Enums"]["factor_type"]
          friendly_name?: string | null
          id: string
          last_challenged_at?: string | null
          last_webauthn_challenge_data?: Json | null
          phone?: string | null
          secret?: string | null
          status: Database["auth"]["Enums"]["factor_status"]
          updated_at: string
          user_id: string
          web_authn_aaguid?: string | null
          web_authn_credential?: Json | null
        }
        Update: {
          created_at?: string
          factor_type?: Database["auth"]["Enums"]["factor_type"]
          friendly_name?: string | null
          id?: string
          last_challenged_at?: string | null
          last_webauthn_challenge_data?: Json | null
          phone?: string | null
          secret?: string | null
          status?: Database["auth"]["Enums"]["factor_status"]
          updated_at?: string
          user_id?: string
          web_authn_aaguid?: string | null
          web_authn_credential?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "mfa_factors_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_authorizations: {
        Row: {
          approved_at: string | null
          authorization_code: string | null
          authorization_id: string
          client_id: string
          code_challenge: string | null
          code_challenge_method:
            | Database["auth"]["Enums"]["code_challenge_method"]
            | null
          created_at: string
          expires_at: string
          id: string
          nonce: string | null
          redirect_uri: string
          resource: string | null
          response_type: Database["auth"]["Enums"]["oauth_response_type"]
          scope: string
          state: string | null
          status: Database["auth"]["Enums"]["oauth_authorization_status"]
          user_id: string | null
        }
        Insert: {
          approved_at?: string | null
          authorization_code?: string | null
          authorization_id: string
          client_id: string
          code_challenge?: string | null
          code_challenge_method?:
            | Database["auth"]["Enums"]["code_challenge_method"]
            | null
          created_at?: string
          expires_at?: string
          id: string
          nonce?: string | null
          redirect_uri: string
          resource?: string | null
          response_type?: Database["auth"]["Enums"]["oauth_response_type"]
          scope: string
          state?: string | null
          status?: Database["auth"]["Enums"]["oauth_authorization_status"]
          user_id?: string | null
        }
        Update: {
          approved_at?: string | null
          authorization_code?: string | null
          authorization_id?: string
          client_id?: string
          code_challenge?: string | null
          code_challenge_method?:
            | Database["auth"]["Enums"]["code_challenge_method"]
            | null
          created_at?: string
          expires_at?: string
          id?: string
          nonce?: string | null
          redirect_uri?: string
          resource?: string | null
          response_type?: Database["auth"]["Enums"]["oauth_response_type"]
          scope?: string
          state?: string | null
          status?: Database["auth"]["Enums"]["oauth_authorization_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oauth_authorizations_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "oauth_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oauth_authorizations_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_client_states: {
        Row: {
          code_verifier: string | null
          created_at: string
          id: string
          provider_type: string
        }
        Insert: {
          code_verifier?: string | null
          created_at: string
          id: string
          provider_type: string
        }
        Update: {
          code_verifier?: string | null
          created_at?: string
          id?: string
          provider_type?: string
        }
        Relationships: []
      }
      oauth_clients: {
        Row: {
          client_name: string | null
          client_secret_hash: string | null
          client_type: Database["auth"]["Enums"]["oauth_client_type"]
          client_uri: string | null
          created_at: string
          deleted_at: string | null
          grant_types: string
          id: string
          logo_uri: string | null
          redirect_uris: string
          registration_type: Database["auth"]["Enums"]["oauth_registration_type"]
          token_endpoint_auth_method: string
          updated_at: string
        }
        Insert: {
          client_name?: string | null
          client_secret_hash?: string | null
          client_type?: Database["auth"]["Enums"]["oauth_client_type"]
          client_uri?: string | null
          created_at?: string
          deleted_at?: string | null
          grant_types: string
          id: string
          logo_uri?: string | null
          redirect_uris: string
          registration_type: Database["auth"]["Enums"]["oauth_registration_type"]
          token_endpoint_auth_method: string
          updated_at?: string
        }
        Update: {
          client_name?: string | null
          client_secret_hash?: string | null
          client_type?: Database["auth"]["Enums"]["oauth_client_type"]
          client_uri?: string | null
          created_at?: string
          deleted_at?: string | null
          grant_types?: string
          id?: string
          logo_uri?: string | null
          redirect_uris?: string
          registration_type?: Database["auth"]["Enums"]["oauth_registration_type"]
          token_endpoint_auth_method?: string
          updated_at?: string
        }
        Relationships: []
      }
      oauth_consents: {
        Row: {
          client_id: string
          granted_at: string
          id: string
          revoked_at: string | null
          scopes: string
          user_id: string
        }
        Insert: {
          client_id: string
          granted_at?: string
          id: string
          revoked_at?: string | null
          scopes: string
          user_id: string
        }
        Update: {
          client_id?: string
          granted_at?: string
          id?: string
          revoked_at?: string | null
          scopes?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_consents_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "oauth_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oauth_consents_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      one_time_tokens: {
        Row: {
          created_at: string
          id: string
          relates_to: string
          token_hash: string
          token_type: Database["auth"]["Enums"]["one_time_token_type"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id: string
          relates_to: string
          token_hash: string
          token_type: Database["auth"]["Enums"]["one_time_token_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          relates_to?: string
          token_hash?: string
          token_type?: Database["auth"]["Enums"]["one_time_token_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "one_time_tokens_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      refresh_tokens: {
        Row: {
          created_at: string | null
          id: number
          instance_id: string | null
          parent: string | null
          revoked: boolean | null
          session_id: string | null
          token: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: number
          instance_id?: string | null
          parent?: string | null
          revoked?: boolean | null
          session_id?: string | null
          token?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: number
          instance_id?: string | null
          parent?: string | null
          revoked?: boolean | null
          session_id?: string | null
          token?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "refresh_tokens_session_id_fkey"
            columns: ["session_id"]
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      saml_providers: {
        Row: {
          attribute_mapping: Json | null
          created_at: string | null
          entity_id: string
          id: string
          metadata_url: string | null
          metadata_xml: string
          name_id_format: string | null
          sso_provider_id: string
          updated_at: string | null
        }
        Insert: {
          attribute_mapping?: Json | null
          created_at?: string | null
          entity_id: string
          id: string
          metadata_url?: string | null
          metadata_xml: string
          name_id_format?: string | null
          sso_provider_id: string
          updated_at?: string | null
        }
        Update: {
          attribute_mapping?: Json | null
          created_at?: string | null
          entity_id?: string
          id?: string
          metadata_url?: string | null
          metadata_xml?: string
          name_id_format?: string | null
          sso_provider_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saml_providers_sso_provider_id_fkey"
            columns: ["sso_provider_id"]
            referencedRelation: "sso_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      saml_relay_states: {
        Row: {
          created_at: string | null
          flow_state_id: string | null
          for_email: string | null
          id: string
          redirect_to: string | null
          request_id: string
          sso_provider_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          flow_state_id?: string | null
          for_email?: string | null
          id: string
          redirect_to?: string | null
          request_id: string
          sso_provider_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          flow_state_id?: string | null
          for_email?: string | null
          id?: string
          redirect_to?: string | null
          request_id?: string
          sso_provider_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saml_relay_states_flow_state_id_fkey"
            columns: ["flow_state_id"]
            referencedRelation: "flow_state"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saml_relay_states_sso_provider_id_fkey"
            columns: ["sso_provider_id"]
            referencedRelation: "sso_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      schema_migrations: {
        Row: {
          version: string
        }
        Insert: {
          version: string
        }
        Update: {
          version?: string
        }
        Relationships: []
      }
      sessions: {
        Row: {
          aal: Database["auth"]["Enums"]["aal_level"] | null
          created_at: string | null
          factor_id: string | null
          id: string
          ip: unknown | null
          not_after: string | null
          oauth_client_id: string | null
          refresh_token_counter: number | null
          refresh_token_hmac_key: string | null
          refreshed_at: string | null
          scopes: string | null
          tag: string | null
          updated_at: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          aal?: Database["auth"]["Enums"]["aal_level"] | null
          created_at?: string | null
          factor_id?: string | null
          id: string
          ip?: unknown | null
          not_after?: string | null
          oauth_client_id?: string | null
          refresh_token_counter?: number | null
          refresh_token_hmac_key?: string | null
          refreshed_at?: string | null
          scopes?: string | null
          tag?: string | null
          updated_at?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          aal?: Database["auth"]["Enums"]["aal_level"] | null
          created_at?: string | null
          factor_id?: string | null
          id?: string
          ip?: unknown | null
          not_after?: string | null
          oauth_client_id?: string | null
          refresh_token_counter?: number | null
          refresh_token_hmac_key?: string | null
          refreshed_at?: string | null
          scopes?: string | null
          tag?: string | null
          updated_at?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_oauth_client_id_fkey"
            columns: ["oauth_client_id"]
            referencedRelation: "oauth_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sso_domains: {
        Row: {
          created_at: string | null
          domain: string
          id: string
          sso_provider_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          domain: string
          id: string
          sso_provider_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          domain?: string
          id?: string
          sso_provider_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sso_domains_sso_provider_id_fkey"
            columns: ["sso_provider_id"]
            referencedRelation: "sso_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      sso_providers: {
        Row: {
          created_at: string | null
          disabled: boolean | null
          id: string
          resource_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          disabled?: boolean | null
          id: string
          resource_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          disabled?: boolean | null
          id?: string
          resource_id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      users: {
        Row: {
          aud: string | null
          banned_until: string | null
          confirmation_sent_at: string | null
          confirmation_token: string | null
          confirmed_at: string | null
          created_at: string | null
          deleted_at: string | null
          email: string | null
          email_change: string | null
          email_change_confirm_status: number | null
          email_change_sent_at: string | null
          email_change_token_current: string | null
          email_change_token_new: string | null
          email_confirmed_at: string | null
          encrypted_password: string | null
          id: string
          instance_id: string | null
          invited_at: string | null
          is_anonymous: boolean
          is_sso_user: boolean
          is_super_admin: boolean | null
          last_sign_in_at: string | null
          phone: string | null
          phone_change: string | null
          phone_change_sent_at: string | null
          phone_change_token: string | null
          phone_confirmed_at: string | null
          raw_app_meta_data: Json | null
          raw_user_meta_data: Json | null
          reauthentication_sent_at: string | null
          reauthentication_token: string | null
          recovery_sent_at: string | null
          recovery_token: string | null
          role: string | null
          updated_at: string | null
        }
        Insert: {
          aud?: string | null
          banned_until?: string | null
          confirmation_sent_at?: string | null
          confirmation_token?: string | null
          confirmed_at?: string | null
          created_at?: string | null
          deleted_at?: string | null
          email?: string | null
          email_change?: string | null
          email_change_confirm_status?: number | null
          email_change_sent_at?: string | null
          email_change_token_current?: string | null
          email_change_token_new?: string | null
          email_confirmed_at?: string | null
          encrypted_password?: string | null
          id: string
          instance_id?: string | null
          invited_at?: string | null
          is_anonymous?: boolean
          is_sso_user?: boolean
          is_super_admin?: boolean | null
          last_sign_in_at?: string | null
          phone?: string | null
          phone_change?: string | null
          phone_change_sent_at?: string | null
          phone_change_token?: string | null
          phone_confirmed_at?: string | null
          raw_app_meta_data?: Json | null
          raw_user_meta_data?: Json | null
          reauthentication_sent_at?: string | null
          reauthentication_token?: string | null
          recovery_sent_at?: string | null
          recovery_token?: string | null
          role?: string | null
          updated_at?: string | null
        }
        Update: {
          aud?: string | null
          banned_until?: string | null
          confirmation_sent_at?: string | null
          confirmation_token?: string | null
          confirmed_at?: string | null
          created_at?: string | null
          deleted_at?: string | null
          email?: string | null
          email_change?: string | null
          email_change_confirm_status?: number | null
          email_change_sent_at?: string | null
          email_change_token_current?: string | null
          email_change_token_new?: string | null
          email_confirmed_at?: string | null
          encrypted_password?: string | null
          id?: string
          instance_id?: string | null
          invited_at?: string | null
          is_anonymous?: boolean
          is_sso_user?: boolean
          is_super_admin?: boolean | null
          last_sign_in_at?: string | null
          phone?: string | null
          phone_change?: string | null
          phone_change_sent_at?: string | null
          phone_change_token?: string | null
          phone_confirmed_at?: string | null
          raw_app_meta_data?: Json | null
          raw_user_meta_data?: Json | null
          reauthentication_sent_at?: string | null
          reauthentication_token?: string | null
          recovery_sent_at?: string | null
          recovery_token?: string | null
          role?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      webauthn_challenges: {
        Row: {
          challenge_type: string
          created_at: string
          expires_at: string
          id: string
          session_data: Json
          user_id: string | null
        }
        Insert: {
          challenge_type: string
          created_at?: string
          expires_at: string
          id?: string
          session_data: Json
          user_id?: string | null
        }
        Update: {
          challenge_type?: string
          created_at?: string
          expires_at?: string
          id?: string
          session_data?: Json
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "webauthn_challenges_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      webauthn_credentials: {
        Row: {
          aaguid: string | null
          attestation_type: string
          backed_up: boolean
          backup_eligible: boolean
          created_at: string
          credential_id: string
          friendly_name: string
          id: string
          last_used_at: string | null
          public_key: string
          sign_count: number
          transports: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          aaguid?: string | null
          attestation_type?: string
          backed_up?: boolean
          backup_eligible?: boolean
          created_at?: string
          credential_id: string
          friendly_name?: string
          id?: string
          last_used_at?: string | null
          public_key: string
          sign_count?: number
          transports?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          aaguid?: string | null
          attestation_type?: string
          backed_up?: boolean
          backup_eligible?: boolean
          created_at?: string
          credential_id?: string
          friendly_name?: string
          id?: string
          last_used_at?: string | null
          public_key?: string
          sign_count?: number
          transports?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webauthn_credentials_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      email: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      jwt: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      role: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      uid: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
    }
    Enums: {
      aal_level: "aal1" | "aal2" | "aal3"
      code_challenge_method: "s256" | "plain"
      factor_status: "unverified" | "verified"
      factor_type: "totp" | "webauthn" | "phone"
      oauth_authorization_status: "pending" | "approved" | "denied" | "expired"
      oauth_client_type: "public" | "confidential"
      oauth_registration_type: "dynamic" | "manual"
      oauth_response_type: "code"
      one_time_token_type:
        | "confirmation_token"
        | "reauthentication_token"
        | "recovery_token"
        | "email_change_token_new"
        | "email_change_token_current"
        | "phone_change_token"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  cron: {
    Tables: {
      job: {
        Row: {
          active: boolean
          command: string
          database: string
          jobid: number
          jobname: string | null
          nodename: string
          nodeport: number
          schedule: string
          username: string
        }
        Insert: {
          active?: boolean
          command: string
          database?: string
          jobid?: number
          jobname?: string | null
          nodename?: string
          nodeport?: number
          schedule: string
          username?: string
        }
        Update: {
          active?: boolean
          command?: string
          database?: string
          jobid?: number
          jobname?: string | null
          nodename?: string
          nodeport?: number
          schedule?: string
          username?: string
        }
        Relationships: []
      }
      job_run_details: {
        Row: {
          command: string | null
          database: string | null
          end_time: string | null
          job_pid: number | null
          jobid: number | null
          return_message: string | null
          runid: number
          start_time: string | null
          status: string | null
          username: string | null
        }
        Insert: {
          command?: string | null
          database?: string | null
          end_time?: string | null
          job_pid?: number | null
          jobid?: number | null
          return_message?: string | null
          runid?: number
          start_time?: string | null
          status?: string | null
          username?: string | null
        }
        Update: {
          command?: string | null
          database?: string | null
          end_time?: string | null
          job_pid?: number | null
          jobid?: number | null
          return_message?: string | null
          runid?: number
          start_time?: string | null
          status?: string | null
          username?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      alter_job: {
        Args: {
          active?: boolean
          command?: string
          database?: string
          job_id: number
          schedule?: string
          username?: string
        }
        Returns: undefined
      }
      schedule: {
        Args:
          | { command: string; job_name: string; schedule: string }
          | { command: string; schedule: string }
        Returns: number
      }
      schedule_in_database: {
        Args: {
          active?: boolean
          command: string
          database: string
          job_name: string
          schedule: string
          username?: string
        }
        Returns: number
      }
      unschedule: {
        Args: { job_id: number } | { job_name: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  extensions: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      pg_stat_statements: {
        Row: {
          blk_read_time: number | null
          blk_write_time: number | null
          calls: number | null
          dbid: unknown | null
          jit_emission_count: number | null
          jit_emission_time: number | null
          jit_functions: number | null
          jit_generation_time: number | null
          jit_inlining_count: number | null
          jit_inlining_time: number | null
          jit_optimization_count: number | null
          jit_optimization_time: number | null
          local_blks_dirtied: number | null
          local_blks_hit: number | null
          local_blks_read: number | null
          local_blks_written: number | null
          max_exec_time: number | null
          max_plan_time: number | null
          mean_exec_time: number | null
          mean_plan_time: number | null
          min_exec_time: number | null
          min_plan_time: number | null
          plans: number | null
          query: string | null
          queryid: number | null
          rows: number | null
          shared_blks_dirtied: number | null
          shared_blks_hit: number | null
          shared_blks_read: number | null
          shared_blks_written: number | null
          stddev_exec_time: number | null
          stddev_plan_time: number | null
          temp_blk_read_time: number | null
          temp_blk_write_time: number | null
          temp_blks_read: number | null
          temp_blks_written: number | null
          toplevel: boolean | null
          total_exec_time: number | null
          total_plan_time: number | null
          userid: unknown | null
          wal_bytes: number | null
          wal_fpi: number | null
          wal_records: number | null
        }
        Relationships: []
      }
      pg_stat_statements_info: {
        Row: {
          dealloc: number | null
          stats_reset: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      algorithm_sign: {
        Args: { algorithm: string; secret: string; signables: string }
        Returns: string
      }
      armor: {
        Args: { "": string }
        Returns: string
      }
      binary_quantize: {
        Args: { "": string } | { "": unknown }
        Returns: unknown
      }
      dearmor: {
        Args: { "": string }
        Returns: string
      }
      gen_random_bytes: {
        Args: { "": number }
        Returns: string
      }
      gen_random_uuid: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      gen_salt: {
        Args: { "": string }
        Returns: string
      }
      halfvec_avg: {
        Args: { "": number[] }
        Returns: unknown
      }
      halfvec_out: {
        Args: { "": unknown }
        Returns: unknown
      }
      halfvec_send: {
        Args: { "": unknown }
        Returns: string
      }
      halfvec_typmod_in: {
        Args: { "": unknown[] }
        Returns: number
      }
      hnsw_bit_support: {
        Args: { "": unknown }
        Returns: unknown
      }
      hnsw_halfvec_support: {
        Args: { "": unknown }
        Returns: unknown
      }
      hnsw_sparsevec_support: {
        Args: { "": unknown }
        Returns: unknown
      }
      hnswhandler: {
        Args: { "": unknown }
        Returns: unknown
      }
      ivfflat_bit_support: {
        Args: { "": unknown }
        Returns: unknown
      }
      ivfflat_halfvec_support: {
        Args: { "": unknown }
        Returns: unknown
      }
      ivfflathandler: {
        Args: { "": unknown }
        Returns: unknown
      }
      l2_norm: {
        Args: { "": unknown } | { "": unknown }
        Returns: number
      }
      l2_normalize: {
        Args: { "": string } | { "": unknown } | { "": unknown }
        Returns: unknown
      }
      pg_stat_statements: {
        Args: { showtext: boolean }
        Returns: Record<string, unknown>[]
      }
      pg_stat_statements_info: {
        Args: Record<PropertyKey, never>
        Returns: Record<string, unknown>
      }
      pg_stat_statements_reset: {
        Args: { dbid?: unknown; queryid?: number; userid?: unknown }
        Returns: undefined
      }
      pgp_armor_headers: {
        Args: { "": string }
        Returns: Record<string, unknown>[]
      }
      pgp_key_id: {
        Args: { "": string }
        Returns: string
      }
      sign: {
        Args: { algorithm?: string; payload: Json; secret: string }
        Returns: string
      }
      sparsevec_out: {
        Args: { "": unknown }
        Returns: unknown
      }
      sparsevec_send: {
        Args: { "": unknown }
        Returns: string
      }
      sparsevec_typmod_in: {
        Args: { "": unknown[] }
        Returns: number
      }
      try_cast_double: {
        Args: { inp: string }
        Returns: number
      }
      url_decode: {
        Args: { data: string }
        Returns: string
      }
      url_encode: {
        Args: { data: string }
        Returns: string
      }
      uuid_generate_v1: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      uuid_generate_v1mc: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      uuid_generate_v3: {
        Args: { name: string; namespace: string }
        Returns: string
      }
      uuid_generate_v4: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      uuid_generate_v5: {
        Args: { name: string; namespace: string }
        Returns: string
      }
      uuid_nil: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      uuid_ns_dns: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      uuid_ns_oid: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      uuid_ns_url: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      uuid_ns_x500: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      vector_avg: {
        Args: { "": number[] }
        Returns: string
      }
      vector_dims: {
        Args: { "": string } | { "": unknown }
        Returns: number
      }
      vector_norm: {
        Args: { "": string }
        Returns: number
      }
      vector_out: {
        Args: { "": string }
        Returns: unknown
      }
      vector_send: {
        Args: { "": string }
        Returns: string
      }
      vector_typmod_in: {
        Args: { "": unknown[] }
        Returns: number
      }
      verify: {
        Args: { algorithm?: string; secret: string; token: string }
        Returns: {
          header: Json
          payload: Json
          valid: boolean
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  graphql: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _internal_resolve: {
        Args: {
          extensions?: Json
          operationName?: string
          query: string
          variables?: Json
        }
        Returns: Json
      }
      comment_directive: {
        Args: { comment_: string }
        Returns: Json
      }
      exception: {
        Args: { message: string }
        Returns: string
      }
      get_schema_version: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      resolve: {
        Args: {
          extensions?: Json
          operationName?: string
          query: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  net: {
    Tables: {
      _http_response: {
        Row: {
          content: string | null
          content_type: string | null
          created: string
          error_msg: string | null
          headers: Json | null
          id: number | null
          status_code: number | null
          timed_out: boolean | null
        }
        Insert: {
          content?: string | null
          content_type?: string | null
          created?: string
          error_msg?: string | null
          headers?: Json | null
          id?: number | null
          status_code?: number | null
          timed_out?: boolean | null
        }
        Update: {
          content?: string | null
          content_type?: string | null
          created?: string
          error_msg?: string | null
          headers?: Json | null
          id?: number | null
          status_code?: number | null
          timed_out?: boolean | null
        }
        Relationships: []
      }
      http_request_queue: {
        Row: {
          body: string | null
          headers: Json | null
          id: number
          method: string
          timeout_milliseconds: number
          url: string
        }
        Insert: {
          body?: string | null
          headers?: Json | null
          id?: number
          method: string
          timeout_milliseconds: number
          url: string
        }
        Update: {
          body?: string | null
          headers?: Json | null
          id?: number
          method?: string
          timeout_milliseconds?: number
          url?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _await_response: {
        Args: { request_id: number }
        Returns: boolean
      }
      _encode_url_with_params_array: {
        Args: { params_array: string[]; url: string }
        Returns: string
      }
      _http_collect_response: {
        Args: { async?: boolean; request_id: number }
        Returns: Database["net"]["CompositeTypes"]["http_response_result"]
      }
      _urlencode_string: {
        Args: { string: string }
        Returns: string
      }
      check_worker_is_up: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      http_collect_response: {
        Args: { async?: boolean; request_id: number }
        Returns: Database["net"]["CompositeTypes"]["http_response_result"]
      }
      http_delete: {
        Args: {
          body?: Json
          headers?: Json
          params?: Json
          timeout_milliseconds?: number
          url: string
        }
        Returns: number
      }
      http_get: {
        Args: {
          headers?: Json
          params?: Json
          timeout_milliseconds?: number
          url: string
        }
        Returns: number
      }
      http_post: {
        Args: {
          body?: Json
          headers?: Json
          params?: Json
          timeout_milliseconds?: number
          url: string
        }
        Returns: number
      }
      wait_until_running: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      wake: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      worker_restart: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
    }
    Enums: {
      request_status: "PENDING" | "SUCCESS" | "ERROR"
    }
    CompositeTypes: {
      http_response: {
        status_code: number | null
        headers: Json | null
        body: string | null
      }
      http_response_result: {
        status: Database["net"]["Enums"]["request_status"] | null
        message: string | null
        response: Database["net"]["CompositeTypes"]["http_response"] | null
      }
    }
  }
  pgbouncer: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_auth: {
        Args: { p_usename: string }
        Returns: {
          password: string
          username: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      access_profiles: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          id: string
          modules: Json
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          modules?: Json
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          modules?: Json
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "access_profiles_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      activities: {
        Row: {
          client_id: string | null
          company_id: string
          created_at: string
          description: string | null
          id: string
          instructions_pdf_url: string | null
          job_position_id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          client_id?: string | null
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          instructions_pdf_url?: string | null
          job_position_id: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          client_id?: string | null
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          instructions_pdf_url?: string | null
          job_position_id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "activities_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      addon_durations: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "addon_durations_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      areas: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "areas_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      arl_providers: {
        Row: {
          access_password: string | null
          access_username: string | null
          address: string | null
          advisor_name: string | null
          code: string | null
          company_id: string
          created_at: string
          email: string | null
          id: string
          management_url: string | null
          name: string
          notes: string | null
          phone: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "arl_providers_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      arl_risks: {
        Row: {
          clase: string
          company_id: string
          created_at: string
          descripcion: string | null
          id: string
          nivel: string
          porcentaje: number
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          clase: string
          company_id: string
          created_at?: string
          descripcion?: string | null
          id?: string
          nivel: string
          porcentaje?: number
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          clase?: string
          company_id?: string
          created_at?: string
          descripcion?: string | null
          id?: string
          nivel?: string
          porcentaje?: number
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "arl_risks_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          client_id: string
          company_id: string
          created_at: string
          created_by: string | null
          days_of_week: string[]
          employee_id: string
          end_date: string | null
          id: string
          notes: string | null
          service_type: Database["public"]["Enums"]["employee_specialty"]
          shift_end_time: string | null
          shift_start_time: string | null
          site_id: string | null
          source_work_plan_activity_id: string | null
          start_date: string
          status: Database["public"]["Enums"]["assignment_status"]
          updated_at: string
        }
        Insert: {
          client_id: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          days_of_week?: string[]
          employee_id: string
          end_date?: string | null
          id?: string
          notes?: string | null
          service_type?: Database["public"]["Enums"]["employee_specialty"]
          shift_end_time?: string | null
          shift_start_time?: string | null
          site_id?: string | null
          source_work_plan_activity_id?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Update: {
          client_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          days_of_week?: string[]
          employee_id?: string
          end_date?: string | null
          id?: string
          notes?: string | null
          service_type?: Database["public"]["Enums"]["employee_specialty"]
          shift_end_time?: string | null
          shift_start_time?: string | null
          site_id?: string | null
          source_work_plan_activity_id?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_site_id_fkey"
            columns: ["site_id"]
            referencedRelation: "client_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_source_work_plan_activity_id_fkey"
            columns: ["source_work_plan_activity_id"]
            referencedRelation: "work_plan_activities"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_checkpoints: {
        Row: {
          client_id: string
          company_id: string
          created_at: string
          id: string
          image_url: string | null
          name: string
          qr_token: string
          signed_token: string | null
          site_id: string | null
          status: string
          token_generated_at: string
          token_version: number
          updated_at: string
          zone_id: string | null
        }
        Insert: {
          client_id: string
          company_id?: string
          created_at?: string
          id?: string
          image_url?: string | null
          name: string
          qr_token?: string
          signed_token?: string | null
          site_id?: string | null
          status?: string
          token_generated_at?: string
          token_version?: number
          updated_at?: string
          zone_id?: string | null
        }
        Update: {
          client_id?: string
          company_id?: string
          created_at?: string
          id?: string
          image_url?: string | null
          name?: string
          qr_token?: string
          signed_token?: string | null
          site_id?: string | null
          status?: string
          token_generated_at?: string
          token_version?: number
          updated_at?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_checkpoints_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_checkpoints_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_checkpoints_site_id_fkey"
            columns: ["site_id"]
            referencedRelation: "client_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_checkpoints_zone_id_fkey"
            columns: ["zone_id"]
            referencedRelation: "client_site_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_novelties: {
        Row: {
          approved_by: string | null
          attachment_url: string | null
          company_id: string
          created_at: string
          employee_id: string
          id: string
          minutes: number | null
          notes: string | null
          registered_by: string | null
          shift_entry_id: string | null
          status: string
          type: string
          updated_at: string
        }
        Insert: {
          approved_by?: string | null
          attachment_url?: string | null
          company_id?: string
          created_at?: string
          employee_id: string
          id?: string
          minutes?: number | null
          notes?: string | null
          registered_by?: string | null
          shift_entry_id?: string | null
          status?: string
          type: string
          updated_at?: string
        }
        Update: {
          approved_by?: string | null
          attachment_url?: string | null
          company_id?: string
          created_at?: string
          employee_id?: string
          id?: string
          minutes?: number | null
          notes?: string | null
          registered_by?: string | null
          shift_entry_id?: string | null
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_novelties_approved_by_fkey"
            columns: ["approved_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_novelties_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_novelties_registered_by_fkey"
            columns: ["registered_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_novelties_shift_entry_id_fkey"
            columns: ["shift_entry_id"]
            referencedRelation: "monthly_shift_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_pings: {
        Row: {
          accuracy: number | null
          company_id: string
          employee_id: string
          id: string
          latitude: number
          longitude: number
          pinged_at: string
          shift_entry_id: string | null
        }
        Insert: {
          accuracy?: number | null
          company_id?: string
          employee_id: string
          id?: string
          latitude: number
          longitude: number
          pinged_at?: string
          shift_entry_id?: string | null
        }
        Update: {
          accuracy?: number | null
          company_id?: string
          employee_id?: string
          id?: string
          latitude?: number
          longitude?: number
          pinged_at?: string
          shift_entry_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_pings_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_pings_shift_entry_id_fkey"
            columns: ["shift_entry_id"]
            referencedRelation: "monthly_shift_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          checkpoint_id: string
          client_id: string
          company_id: string
          created_at: string
          created_by: string | null
          device_id: string | null
          device_timestamp: string | null
          distance_to_site_m: number | null
          employee_id: string
          gps_accuracy_m: number | null
          id: string
          idempotency_key: string | null
          inside_geofence: boolean | null
          ip: string | null
          latitude: number | null
          longitude: number | null
          marked_at: string
          marked_date: string
          method: string | null
          result: string
          result_reason: string | null
          selfie_url: string | null
          site_id: string | null
          type: string
          zone_id: string | null
        }
        Insert: {
          checkpoint_id: string
          client_id: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          device_timestamp?: string | null
          distance_to_site_m?: number | null
          employee_id: string
          gps_accuracy_m?: number | null
          id?: string
          idempotency_key?: string | null
          inside_geofence?: boolean | null
          ip?: string | null
          latitude?: number | null
          longitude?: number | null
          marked_at?: string
          marked_date: string
          method?: string | null
          result?: string
          result_reason?: string | null
          selfie_url?: string | null
          site_id?: string | null
          type: string
          zone_id?: string | null
        }
        Update: {
          checkpoint_id?: string
          client_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          device_timestamp?: string | null
          distance_to_site_m?: number | null
          employee_id?: string
          gps_accuracy_m?: number | null
          id?: string
          idempotency_key?: string | null
          inside_geofence?: boolean | null
          ip?: string | null
          latitude?: number | null
          longitude?: number | null
          marked_at?: string
          marked_date?: string
          method?: string | null
          result?: string
          result_reason?: string | null
          selfie_url?: string | null
          site_id?: string | null
          type?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_checkpoint_id_fkey"
            columns: ["checkpoint_id"]
            referencedRelation: "attendance_checkpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_site_id_fkey"
            columns: ["site_id"]
            referencedRelation: "client_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          company_id: string | null
          created_at: string
          id: string
          job_position_name: string | null
          new_data: Json | null
          old_data: Json | null
          performed_by: string | null
          performed_by_name: string | null
          performed_by_role: Database["public"]["Enums"]["app_role"] | null
          record_id: string | null
          table_name: string
        }
        Insert: {
          action: string
          company_id?: string | null
          created_at?: string
          id?: string
          job_position_name?: string | null
          new_data?: Json | null
          old_data?: Json | null
          performed_by?: string | null
          performed_by_name?: string | null
          performed_by_role?: Database["public"]["Enums"]["app_role"] | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          company_id?: string | null
          created_at?: string
          id?: string
          job_position_name?: string | null
          new_data?: Json | null
          old_data?: Json | null
          performed_by?: string | null
          performed_by_name?: string | null
          performed_by_role?: Database["public"]["Enums"]["app_role"] | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_performed_by_fkey"
            columns: ["performed_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_entities: {
        Row: {
          code: string | null
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          code?: string | null
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          code?: string | null
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "bank_entities_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_concepts: {
        Row: {
          aiu_pct: number
          cargo_id: string | null
          charge_interest: boolean
          code: string
          company_id: string
          cost_value: number
          created_at: string
          description: string | null
          group_name: string | null
          id: string
          inc_rate: number
          is_recurrent: boolean
          iva_mode: string
          iva_rate: number
          ledger_account: string | null
          min_margin_pct: number
          name: string
          retefuente_rate: number
          reteica_rate: number
          reteiva_rate: number
          service_type_id: string | null
          standard_item_code: string | null
          status: Database["public"]["Enums"]["employee_status"]
          suggested_price: number | null
          unit_id: string | null
          updated_at: string
          valid_from: string
          valid_to: string | null
        }
        Insert: {
          aiu_pct?: number
          cargo_id?: string | null
          charge_interest?: boolean
          code: string
          company_id?: string
          cost_value?: number
          created_at?: string
          description?: string | null
          group_name?: string | null
          id?: string
          inc_rate?: number
          is_recurrent?: boolean
          iva_mode?: string
          iva_rate?: number
          ledger_account?: string | null
          min_margin_pct?: number
          name: string
          retefuente_rate?: number
          reteica_rate?: number
          reteiva_rate?: number
          service_type_id?: string | null
          standard_item_code?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          suggested_price?: number | null
          unit_id?: string | null
          updated_at?: string
          valid_from?: string
          valid_to?: string | null
        }
        Update: {
          aiu_pct?: number
          cargo_id?: string | null
          charge_interest?: boolean
          code?: string
          company_id?: string
          cost_value?: number
          created_at?: string
          description?: string | null
          group_name?: string | null
          id?: string
          inc_rate?: number
          is_recurrent?: boolean
          iva_mode?: string
          iva_rate?: number
          ledger_account?: string | null
          min_margin_pct?: number
          name?: string
          retefuente_rate?: number
          reteica_rate?: number
          reteiva_rate?: number
          service_type_id?: string | null
          standard_item_code?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          suggested_price?: number | null
          unit_id?: string | null
          updated_at?: string
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_concepts_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_concepts_service_type_id_fkey"
            columns: ["service_type_id"]
            referencedRelation: "service_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_concepts_unit_id_fkey"
            columns: ["unit_id"]
            referencedRelation: "dian_units"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_notes: {
        Row: {
          client_id: string | null
          company_id: string
          correction_concept_code: string | null
          correction_concept_id: string | null
          created_at: string
          created_by: string | null
          cude: string | null
          dian_response: Json | null
          id: string
          issue_date: string
          note_type: string
          number: string | null
          origin_cufe: string | null
          origin_invoice_id: string | null
          origin_number: string | null
          pdf_url: string | null
          status: string
          subtotal: number
          total_iva: number
          total_pagar: number
          xml_url: string | null
        }
        Insert: {
          client_id?: string | null
          company_id?: string
          correction_concept_code?: string | null
          correction_concept_id?: string | null
          created_at?: string
          created_by?: string | null
          cude?: string | null
          dian_response?: Json | null
          id?: string
          issue_date?: string
          note_type: string
          number?: string | null
          origin_cufe?: string | null
          origin_invoice_id?: string | null
          origin_number?: string | null
          pdf_url?: string | null
          status?: string
          subtotal?: number
          total_iva?: number
          total_pagar?: number
          xml_url?: string | null
        }
        Update: {
          client_id?: string | null
          company_id?: string
          correction_concept_code?: string | null
          correction_concept_id?: string | null
          created_at?: string
          created_by?: string | null
          cude?: string | null
          dian_response?: Json | null
          id?: string
          issue_date?: string
          note_type?: string
          number?: string | null
          origin_cufe?: string | null
          origin_invoice_id?: string | null
          origin_number?: string | null
          pdf_url?: string | null
          status?: string
          subtotal?: number
          total_iva?: number
          total_pagar?: number
          xml_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_notes_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_notes_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_notes_correction_concept_id_fkey"
            columns: ["correction_concept_id"]
            referencedRelation: "dian_correction_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_notes_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_notes_origin_invoice_id_fkey"
            columns: ["origin_invoice_id"]
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_receipts: {
        Row: {
          amount: number
          client_id: string | null
          company_id: string
          created_at: string
          id: string
          payment_id: string | null
          pdf_url: string | null
          receipt_date: string
          receipt_number: string
        }
        Insert: {
          amount?: number
          client_id?: string | null
          company_id?: string
          created_at?: string
          id?: string
          payment_id?: string | null
          pdf_url?: string | null
          receipt_date?: string
          receipt_number: string
        }
        Update: {
          amount?: number
          client_id?: string | null
          company_id?: string
          created_at?: string
          id?: string
          payment_id?: string | null
          pdf_url?: string | null
          receipt_date?: string
          receipt_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_receipts_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_receipts_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_receipts_payment_id_fkey"
            columns: ["payment_id"]
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_areas: {
        Row: {
          created_at: string
          hotel_id: string
          id: string
          nombre: string
          orden: number
        }
        Insert: {
          created_at?: string
          hotel_id: string
          id?: string
          nombre: string
          orden?: number
        }
        Update: {
          created_at?: string
          hotel_id?: string
          id?: string
          nombre?: string
          orden?: number
        }
        Relationships: [
          {
            foreignKeyName: "checklist_areas_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_elementos: {
        Row: {
          area_id: string | null
          created_at: string
          hotel_id: string
          id: string
          nombre: string
          observacion_guia: string | null
          orden: number
          unidad_inventario: string | null
          usa_funcionamiento: boolean
          usa_inventario: boolean
          usa_limpieza: boolean
        }
        Insert: {
          area_id?: string | null
          created_at?: string
          hotel_id: string
          id?: string
          nombre: string
          observacion_guia?: string | null
          orden?: number
          unidad_inventario?: string | null
          usa_funcionamiento?: boolean
          usa_inventario?: boolean
          usa_limpieza?: boolean
        }
        Update: {
          area_id?: string | null
          created_at?: string
          hotel_id?: string
          id?: string
          nombre?: string
          observacion_guia?: string | null
          orden?: number
          unidad_inventario?: string | null
          usa_funcionamiento?: boolean
          usa_inventario?: boolean
          usa_limpieza?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "checklist_elementos_area_id_fkey"
            columns: ["area_id"]
            referencedRelation: "checklist_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_elementos_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      cities: {
        Row: {
          company_id: string
          created_at: string
          department_id: string
          ica_pct: number
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          department_id: string
          ica_pct?: number
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          department_id?: string
          ica_pct?: number
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "cities_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cities_department_id_fkey"
            columns: ["department_id"]
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      client_billing_config: {
        Row: {
          charge_interest: boolean
          client_id: string | null
          company_id: string
          contract_id: string | null
          created_at: string
          dias_gracia: number
          id: string
          status: Database["public"]["Enums"]["employee_status"]
          tasa_pactada: number
        }
        Insert: {
          charge_interest?: boolean
          client_id?: string | null
          company_id?: string
          contract_id?: string | null
          created_at?: string
          dias_gracia?: number
          id?: string
          status?: Database["public"]["Enums"]["employee_status"]
          tasa_pactada?: number
        }
        Update: {
          charge_interest?: boolean
          client_id?: string | null
          company_id?: string
          contract_id?: string | null
          created_at?: string
          dias_gracia?: number
          id?: string
          status?: Database["public"]["Enums"]["employee_status"]
          tasa_pactada?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_billing_config_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_billing_config_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_billing_config_contract_id_fkey"
            columns: ["contract_id"]
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_business_types: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "client_business_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      client_contract_services: {
        Row: {
          contract_id: string
          created_at: string
          days_of_week: string[]
          flexible_schedule: boolean
          id: string
          service_type_id: string
          shift_end_time: string | null
          shift_start_time: string | null
          staff_count: number
          unit_rate: number
        }
        Insert: {
          contract_id: string
          created_at?: string
          days_of_week?: string[]
          flexible_schedule?: boolean
          id?: string
          service_type_id: string
          shift_end_time?: string | null
          shift_start_time?: string | null
          staff_count?: number
          unit_rate?: number
        }
        Update: {
          contract_id?: string
          created_at?: string
          days_of_week?: string[]
          flexible_schedule?: boolean
          id?: string
          service_type_id?: string
          shift_end_time?: string | null
          shift_start_time?: string | null
          staff_count?: number
          unit_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_contract_services_contract_id_fkey"
            columns: ["contract_id"]
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_contract_services_service_type_id_fkey"
            columns: ["service_type_id"]
            referencedRelation: "service_types"
            referencedColumns: ["id"]
          },
        ]
      }
      client_contracts: {
        Row: {
          billing_terms: string | null
          client_id: string
          company_id: string
          company_rep_signature_data: string | null
          company_rep_signed_at: string | null
          company_rep_signed_by_name: string | null
          contract_number: string | null
          contract_type_id: string | null
          counterpart_photo_url: string | null
          counterpart_signature_data: string | null
          counterpart_signed_at: string | null
          counterpart_signed_by_name: string | null
          created_at: string
          custom_clause_text: string | null
          end_date: string | null
          id: string
          is_physical_contract: boolean | null
          link_disabled: boolean
          monthly_rate: number | null
          notes: string | null
          public_token: string | null
          scanned_pdf_url: string | null
          service_type: Database["public"]["Enums"]["employee_specialty"] | null
          staff_count: number | null
          start_date: string
          status: Database["public"]["Enums"]["contract_status"]
        }
        Insert: {
          billing_terms?: string | null
          client_id: string
          company_id?: string
          company_rep_signature_data?: string | null
          company_rep_signed_at?: string | null
          company_rep_signed_by_name?: string | null
          contract_number?: string | null
          contract_type_id?: string | null
          counterpart_photo_url?: string | null
          counterpart_signature_data?: string | null
          counterpart_signed_at?: string | null
          counterpart_signed_by_name?: string | null
          created_at?: string
          custom_clause_text?: string | null
          end_date?: string | null
          id?: string
          is_physical_contract?: boolean | null
          link_disabled?: boolean
          monthly_rate?: number | null
          notes?: string | null
          public_token?: string | null
          scanned_pdf_url?: string | null
          service_type?:
            | Database["public"]["Enums"]["employee_specialty"]
            | null
          staff_count?: number | null
          start_date: string
          status?: Database["public"]["Enums"]["contract_status"]
        }
        Update: {
          billing_terms?: string | null
          client_id?: string
          company_id?: string
          company_rep_signature_data?: string | null
          company_rep_signed_at?: string | null
          company_rep_signed_by_name?: string | null
          contract_number?: string | null
          contract_type_id?: string | null
          counterpart_photo_url?: string | null
          counterpart_signature_data?: string | null
          counterpart_signed_at?: string | null
          counterpart_signed_by_name?: string | null
          created_at?: string
          custom_clause_text?: string | null
          end_date?: string | null
          id?: string
          is_physical_contract?: boolean | null
          link_disabled?: boolean
          monthly_rate?: number | null
          notes?: string | null
          public_token?: string | null
          scanned_pdf_url?: string | null
          service_type?:
            | Database["public"]["Enums"]["employee_specialty"]
            | null
          staff_count?: number | null
          start_date?: string
          status?: Database["public"]["Enums"]["contract_status"]
        }
        Relationships: [
          {
            foreignKeyName: "client_contracts_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_contracts_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_contracts_contract_type_id_fkey"
            columns: ["contract_type_id"]
            referencedRelation: "contract_types"
            referencedColumns: ["id"]
          },
        ]
      }
      client_delivery_act_items: {
        Row: {
          act_id: string
          company_id: string
          condition: Database["public"]["Enums"]["item_condition"] | null
          created_at: string
          description: string | null
          id: string
          inventory_item_id: string | null
          photo_url: string | null
          quantity: number
        }
        Insert: {
          act_id: string
          company_id?: string
          condition?: Database["public"]["Enums"]["item_condition"] | null
          created_at?: string
          description?: string | null
          id?: string
          inventory_item_id?: string | null
          photo_url?: string | null
          quantity?: number
        }
        Update: {
          act_id?: string
          company_id?: string
          condition?: Database["public"]["Enums"]["item_condition"] | null
          created_at?: string
          description?: string | null
          id?: string
          inventory_item_id?: string | null
          photo_url?: string | null
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_delivery_act_items_act_id_fkey"
            columns: ["act_id"]
            referencedRelation: "client_delivery_acts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_delivery_act_items_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_delivery_act_items_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      client_delivery_acts: {
        Row: {
          act_number: string | null
          client_acceptance_photo_url: string | null
          client_id: string
          client_rep_document: string | null
          client_rep_name: string | null
          company_id: string
          contract_id: string | null
          created_at: string
          delivered_by_name: string | null
          delivered_by_user_id: string | null
          delivery_date: string | null
          delivery_mode: Database["public"]["Enums"]["delivery_mode"] | null
          delivery_user_signature_url: string | null
          id: string
          kind: Database["public"]["Enums"]["delivery_act_kind"]
          notes: string | null
          parent_acta_id: string | null
          pdf_url: string | null
          status: Database["public"]["Enums"]["delivery_act_status"]
          updated_at: string
        }
        Insert: {
          act_number?: string | null
          client_acceptance_photo_url?: string | null
          client_id: string
          client_rep_document?: string | null
          client_rep_name?: string | null
          company_id?: string
          contract_id?: string | null
          created_at?: string
          delivered_by_name?: string | null
          delivered_by_user_id?: string | null
          delivery_date?: string | null
          delivery_mode?: Database["public"]["Enums"]["delivery_mode"] | null
          delivery_user_signature_url?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["delivery_act_kind"]
          notes?: string | null
          parent_acta_id?: string | null
          pdf_url?: string | null
          status?: Database["public"]["Enums"]["delivery_act_status"]
          updated_at?: string
        }
        Update: {
          act_number?: string | null
          client_acceptance_photo_url?: string | null
          client_id?: string
          client_rep_document?: string | null
          client_rep_name?: string | null
          company_id?: string
          contract_id?: string | null
          created_at?: string
          delivered_by_name?: string | null
          delivered_by_user_id?: string | null
          delivery_date?: string | null
          delivery_mode?: Database["public"]["Enums"]["delivery_mode"] | null
          delivery_user_signature_url?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["delivery_act_kind"]
          notes?: string | null
          parent_acta_id?: string | null
          pdf_url?: string | null
          status?: Database["public"]["Enums"]["delivery_act_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_delivery_acts_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_delivery_acts_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_delivery_acts_contract_id_fkey"
            columns: ["contract_id"]
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_delivery_acts_parent_acta_id_fkey"
            columns: ["parent_acta_id"]
            referencedRelation: "client_delivery_acts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_loyalty_events: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          event_type: string
          id: string
          loyalty_plan_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          event_type: string
          id?: string
          loyalty_plan_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          event_type?: string
          id?: string
          loyalty_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_loyalty_events_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_loyalty_events_loyalty_plan_id_fkey"
            columns: ["loyalty_plan_id"]
            referencedRelation: "client_loyalty_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      client_loyalty_plans: {
        Row: {
          client_id: string
          company_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          due_date: string
          id: string
          loyalty_type_id: string
          notes: string | null
          responsible_job_position_id: string | null
          start_date: string
          status: string
          survey_completed_at: string | null
          survey_link_disabled: boolean
          survey_sent_at: string | null
          survey_token: string
          updated_at: string
        }
        Insert: {
          client_id: string
          company_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_date: string
          id?: string
          loyalty_type_id: string
          notes?: string | null
          responsible_job_position_id?: string | null
          start_date?: string
          status?: string
          survey_completed_at?: string | null
          survey_link_disabled?: boolean
          survey_sent_at?: string | null
          survey_token?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          company_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string
          id?: string
          loyalty_type_id?: string
          notes?: string | null
          responsible_job_position_id?: string | null
          start_date?: string
          status?: string
          survey_completed_at?: string | null
          survey_link_disabled?: boolean
          survey_sent_at?: string | null
          survey_token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_loyalty_plans_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_loyalty_plans_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_loyalty_plans_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_loyalty_plans_loyalty_type_id_fkey"
            columns: ["loyalty_type_id"]
            referencedRelation: "loyalty_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_loyalty_plans_responsible_job_position_id_fkey"
            columns: ["responsible_job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      client_site_zones: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          floor: string | null
          id: string
          name: string
          qr_token: string | null
          signed_token: string | null
          site_id: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          company_id?: string
          created_at?: string
          floor?: string | null
          id?: string
          name: string
          qr_token?: string | null
          signed_token?: string | null
          site_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          floor?: string | null
          id?: string
          name?: string
          qr_token?: string | null
          signed_token?: string | null
          site_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_site_zones_site_id_fkey"
            columns: ["site_id"]
            referencedRelation: "client_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      client_sites: {
        Row: {
          active: boolean
          address: string | null
          alerts_on_absence: boolean
          city: string | null
          client_id: string
          company_id: string
          contact_email: string | null
          contact_name: string | null
          contact_whatsapp: string | null
          created_at: string
          geofence_radius_m: number
          id: string
          latitude: number | null
          longitude: number | null
          name: string
          requires_selfie: boolean
        }
        Insert: {
          active?: boolean
          address?: string | null
          alerts_on_absence?: boolean
          city?: string | null
          client_id: string
          company_id?: string
          contact_email?: string | null
          contact_name?: string | null
          contact_whatsapp?: string | null
          created_at?: string
          geofence_radius_m?: number
          id?: string
          latitude?: number | null
          longitude?: number | null
          name: string
          requires_selfie?: boolean
        }
        Update: {
          active?: boolean
          address?: string | null
          alerts_on_absence?: boolean
          city?: string | null
          client_id?: string
          company_id?: string
          contact_email?: string | null
          contact_name?: string | null
          contact_whatsapp?: string | null
          created_at?: string
          geofence_radius_m?: number
          id?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          requires_selfie?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "client_sites_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_sites_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      client_survey_responses: {
        Row: {
          answer_text: string | null
          created_at: string
          id: string
          loyalty_plan_id: string
          option_id: string | null
          question_id: string
          score: number | null
        }
        Insert: {
          answer_text?: string | null
          created_at?: string
          id?: string
          loyalty_plan_id: string
          option_id?: string | null
          question_id: string
          score?: number | null
        }
        Update: {
          answer_text?: string | null
          created_at?: string
          id?: string
          loyalty_plan_id?: string
          option_id?: string | null
          question_id?: string
          score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "client_survey_responses_loyalty_plan_id_fkey"
            columns: ["loyalty_plan_id"]
            referencedRelation: "client_loyalty_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_survey_responses_option_id_fkey"
            columns: ["option_id"]
            referencedRelation: "interview_question_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_survey_responses_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "interview_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          business_type_id: string | null
          city: string | null
          city_id: string | null
          company_id: string
          contact_email: string | null
          contact_mobile: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          department_id: string | null
          id: string
          is_special: boolean
          legal_rep_city_id: string | null
          legal_rep_department_id: string | null
          legal_rep_document_id: string | null
          legal_rep_name: string | null
          legal_rep_phone: string | null
          location_url: string | null
          name: string
          neighborhood_id: string | null
          nit: string | null
          photo_url: string | null
          portal_token: string | null
          portal_token_generated_at: string | null
          status: Database["public"]["Enums"]["employee_status"]
          updated_at: string
        }
        Insert: {
          address?: string | null
          business_type_id?: string | null
          city?: string | null
          city_id?: string | null
          company_id?: string
          contact_email?: string | null
          contact_mobile?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          department_id?: string | null
          id?: string
          is_special?: boolean
          legal_rep_city_id?: string | null
          legal_rep_department_id?: string | null
          legal_rep_document_id?: string | null
          legal_rep_name?: string | null
          legal_rep_phone?: string | null
          location_url?: string | null
          name: string
          neighborhood_id?: string | null
          nit?: string | null
          photo_url?: string | null
          portal_token?: string | null
          portal_token_generated_at?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          updated_at?: string
        }
        Update: {
          address?: string | null
          business_type_id?: string | null
          city?: string | null
          city_id?: string | null
          company_id?: string
          contact_email?: string | null
          contact_mobile?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          department_id?: string | null
          id?: string
          is_special?: boolean
          legal_rep_city_id?: string | null
          legal_rep_department_id?: string | null
          legal_rep_document_id?: string | null
          legal_rep_name?: string | null
          legal_rep_phone?: string | null
          location_url?: string | null
          name?: string
          neighborhood_id?: string | null
          nit?: string | null
          photo_url?: string | null
          portal_token?: string | null
          portal_token_generated_at?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_business_type_id_fkey"
            columns: ["business_type_id"]
            referencedRelation: "client_business_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_city_id_fkey"
            columns: ["city_id"]
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_department_id_fkey"
            columns: ["department_id"]
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_legal_rep_city_id_fkey"
            columns: ["legal_rep_city_id"]
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_legal_rep_department_id_fkey"
            columns: ["legal_rep_department_id"]
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_neighborhood_id_fkey"
            columns: ["neighborhood_id"]
            referencedRelation: "neighborhoods"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_attempts: {
        Row: {
          attempt_date: string
          attempt_type: string
          client_id: string
          company_id: string
          created_at: string
          gestor_id: string | null
          gestor_name: string | null
          id: string
          next_action: string | null
          next_action_date: string | null
          no_pay_reason: string | null
          notes: string | null
          result: string
        }
        Insert: {
          attempt_date?: string
          attempt_type: string
          client_id: string
          company_id?: string
          created_at?: string
          gestor_id?: string | null
          gestor_name?: string | null
          id?: string
          next_action?: string | null
          next_action_date?: string | null
          no_pay_reason?: string | null
          notes?: string | null
          result: string
        }
        Update: {
          attempt_date?: string
          attempt_type?: string
          client_id?: string
          company_id?: string
          created_at?: string
          gestor_id?: string | null
          gestor_name?: string | null
          id?: string
          next_action?: string | null
          next_action_date?: string | null
          no_pay_reason?: string | null
          notes?: string | null
          result?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_attempts_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_attempts_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_attempts_gestor_id_fkey"
            columns: ["gestor_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_stages: {
        Row: {
          code: string
          company_id: string
          created_at: string
          days_from: number
          days_to: number
          id: string
          name: string
          responsible_role: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          code: string
          company_id?: string
          created_at?: string
          days_from?: number
          days_to?: number
          id?: string
          name: string
          responsible_role?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          days_from?: number
          days_to?: number
          id?: string
          name?: string
          responsible_role?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "collection_stages_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          city: string | null
          created_at: string
          id: string
          name: string
          nit: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          city?: string | null
          created_at?: string
          id?: string
          name: string
          nit?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          city?: string | null
          created_at?: string
          id?: string
          name?: string
          nit?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: []
      }
      company_bank_accounts: {
        Row: {
          account_number: string
          account_type: string
          bank_entity_id: string | null
          bank_name: string
          company_id: string
          created_at: string
          id: string
          is_payment_account: boolean
          is_payroll_account: boolean
          payment_format_code: string | null
          payroll_account_number: string | null
          qr_data: string | null
        }
        Insert: {
          account_number: string
          account_type?: string
          bank_entity_id?: string | null
          bank_name: string
          company_id?: string
          created_at?: string
          id?: string
          is_payment_account?: boolean
          is_payroll_account?: boolean
          payment_format_code?: string | null
          payroll_account_number?: string | null
          qr_data?: string | null
        }
        Update: {
          account_number?: string
          account_type?: string
          bank_entity_id?: string | null
          bank_name?: string
          company_id?: string
          created_at?: string
          id?: string
          is_payment_account?: boolean
          is_payroll_account?: boolean
          payment_format_code?: string | null
          payroll_account_number?: string | null
          qr_data?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_bank_accounts_bank_entity_id_fkey"
            columns: ["bank_entity_id"]
            referencedRelation: "bank_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_bank_accounts_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_profile: {
        Row: {
          address: string | null
          admin_phone: string | null
          company_id: string
          company_legal_signature_url: string | null
          created_at: string
          email: string | null
          header_color: string | null
          hr_phone: string | null
          id: string
          lawyer_photo_url: string | null
          legal_coordinator_name: string | null
          legal_name: string | null
          legal_rep_name: string | null
          legal_rep_signature_url: string | null
          logo_url: string | null
          mobile_phone: string | null
          nit: string | null
          office_phone: string | null
          operations_phone: string | null
          presentation_pdf_1_url: string | null
          presentation_pdf_2_url: string | null
          presentation_pdf_3_url: string | null
          rrhh_coordinator_name: string | null
          rrhh_coordinator_signature_url: string | null
          updated_at: string
          website_url: string | null
        }
        Insert: {
          address?: string | null
          admin_phone?: string | null
          company_id?: string
          company_legal_signature_url?: string | null
          created_at?: string
          email?: string | null
          header_color?: string | null
          hr_phone?: string | null
          id?: string
          lawyer_photo_url?: string | null
          legal_coordinator_name?: string | null
          legal_name?: string | null
          legal_rep_name?: string | null
          legal_rep_signature_url?: string | null
          logo_url?: string | null
          mobile_phone?: string | null
          nit?: string | null
          office_phone?: string | null
          operations_phone?: string | null
          presentation_pdf_1_url?: string | null
          presentation_pdf_2_url?: string | null
          presentation_pdf_3_url?: string | null
          rrhh_coordinator_name?: string | null
          rrhh_coordinator_signature_url?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          address?: string | null
          admin_phone?: string | null
          company_id?: string
          company_legal_signature_url?: string | null
          created_at?: string
          email?: string | null
          header_color?: string | null
          hr_phone?: string | null
          id?: string
          lawyer_photo_url?: string | null
          legal_coordinator_name?: string | null
          legal_name?: string | null
          legal_rep_name?: string | null
          legal_rep_signature_url?: string | null
          logo_url?: string | null
          mobile_phone?: string | null
          nit?: string | null
          office_phone?: string | null
          operations_phone?: string | null
          presentation_pdf_1_url?: string | null
          presentation_pdf_2_url?: string | null
          presentation_pdf_3_url?: string | null
          rrhh_coordinator_name?: string | null
          rrhh_coordinator_signature_url?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_profile_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_addon_options: {
        Row: {
          company_id: string
          created_at: string
          duration_id: string | null
          id: string
          inventory_category_id: string | null
          name: string
          photo_url: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          duration_id?: string | null
          id?: string
          inventory_category_id?: string | null
          name: string
          photo_url?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          duration_id?: string | null
          id?: string
          inventory_category_id?: string | null
          name?: string
          photo_url?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "contract_addon_options_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_addon_options_duration_id_fkey"
            columns: ["duration_id"]
            referencedRelation: "addon_durations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_addon_options_inventory_category_id_fkey"
            columns: ["inventory_category_id"]
            referencedRelation: "inventory_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_addons: {
        Row: {
          addon_id: string
          contract_id: string
        }
        Insert: {
          addon_id: string
          contract_id: string
        }
        Update: {
          addon_id?: string
          contract_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_addons_addon_id_fkey"
            columns: ["addon_id"]
            referencedRelation: "contract_addon_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_addons_contract_id_fkey"
            columns: ["contract_id"]
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_annexes: {
        Row: {
          annex_date: string
          annex_number: string | null
          applies_to: string
          client_contract_id: string | null
          company_id: string
          company_rep_signature_data: string | null
          company_rep_signed_at: string | null
          company_rep_signed_by_name: string | null
          content: string | null
          counterpart_photo_url: string | null
          counterpart_signature_data: string | null
          counterpart_signed_at: string | null
          counterpart_signed_by_name: string | null
          created_at: string
          employee_contract_id: string | null
          id: string
          link_disabled: boolean
          pdf_url: string | null
          public_token: string | null
          status: string
          template_id: string | null
          title: string
        }
        Insert: {
          annex_date: string
          annex_number?: string | null
          applies_to: string
          client_contract_id?: string | null
          company_id?: string
          company_rep_signature_data?: string | null
          company_rep_signed_at?: string | null
          company_rep_signed_by_name?: string | null
          content?: string | null
          counterpart_photo_url?: string | null
          counterpart_signature_data?: string | null
          counterpart_signed_at?: string | null
          counterpart_signed_by_name?: string | null
          created_at?: string
          employee_contract_id?: string | null
          id?: string
          link_disabled?: boolean
          pdf_url?: string | null
          public_token?: string | null
          status?: string
          template_id?: string | null
          title: string
        }
        Update: {
          annex_date?: string
          annex_number?: string | null
          applies_to?: string
          client_contract_id?: string | null
          company_id?: string
          company_rep_signature_data?: string | null
          company_rep_signed_at?: string | null
          company_rep_signed_by_name?: string | null
          content?: string | null
          counterpart_photo_url?: string | null
          counterpart_signature_data?: string | null
          counterpart_signed_at?: string | null
          counterpart_signed_by_name?: string | null
          created_at?: string
          employee_contract_id?: string | null
          id?: string
          link_disabled?: boolean
          pdf_url?: string | null
          public_token?: string | null
          status?: string
          template_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_annexes_client_contract_id_fkey"
            columns: ["client_contract_id"]
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_annexes_employee_contract_id_fkey"
            columns: ["employee_contract_id"]
            referencedRelation: "employee_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_annexes_template_id_fkey"
            columns: ["template_id"]
            referencedRelation: "contract_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_sequence_counters: {
        Row: {
          company_id: string
          last_number: number
          prefix: string
        }
        Insert: {
          company_id: string
          last_number?: number
          prefix: string
        }
        Update: {
          company_id?: string
          last_number?: number
          prefix?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_sequence_counters_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_templates: {
        Row: {
          applies_to: string
          company_id: string
          content: string
          contract_type_id: string | null
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          applies_to?: string
          company_id?: string
          content: string
          contract_type_id?: string | null
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          applies_to?: string
          company_id?: string
          content?: string
          contract_type_id?: string | null
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "contract_templates_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_templates_contract_type_id_fkey"
            columns: ["contract_type_id"]
            referencedRelation: "contract_types"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_types: {
        Row: {
          applies_to: string
          company_id: string
          created_at: string
          id: string
          name: string
          requires_billing_terms: boolean
          requires_days_of_week: boolean
          requires_monthly_rate: boolean
          requires_shift_times: boolean
          requires_staff_count: boolean
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          applies_to?: string
          company_id?: string
          created_at?: string
          id?: string
          name: string
          requires_billing_terms?: boolean
          requires_days_of_week?: boolean
          requires_monthly_rate?: boolean
          requires_shift_times?: boolean
          requires_staff_count?: boolean
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          applies_to?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          requires_billing_terms?: boolean
          requires_days_of_week?: boolean
          requires_monthly_rate?: boolean
          requires_shift_times?: boolean
          requires_staff_count?: boolean
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "contract_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_centers: {
        Row: {
          code: string
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          code: string
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "cost_centers_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      costing_concepts: {
        Row: {
          base_for_prestaciones: boolean
          base_for_ss: boolean
          calc_method: string
          calc_value: number
          code: string
          company_id: string
          concept_type: string
          created_at: string
          cuenta_contable: string | null
          id: string
          name: string
          periodicidad: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          base_for_prestaciones?: boolean
          base_for_ss?: boolean
          calc_method?: string
          calc_value?: number
          code: string
          company_id?: string
          concept_type?: string
          created_at?: string
          cuenta_contable?: string | null
          id?: string
          name: string
          periodicidad?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          base_for_prestaciones?: boolean
          base_for_ss?: boolean
          calc_method?: string
          calc_value?: number
          code?: string
          company_id?: string
          concept_type?: string
          created_at?: string
          cuenta_contable?: string | null
          id?: string
          name?: string
          periodicidad?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "costing_concepts_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      costing_sheet_lines: {
        Row: {
          amount: number
          company_id: string
          concept_name: string
          concept_type: string | null
          costing_concept_id: string | null
          costing_sheet_id: string
          created_at: string
          id: string
        }
        Insert: {
          amount?: number
          company_id?: string
          concept_name: string
          concept_type?: string | null
          costing_concept_id?: string | null
          costing_sheet_id: string
          created_at?: string
          id?: string
        }
        Update: {
          amount?: number
          company_id?: string
          concept_name?: string
          concept_type?: string | null
          costing_concept_id?: string | null
          costing_sheet_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "costing_sheet_lines_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "costing_sheet_lines_costing_concept_id_fkey"
            columns: ["costing_concept_id"]
            referencedRelation: "costing_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "costing_sheet_lines_costing_sheet_id_fkey"
            columns: ["costing_sheet_id"]
            referencedRelation: "costing_sheets"
            referencedColumns: ["id"]
          },
        ]
      }
      costing_sheets: {
        Row: {
          aiu_pct: number | null
          company_id: string
          costo_diario: number
          costo_hora: number
          costo_mensual: number
          costo_recargos_mensual: number | null
          costo_total_con_recargos: number | null
          created_at: string
          dias_dominicales_mes: number | null
          dias_festivos_mes: number | null
          dotacion_valor_anual: number | null
          horas_extra_diurna_mes: number | null
          horas_extra_nocturna_mes: number | null
          horas_nocturnas_mes: number | null
          id: string
          incluye_dominical: boolean | null
          incluye_dotacion: boolean | null
          incluye_festivo: boolean | null
          incluye_horas_extra: boolean | null
          incluye_recargo_nocturno: boolean | null
          job_position_id: string
          status: Database["public"]["Enums"]["employee_status"]
          valid_from: string
          version: number
          vigencia_year: number
        }
        Insert: {
          aiu_pct?: number | null
          company_id?: string
          costo_diario?: number
          costo_hora?: number
          costo_mensual?: number
          costo_recargos_mensual?: number | null
          costo_total_con_recargos?: number | null
          created_at?: string
          dias_dominicales_mes?: number | null
          dias_festivos_mes?: number | null
          dotacion_valor_anual?: number | null
          horas_extra_diurna_mes?: number | null
          horas_extra_nocturna_mes?: number | null
          horas_nocturnas_mes?: number | null
          id?: string
          incluye_dominical?: boolean | null
          incluye_dotacion?: boolean | null
          incluye_festivo?: boolean | null
          incluye_horas_extra?: boolean | null
          incluye_recargo_nocturno?: boolean | null
          job_position_id: string
          status?: Database["public"]["Enums"]["employee_status"]
          valid_from?: string
          version?: number
          vigencia_year?: number
        }
        Update: {
          aiu_pct?: number | null
          company_id?: string
          costo_diario?: number
          costo_hora?: number
          costo_mensual?: number
          costo_recargos_mensual?: number | null
          costo_total_con_recargos?: number | null
          created_at?: string
          dias_dominicales_mes?: number | null
          dias_festivos_mes?: number | null
          dotacion_valor_anual?: number | null
          horas_extra_diurna_mes?: number | null
          horas_extra_nocturna_mes?: number | null
          horas_nocturnas_mes?: number | null
          id?: string
          incluye_dominical?: boolean | null
          incluye_dotacion?: boolean | null
          incluye_festivo?: boolean | null
          incluye_horas_extra?: boolean | null
          incluye_recargo_nocturno?: boolean | null
          job_position_id?: string
          status?: Database["public"]["Enums"]["employee_status"]
          valid_from?: string
          version?: number
          vigencia_year?: number
        }
        Relationships: [
          {
            foreignKeyName: "costing_sheets_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "costing_sheets_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      credenciales_usuario: {
        Row: {
          clave: string | null
          created_at: string
          email: string | null
          hotel_id: string | null
          id: string
          updated_at: string
          usuario_id: string
        }
        Insert: {
          clave?: string | null
          created_at?: string
          email?: string | null
          hotel_id?: string | null
          id?: string
          updated_at?: string
          usuario_id: string
        }
        Update: {
          clave?: string | null
          created_at?: string
          email?: string | null
          hotel_id?: string | null
          id?: string
          updated_at?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credenciales_usuario_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credenciales_usuario_usuario_id_fkey"
            columns: ["usuario_id"]
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      data_consents: {
        Row: {
          accepted: boolean
          company_id: string
          consented_at: string
          created_at: string
          employee_id: string
          id: string
          method: string
          policy_version: string
        }
        Insert: {
          accepted?: boolean
          company_id?: string
          consented_at?: string
          created_at?: string
          employee_id: string
          id?: string
          method?: string
          policy_version?: string
        }
        Update: {
          accepted?: boolean
          company_id?: string
          consented_at?: string
          created_at?: string
          employee_id?: string
          id?: string
          method?: string
          policy_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_consents_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "departments_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dian_config: {
        Row: {
          ambiente: number
          cert_expires_at: string | null
          cert_password_secret_name: string | null
          cert_secret_name: string | null
          clave_tecnica_secret_name: string | null
          company_id: string
          created_at: string
          id: string
          pin_secret_name: string | null
          qr_url_hab: string
          qr_url_prod: string
          reception_email: string | null
          simulation_mode: boolean
          software_id: string | null
          software_name: string | null
          test_set_id: string | null
          updated_at: string
          ws_url_hab: string
          ws_url_prod: string
        }
        Insert: {
          ambiente?: number
          cert_expires_at?: string | null
          cert_password_secret_name?: string | null
          cert_secret_name?: string | null
          clave_tecnica_secret_name?: string | null
          company_id?: string
          created_at?: string
          id?: string
          pin_secret_name?: string | null
          qr_url_hab?: string
          qr_url_prod?: string
          reception_email?: string | null
          simulation_mode?: boolean
          software_id?: string | null
          software_name?: string | null
          test_set_id?: string | null
          updated_at?: string
          ws_url_hab?: string
          ws_url_prod?: string
        }
        Update: {
          ambiente?: number
          cert_expires_at?: string | null
          cert_password_secret_name?: string | null
          cert_secret_name?: string | null
          clave_tecnica_secret_name?: string | null
          company_id?: string
          created_at?: string
          id?: string
          pin_secret_name?: string | null
          qr_url_hab?: string
          qr_url_prod?: string
          reception_email?: string | null
          simulation_mode?: boolean
          software_id?: string | null
          software_name?: string | null
          test_set_id?: string | null
          updated_at?: string
          ws_url_hab?: string
          ws_url_prod?: string
        }
        Relationships: [
          {
            foreignKeyName: "dian_config_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dian_correction_concepts: {
        Row: {
          applies_to: string
          code: string
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          applies_to?: string
          code: string
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          applies_to?: string
          code?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "dian_correction_concepts_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dian_credentials: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          updated_at: string
          value_encrypted: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          value_encrypted: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          value_encrypted?: string
        }
        Relationships: [
          {
            foreignKeyName: "dian_credentials_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dian_nomina_config: {
        Row: {
          ambiente: number
          company_id: string
          created_at: string
          id: string
          pin_secret_name: string | null
          qr_url_hab: string
          qr_url_prod: string
          simulation_mode: boolean
          software_id: string | null
          software_name: string | null
          test_set_id: string | null
          updated_at: string
          ws_url_hab: string
          ws_url_prod: string
        }
        Insert: {
          ambiente?: number
          company_id?: string
          created_at?: string
          id?: string
          pin_secret_name?: string | null
          qr_url_hab?: string
          qr_url_prod?: string
          simulation_mode?: boolean
          software_id?: string | null
          software_name?: string | null
          test_set_id?: string | null
          updated_at?: string
          ws_url_hab?: string
          ws_url_prod?: string
        }
        Update: {
          ambiente?: number
          company_id?: string
          created_at?: string
          id?: string
          pin_secret_name?: string | null
          qr_url_hab?: string
          qr_url_prod?: string
          simulation_mode?: boolean
          software_id?: string | null
          software_name?: string | null
          test_set_id?: string | null
          updated_at?: string
          ws_url_hab?: string
          ws_url_prod?: string
        }
        Relationships: [
          {
            foreignKeyName: "dian_nomina_config_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dian_payment_means: {
        Row: {
          code: string
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          code: string
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "dian_payment_means_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dian_resolutions: {
        Row: {
          ambiente: number
          clave_tecnica: string | null
          company_id: string
          created_at: string
          id: string
          last_number: number
          prefix: string
          range_from: number
          range_to: number
          resolution_date: string | null
          resolution_number: string
          status: Database["public"]["Enums"]["employee_status"]
          valid_from: string | null
          valid_to: string | null
        }
        Insert: {
          ambiente?: number
          clave_tecnica?: string | null
          company_id?: string
          created_at?: string
          id?: string
          last_number?: number
          prefix: string
          range_from: number
          range_to: number
          resolution_date?: string | null
          resolution_number: string
          status?: Database["public"]["Enums"]["employee_status"]
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          ambiente?: number
          clave_tecnica?: string | null
          company_id?: string
          created_at?: string
          id?: string
          last_number?: number
          prefix?: string
          range_from?: number
          range_to?: number
          resolution_date?: string | null
          resolution_number?: string
          status?: Database["public"]["Enums"]["employee_status"]
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dian_resolutions_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dian_sequence_counters: {
        Row: {
          company_id: string
          doc_type: string
          last_number: number
          year_two: number
        }
        Insert: {
          company_id: string
          doc_type: string
          last_number?: number
          year_two: number
        }
        Update: {
          company_id?: string
          doc_type?: string
          last_number?: number
          year_two?: number
        }
        Relationships: [
          {
            foreignKeyName: "dian_sequence_counters_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dian_units: {
        Row: {
          code: string
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          code: string
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "dian_units_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dian_vault_keys: {
        Row: {
          company_id: string
          created_at: string
          key_b64: string
        }
        Insert: {
          company_id: string
          created_at?: string
          key_b64: string
        }
        Update: {
          company_id?: string
          created_at?: string
          key_b64?: string
        }
        Relationships: [
          {
            foreignKeyName: "dian_vault_keys_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      document_types: {
        Row: {
          code: string
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          code: string
          company_id: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "document_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dotaciones: {
        Row: {
          activo: boolean
          color: string | null
          created_at: string
          descripcion: string | null
          dimensiones: string | null
          hotel_id: string
          id: string
          marca: string | null
          material: string | null
          nombre: string
          tipo_dotacion_id: string | null
        }
        Insert: {
          activo?: boolean
          color?: string | null
          created_at?: string
          descripcion?: string | null
          dimensiones?: string | null
          hotel_id: string
          id?: string
          marca?: string | null
          material?: string | null
          nombre: string
          tipo_dotacion_id?: string | null
        }
        Update: {
          activo?: boolean
          color?: string | null
          created_at?: string
          descripcion?: string | null
          dimensiones?: string | null
          hotel_id?: string
          id?: string
          marca?: string | null
          material?: string | null
          nombre?: string
          tipo_dotacion_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dotaciones_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dotaciones_tipo_dotacion_id_fkey"
            columns: ["tipo_dotacion_id"]
            referencedRelation: "tipo_dotaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_contracts: {
        Row: {
          billing_terms: string | null
          company_id: string
          company_rep_signature_data: string | null
          company_rep_signed_at: string | null
          company_rep_signed_by_name: string | null
          contract_number: string | null
          contract_type_id: string | null
          counterpart_photo_url: string | null
          counterpart_signature_data: string | null
          counterpart_signed_at: string | null
          counterpart_signed_by_name: string | null
          created_at: string
          custom_clause_text: string | null
          days_of_week: string[]
          employee_ack_signature_data: string | null
          employee_ack_signed_at: string | null
          employee_id: string
          end_date: string | null
          has_probation_period: boolean
          id: string
          is_indefinite: boolean
          job_position_id: string | null
          link_disabled: boolean
          minimum_wage_value: number | null
          monthly_rate: number | null
          non_salary_allowance_value: number | null
          non_salary_bonus_value: number | null
          notes: string | null
          position_title: string | null
          probation_end_date: string | null
          public_token: string | null
          renewal_decided_at: string | null
          renewal_decided_by: string | null
          renewal_decision: string | null
          schedule_type: string | null
          shift_end_time: string | null
          shift_start_time: string | null
          start_date: string
          status: Database["public"]["Enums"]["contract_status"]
          tenure_id: string | null
          termination_notified_at: string | null
          termination_reason: string | null
          transport_allowance_value: number | null
          uploaded_pdf_name: string | null
          uploaded_pdf_url: string | null
        }
        Insert: {
          billing_terms?: string | null
          company_id?: string
          company_rep_signature_data?: string | null
          company_rep_signed_at?: string | null
          company_rep_signed_by_name?: string | null
          contract_number?: string | null
          contract_type_id?: string | null
          counterpart_photo_url?: string | null
          counterpart_signature_data?: string | null
          counterpart_signed_at?: string | null
          counterpart_signed_by_name?: string | null
          created_at?: string
          custom_clause_text?: string | null
          days_of_week?: string[]
          employee_ack_signature_data?: string | null
          employee_ack_signed_at?: string | null
          employee_id: string
          end_date?: string | null
          has_probation_period?: boolean
          id?: string
          is_indefinite?: boolean
          job_position_id?: string | null
          link_disabled?: boolean
          minimum_wage_value?: number | null
          monthly_rate?: number | null
          non_salary_allowance_value?: number | null
          non_salary_bonus_value?: number | null
          notes?: string | null
          position_title?: string | null
          probation_end_date?: string | null
          public_token?: string | null
          renewal_decided_at?: string | null
          renewal_decided_by?: string | null
          renewal_decision?: string | null
          schedule_type?: string | null
          shift_end_time?: string | null
          shift_start_time?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["contract_status"]
          tenure_id?: string | null
          termination_notified_at?: string | null
          termination_reason?: string | null
          transport_allowance_value?: number | null
          uploaded_pdf_name?: string | null
          uploaded_pdf_url?: string | null
        }
        Update: {
          billing_terms?: string | null
          company_id?: string
          company_rep_signature_data?: string | null
          company_rep_signed_at?: string | null
          company_rep_signed_by_name?: string | null
          contract_number?: string | null
          contract_type_id?: string | null
          counterpart_photo_url?: string | null
          counterpart_signature_data?: string | null
          counterpart_signed_at?: string | null
          counterpart_signed_by_name?: string | null
          created_at?: string
          custom_clause_text?: string | null
          days_of_week?: string[]
          employee_ack_signature_data?: string | null
          employee_ack_signed_at?: string | null
          employee_id?: string
          end_date?: string | null
          has_probation_period?: boolean
          id?: string
          is_indefinite?: boolean
          job_position_id?: string | null
          link_disabled?: boolean
          minimum_wage_value?: number | null
          monthly_rate?: number | null
          non_salary_allowance_value?: number | null
          non_salary_bonus_value?: number | null
          notes?: string | null
          position_title?: string | null
          probation_end_date?: string | null
          public_token?: string | null
          renewal_decided_at?: string | null
          renewal_decided_by?: string | null
          renewal_decision?: string | null
          schedule_type?: string | null
          shift_end_time?: string | null
          shift_start_time?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["contract_status"]
          tenure_id?: string | null
          termination_notified_at?: string | null
          termination_reason?: string | null
          transport_allowance_value?: number | null
          uploaded_pdf_name?: string | null
          uploaded_pdf_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_contracts_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_contracts_contract_type_id_fkey"
            columns: ["contract_type_id"]
            referencedRelation: "contract_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_contracts_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_contracts_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_contracts_renewal_decided_by_fkey"
            columns: ["renewal_decided_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_contracts_tenure_id_fkey"
            columns: ["tenure_id"]
            referencedRelation: "employee_tenures"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_devices: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          device_token_hash: string | null
          employee_id: string
          id: string
          reference_photo_url: string | null
          registered_at: string
          registered_by: string | null
          registration_expires_at: string | null
          registration_token_hash: string | null
          updated_at: string
          user_agent: string | null
        }
        Insert: {
          active?: boolean
          company_id?: string
          created_at?: string
          device_token_hash?: string | null
          employee_id: string
          id?: string
          reference_photo_url?: string | null
          registered_at?: string
          registered_by?: string | null
          registration_expires_at?: string | null
          registration_token_hash?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          device_token_hash?: string | null
          employee_id?: string
          id?: string
          reference_photo_url?: string | null
          registered_at?: string
          registered_by?: string | null
          registration_expires_at?: string | null
          registration_token_hash?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_devices_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_devices_registered_by_fkey"
            columns: ["registered_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_document_types: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          status: string
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_document_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_documents: {
        Row: {
          company_id: string
          content_type: string | null
          document_type_id: string | null
          employee_id: string
          file_url: string
          id: string
          name: string
          uploaded_at: string
          uploaded_by: string | null
        }
        Insert: {
          company_id?: string
          content_type?: string | null
          document_type_id?: string | null
          employee_id: string
          file_url: string
          id?: string
          name: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          company_id?: string
          content_type?: string | null
          document_type_id?: string | null
          employee_id?: string
          file_url?: string
          id?: string
          name?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_documents_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_documents_document_type_id_fkey"
            columns: ["document_type_id"]
            referencedRelation: "employee_document_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_documents_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_tenures: {
        Row: {
          area_id: string | null
          base_salary: number | null
          company_id: string | null
          contract_type_id: string | null
          created_at: string
          employee_id: string
          hire_date: string
          id: string
          is_reingreso: boolean
          job_position_id: string | null
          previous_tenure_id: string | null
          service_type_id: string | null
          status: string
          termination_date: string | null
          termination_reason: string | null
          termination_reason_other: string | null
          updated_at: string
        }
        Insert: {
          area_id?: string | null
          base_salary?: number | null
          company_id?: string | null
          contract_type_id?: string | null
          created_at?: string
          employee_id: string
          hire_date: string
          id?: string
          is_reingreso?: boolean
          job_position_id?: string | null
          previous_tenure_id?: string | null
          service_type_id?: string | null
          status?: string
          termination_date?: string | null
          termination_reason?: string | null
          termination_reason_other?: string | null
          updated_at?: string
        }
        Update: {
          area_id?: string | null
          base_salary?: number | null
          company_id?: string | null
          contract_type_id?: string | null
          created_at?: string
          employee_id?: string
          hire_date?: string
          id?: string
          is_reingreso?: boolean
          job_position_id?: string | null
          previous_tenure_id?: string | null
          service_type_id?: string | null
          status?: string
          termination_date?: string | null
          termination_reason?: string | null
          termination_reason_other?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_tenures_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_tenures_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_tenures_previous_tenure_id_fkey"
            columns: ["previous_tenure_id"]
            referencedRelation: "employee_tenures"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_uniform_sizes: {
        Row: {
          company_id: string
          created_at: string
          employee_id: string
          garment_size_id: string | null
          id: string
          inventory_item_type_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          employee_id: string
          garment_size_id?: string | null
          id?: string
          inventory_item_type_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          employee_id?: string
          garment_size_id?: string | null
          id?: string
          inventory_item_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_uniform_sizes_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_uniform_sizes_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_uniform_sizes_garment_size_id_fkey"
            columns: ["garment_size_id"]
            referencedRelation: "garment_sizes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_uniform_sizes_inventory_item_type_id_fkey"
            columns: ["inventory_item_type_id"]
            referencedRelation: "inventory_item_types"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_wage_selections: {
        Row: {
          applies: boolean
          created_at: string
          employee_id: string
          id: string
          parameter_id: string
          quantity: number
        }
        Insert: {
          applies?: boolean
          created_at?: string
          employee_id: string
          id?: string
          parameter_id: string
          quantity?: number
        }
        Update: {
          applies?: boolean
          created_at?: string
          employee_id?: string
          id?: string
          parameter_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "employee_wage_selections_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_wage_selections_parameter_id_fkey"
            columns: ["parameter_id"]
            referencedRelation: "wage_rate_parameters"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_weekly_schedules: {
        Row: {
          breakfast_duration_minutes: number
          breakfast_time: string | null
          company_id: string
          created_at: string
          day_of_week: number
          employee_id: string
          end_time: string | null
          id: string
          is_working_day: boolean
          lunch_duration_minutes: number
          lunch_time: string | null
          start_time: string | null
          updated_at: string
        }
        Insert: {
          breakfast_duration_minutes?: number
          breakfast_time?: string | null
          company_id: string
          created_at?: string
          day_of_week: number
          employee_id: string
          end_time?: string | null
          id?: string
          is_working_day?: boolean
          lunch_duration_minutes?: number
          lunch_time?: string | null
          start_time?: string | null
          updated_at?: string
        }
        Update: {
          breakfast_duration_minutes?: number
          breakfast_time?: string | null
          company_id?: string
          created_at?: string
          day_of_week?: number
          employee_id?: string
          end_time?: string | null
          id?: string
          is_working_day?: boolean
          lunch_duration_minutes?: number
          lunch_time?: string | null
          start_time?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_weekly_schedules_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          address: string | null
          alto_riesgo_pension: boolean | null
          area_id: string | null
          arl_id: string | null
          arl_risk_id: string | null
          bank_account_number: string | null
          bank_account_type: string | null
          bank_entity_id: string | null
          base_salary: number | null
          birth_date: string | null
          city_id: string | null
          codigo_interno: string | null
          company_id: string
          created_at: string
          document_id: string
          document_type_id: string | null
          education_level: string | null
          email: string | null
          emergency_contact: string | null
          eps_id: string | null
          extralegal_allowance: number | null
          food_allowance: number | null
          full_name: string
          gender: string | null
          hire_date: string | null
          id: string
          is_special: boolean
          job_position_id: string | null
          notes: string | null
          payment_bank_account_id: string | null
          pension_fund_id: string | null
          performance_bonus: number | null
          phone: string | null
          photo_url: string | null
          portal_token: string | null
          portal_token_generated_at: string | null
          salario_integral: boolean | null
          service_type_id: string | null
          severance_fund_id: string | null
          special_dates_bonus: number | null
          status: Database["public"]["Enums"]["employee_status"]
          subtipo_trabajador: string | null
          termination_date: string | null
          termination_reason: string | null
          termination_reason_other: string | null
          tipo_trabajador: string | null
          updated_at: string
          wellness_fund_id: string | null
        }
        Insert: {
          address?: string | null
          alto_riesgo_pension?: boolean | null
          area_id?: string | null
          arl_id?: string | null
          arl_risk_id?: string | null
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_entity_id?: string | null
          base_salary?: number | null
          birth_date?: string | null
          city_id?: string | null
          codigo_interno?: string | null
          company_id?: string
          created_at?: string
          document_id: string
          document_type_id?: string | null
          education_level?: string | null
          email?: string | null
          emergency_contact?: string | null
          eps_id?: string | null
          extralegal_allowance?: number | null
          food_allowance?: number | null
          full_name: string
          gender?: string | null
          hire_date?: string | null
          id?: string
          is_special?: boolean
          job_position_id?: string | null
          notes?: string | null
          payment_bank_account_id?: string | null
          pension_fund_id?: string | null
          performance_bonus?: number | null
          phone?: string | null
          photo_url?: string | null
          portal_token?: string | null
          portal_token_generated_at?: string | null
          salario_integral?: boolean | null
          service_type_id?: string | null
          severance_fund_id?: string | null
          special_dates_bonus?: number | null
          status?: Database["public"]["Enums"]["employee_status"]
          subtipo_trabajador?: string | null
          termination_date?: string | null
          termination_reason?: string | null
          termination_reason_other?: string | null
          tipo_trabajador?: string | null
          updated_at?: string
          wellness_fund_id?: string | null
        }
        Update: {
          address?: string | null
          alto_riesgo_pension?: boolean | null
          area_id?: string | null
          arl_id?: string | null
          arl_risk_id?: string | null
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_entity_id?: string | null
          base_salary?: number | null
          birth_date?: string | null
          city_id?: string | null
          codigo_interno?: string | null
          company_id?: string
          created_at?: string
          document_id?: string
          document_type_id?: string | null
          education_level?: string | null
          email?: string | null
          emergency_contact?: string | null
          eps_id?: string | null
          extralegal_allowance?: number | null
          food_allowance?: number | null
          full_name?: string
          gender?: string | null
          hire_date?: string | null
          id?: string
          is_special?: boolean
          job_position_id?: string | null
          notes?: string | null
          payment_bank_account_id?: string | null
          pension_fund_id?: string | null
          performance_bonus?: number | null
          phone?: string | null
          photo_url?: string | null
          portal_token?: string | null
          portal_token_generated_at?: string | null
          salario_integral?: boolean | null
          service_type_id?: string | null
          severance_fund_id?: string | null
          special_dates_bonus?: number | null
          status?: Database["public"]["Enums"]["employee_status"]
          subtipo_trabajador?: string | null
          termination_date?: string | null
          termination_reason?: string | null
          termination_reason_other?: string | null
          tipo_trabajador?: string | null
          updated_at?: string
          wellness_fund_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_area_id_fkey"
            columns: ["area_id"]
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_arl_id_fkey"
            columns: ["arl_id"]
            referencedRelation: "arl_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_arl_risk_id_fkey"
            columns: ["arl_risk_id"]
            referencedRelation: "arl_risks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_bank_entity_id_fkey"
            columns: ["bank_entity_id"]
            referencedRelation: "bank_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_city_id_fkey"
            columns: ["city_id"]
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_document_type_id_fkey"
            columns: ["document_type_id"]
            referencedRelation: "document_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_eps_id_fkey"
            columns: ["eps_id"]
            referencedRelation: "eps_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_payment_bank_account_id_fkey"
            columns: ["payment_bank_account_id"]
            referencedRelation: "company_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_pension_fund_id_fkey"
            columns: ["pension_fund_id"]
            referencedRelation: "pension_funds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_service_type_id_fkey"
            columns: ["service_type_id"]
            referencedRelation: "service_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_severance_fund_id_fkey"
            columns: ["severance_fund_id"]
            referencedRelation: "severance_funds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_wellness_fund_id_fkey"
            columns: ["wellness_fund_id"]
            referencedRelation: "wellness_funds"
            referencedColumns: ["id"]
          },
        ]
      }
      entregas_habitacion: {
        Row: {
          created_at: string
          estado_entrada: string
          estado_salida: string
          fecha_entrada: string
          fecha_salida: string | null
          firma_entrega_entrada: string | null
          firma_entrega_salida: string | null
          firma_recibe_entrada: string | null
          firma_recibe_salida: string | null
          habitacion_id: string | null
          hotel_id: string
          id: string
          notas_entrada: string | null
          notas_salida: string | null
          reserva_id: string | null
          video_entrada: string | null
          video_salida: string | null
        }
        Insert: {
          created_at?: string
          estado_entrada?: string
          estado_salida?: string
          fecha_entrada?: string
          fecha_salida?: string | null
          firma_entrega_entrada?: string | null
          firma_entrega_salida?: string | null
          firma_recibe_entrada?: string | null
          firma_recibe_salida?: string | null
          habitacion_id?: string | null
          hotel_id: string
          id?: string
          notas_entrada?: string | null
          notas_salida?: string | null
          reserva_id?: string | null
          video_entrada?: string | null
          video_salida?: string | null
        }
        Update: {
          created_at?: string
          estado_entrada?: string
          estado_salida?: string
          fecha_entrada?: string
          fecha_salida?: string | null
          firma_entrega_entrada?: string | null
          firma_entrega_salida?: string | null
          firma_recibe_entrada?: string | null
          firma_recibe_salida?: string | null
          habitacion_id?: string | null
          hotel_id?: string
          id?: string
          notas_entrada?: string | null
          notas_salida?: string | null
          reserva_id?: string | null
          video_entrada?: string | null
          video_salida?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entregas_habitacion_habitacion_id_fkey"
            columns: ["habitacion_id"]
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_habitacion_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_habitacion_reserva_id_fkey"
            columns: ["reserva_id"]
            referencedRelation: "reservas"
            referencedColumns: ["id"]
          },
        ]
      }
      entregas_habitacion_items: {
        Row: {
          created_at: string
          elemento_id: string | null
          entrega_id: string
          funcionamiento_entrada: string | null
          funcionamiento_salida: string | null
          hotel_id: string
          id: string
          inventario_cantidad_entrada: number | null
          inventario_cantidad_salida: number | null
          limpieza_entrada: string | null
          limpieza_salida: string | null
          observaciones_entrada: string | null
          observaciones_salida: string | null
        }
        Insert: {
          created_at?: string
          elemento_id?: string | null
          entrega_id: string
          funcionamiento_entrada?: string | null
          funcionamiento_salida?: string | null
          hotel_id: string
          id?: string
          inventario_cantidad_entrada?: number | null
          inventario_cantidad_salida?: number | null
          limpieza_entrada?: string | null
          limpieza_salida?: string | null
          observaciones_entrada?: string | null
          observaciones_salida?: string | null
        }
        Update: {
          created_at?: string
          elemento_id?: string | null
          entrega_id?: string
          funcionamiento_entrada?: string | null
          funcionamiento_salida?: string | null
          hotel_id?: string
          id?: string
          inventario_cantidad_entrada?: number | null
          inventario_cantidad_salida?: number | null
          limpieza_entrada?: string | null
          limpieza_salida?: string | null
          observaciones_entrada?: string | null
          observaciones_salida?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entregas_habitacion_items_elemento_id_fkey"
            columns: ["elemento_id"]
            referencedRelation: "checklist_elementos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_habitacion_items_entrega_id_fkey"
            columns: ["entrega_id"]
            referencedRelation: "entregas_habitacion"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_habitacion_items_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      entregas_operador: {
        Row: {
          created_at: string
          created_by: string | null
          entrega_nombre: string | null
          entrega_usuario_id: string | null
          estado: string
          fecha: string
          firma_entrega: string | null
          firma_recibe: string | null
          habitacion_id: string | null
          hotel_id: string
          id: string
          observaciones: string | null
          recibe_nombre: string | null
          recibe_operador_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          entrega_nombre?: string | null
          entrega_usuario_id?: string | null
          estado?: string
          fecha?: string
          firma_entrega?: string | null
          firma_recibe?: string | null
          habitacion_id?: string | null
          hotel_id: string
          id?: string
          observaciones?: string | null
          recibe_nombre?: string | null
          recibe_operador_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          entrega_nombre?: string | null
          entrega_usuario_id?: string | null
          estado?: string
          fecha?: string
          firma_entrega?: string | null
          firma_recibe?: string | null
          habitacion_id?: string | null
          hotel_id?: string
          id?: string
          observaciones?: string | null
          recibe_nombre?: string | null
          recibe_operador_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entregas_operador_habitacion_id_fkey"
            columns: ["habitacion_id"]
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_operador_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_operador_recibe_operador_id_fkey"
            columns: ["recibe_operador_id"]
            referencedRelation: "operadores"
            referencedColumns: ["id"]
          },
        ]
      }
      entregas_operador_historial: {
        Row: {
          area_id: string | null
          created_at: string
          created_by: string | null
          entrega_id: string
          estado: string | null
          fecha: string
          foto: string | null
          habitacion_id: string | null
          hotel_id: string
          id: string
          momento: string
          observacion: string | null
          zona: string | null
        }
        Insert: {
          area_id?: string | null
          created_at?: string
          created_by?: string | null
          entrega_id: string
          estado?: string | null
          fecha?: string
          foto?: string | null
          habitacion_id?: string | null
          hotel_id: string
          id?: string
          momento?: string
          observacion?: string | null
          zona?: string | null
        }
        Update: {
          area_id?: string | null
          created_at?: string
          created_by?: string | null
          entrega_id?: string
          estado?: string | null
          fecha?: string
          foto?: string | null
          habitacion_id?: string | null
          hotel_id?: string
          id?: string
          momento?: string
          observacion?: string | null
          zona?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entregas_operador_historial_area_id_fkey"
            columns: ["area_id"]
            referencedRelation: "checklist_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_operador_historial_entrega_id_fkey"
            columns: ["entrega_id"]
            referencedRelation: "entregas_operador"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_operador_historial_habitacion_id_fkey"
            columns: ["habitacion_id"]
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_operador_historial_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      entregas_operador_items: {
        Row: {
          area_id: string | null
          created_at: string
          entrega_id: string
          estado: string
          foto: string | null
          hotel_id: string
          id: string
          observacion: string | null
          orden: number
          zona: string | null
        }
        Insert: {
          area_id?: string | null
          created_at?: string
          entrega_id: string
          estado?: string
          foto?: string | null
          hotel_id: string
          id?: string
          observacion?: string | null
          orden?: number
          zona?: string | null
        }
        Update: {
          area_id?: string | null
          created_at?: string
          entrega_id?: string
          estado?: string
          foto?: string | null
          hotel_id?: string
          id?: string
          observacion?: string | null
          orden?: number
          zona?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entregas_operador_items_area_id_fkey"
            columns: ["area_id"]
            referencedRelation: "checklist_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_operador_items_entrega_id_fkey"
            columns: ["entrega_id"]
            referencedRelation: "entregas_operador"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_operador_items_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      eps_providers: {
        Row: {
          access_password: string | null
          access_username: string | null
          address: string | null
          advisor_name: string | null
          code: string | null
          company_id: string
          created_at: string
          email: string | null
          id: string
          management_url: string | null
          name: string
          notes: string | null
          phone: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "eps_providers_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      garment_sizes: {
        Row: {
          color: string | null
          company_id: string
          created_at: string
          descripcion: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          color?: string | null
          company_id?: string
          created_at?: string
          descripcion?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          color?: string | null
          company_id?: string
          created_at?: string
          descripcion?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "garment_sizes_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      habitaciones: {
        Row: {
          capacidad: number
          created_at: string
          estado: string
          hotel_id: string
          id: string
          notas: string | null
          numero: string
          piso: string | null
          tarifa: number
          tipo: string
        }
        Insert: {
          capacidad?: number
          created_at?: string
          estado?: string
          hotel_id: string
          id?: string
          notas?: string | null
          numero: string
          piso?: string | null
          tarifa?: number
          tipo?: string
        }
        Update: {
          capacidad?: number
          created_at?: string
          estado?: string
          hotel_id?: string
          id?: string
          notas?: string | null
          numero?: string
          piso?: string | null
          tarifa?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "habitaciones_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      hotels: {
        Row: {
          activo: boolean
          admin_documento: string | null
          admin_email: string | null
          admin_nombre: string | null
          admin_telefono: string | null
          ciudad: string | null
          codigo: string | null
          created_at: string
          created_by: string | null
          direccion: string | null
          email: string | null
          estrellas: number
          id: string
          logo_url: string | null
          moneda: string
          nit: string | null
          nombre: string
          razon_social: string | null
          telefono: string | null
          ubicacion: string | null
        }
        Insert: {
          activo?: boolean
          admin_documento?: string | null
          admin_email?: string | null
          admin_nombre?: string | null
          admin_telefono?: string | null
          ciudad?: string | null
          codigo?: string | null
          created_at?: string
          created_by?: string | null
          direccion?: string | null
          email?: string | null
          estrellas?: number
          id?: string
          logo_url?: string | null
          moneda?: string
          nit?: string | null
          nombre: string
          razon_social?: string | null
          telefono?: string | null
          ubicacion?: string | null
        }
        Update: {
          activo?: boolean
          admin_documento?: string | null
          admin_email?: string | null
          admin_nombre?: string | null
          admin_telefono?: string | null
          ciudad?: string | null
          codigo?: string | null
          created_at?: string
          created_by?: string | null
          direccion?: string | null
          email?: string | null
          estrellas?: number
          id?: string
          logo_url?: string | null
          moneda?: string
          nit?: string | null
          nombre?: string
          razon_social?: string | null
          telefono?: string | null
          ubicacion?: string | null
        }
        Relationships: []
      }
      huespedes: {
        Row: {
          apellido: string | null
          created_at: string
          created_by: string | null
          direccion: string | null
          documento: string
          documento_foto: string | null
          email: string
          firma: string | null
          foto_selfie: string | null
          hotel_id: string
          id: string
          ingreso_estado: string
          ingreso_fecha: string | null
          ingreso_firma: string | null
          ingreso_habitacion_id: string | null
          ingreso_observaciones: string | null
          ingreso_valida_nombre: string | null
          nacionalidad: string | null
          nacionalidad_id: string | null
          nombre: string
          notas: string | null
          placa_vehiculo: string | null
          telefono: string
          tiene_mascota: boolean
        }
        Insert: {
          apellido?: string | null
          created_at?: string
          created_by?: string | null
          direccion?: string | null
          documento: string
          documento_foto?: string | null
          email: string
          firma?: string | null
          foto_selfie?: string | null
          hotel_id: string
          id?: string
          ingreso_estado?: string
          ingreso_fecha?: string | null
          ingreso_firma?: string | null
          ingreso_habitacion_id?: string | null
          ingreso_observaciones?: string | null
          ingreso_valida_nombre?: string | null
          nacionalidad?: string | null
          nacionalidad_id?: string | null
          nombre: string
          notas?: string | null
          placa_vehiculo?: string | null
          telefono: string
          tiene_mascota?: boolean
        }
        Update: {
          apellido?: string | null
          created_at?: string
          created_by?: string | null
          direccion?: string | null
          documento?: string
          documento_foto?: string | null
          email?: string
          firma?: string | null
          foto_selfie?: string | null
          hotel_id?: string
          id?: string
          ingreso_estado?: string
          ingreso_fecha?: string | null
          ingreso_firma?: string | null
          ingreso_habitacion_id?: string | null
          ingreso_observaciones?: string | null
          ingreso_valida_nombre?: string | null
          nacionalidad?: string | null
          nacionalidad_id?: string | null
          nombre?: string
          notas?: string | null
          placa_vehiculo?: string | null
          telefono?: string
          tiene_mascota?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "huespedes_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "huespedes_ingreso_habitacion_id_fkey"
            columns: ["ingreso_habitacion_id"]
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "huespedes_nacionalidad_id_fkey"
            columns: ["nacionalidad_id"]
            referencedRelation: "nacionalidades"
            referencedColumns: ["id"]
          },
        ]
      }
      huespedes_secundarios: {
        Row: {
          created_at: string
          documento: string
          documento_foto: string | null
          hotel_id: string
          huesped_id: string
          id: string
          nombre: string
        }
        Insert: {
          created_at?: string
          documento: string
          documento_foto?: string | null
          hotel_id: string
          huesped_id: string
          id?: string
          nombre: string
        }
        Update: {
          created_at?: string
          documento?: string
          documento_foto?: string | null
          hotel_id?: string
          huesped_id?: string
          id?: string
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "huespedes_secundarios_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "huespedes_secundarios_huesped_id_fkey"
            columns: ["huesped_id"]
            referencedRelation: "huespedes"
            referencedColumns: ["id"]
          },
        ]
      }
      induction_answers: {
        Row: {
          answer: string | null
          company_id: string
          created_at: string
          id: string
          question_id: string
          session_id: string
        }
        Insert: {
          answer?: string | null
          company_id: string
          created_at?: string
          id?: string
          question_id: string
          session_id: string
        }
        Update: {
          answer?: string | null
          company_id?: string
          created_at?: string
          id?: string
          question_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "induction_answers_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "induction_answers_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "induction_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "induction_answers_session_id_fkey"
            columns: ["session_id"]
            referencedRelation: "induction_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      induction_groups: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          group_name: string
          id: string
          induction_type_id: string
          sort_order: number
          status: string
        }
        Insert: {
          company_id: string
          created_at?: string
          description?: string | null
          group_name: string
          id?: string
          induction_type_id: string
          sort_order?: number
          status?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          group_name?: string
          id?: string
          induction_type_id?: string
          sort_order?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "induction_groups_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "induction_groups_induction_type_id_fkey"
            columns: ["induction_type_id"]
            referencedRelation: "induction_types"
            referencedColumns: ["id"]
          },
        ]
      }
      induction_questions: {
        Row: {
          company_id: string
          created_at: string
          group_name: string
          id: string
          induction_type_id: string
          question_text: string
          sort_order: number
          status: string
        }
        Insert: {
          company_id: string
          created_at?: string
          group_name?: string
          id?: string
          induction_type_id: string
          question_text: string
          sort_order?: number
          status?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          group_name?: string
          id?: string
          induction_type_id?: string
          question_text?: string
          sort_order?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "induction_questions_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "induction_questions_induction_type_id_fkey"
            columns: ["induction_type_id"]
            referencedRelation: "induction_types"
            referencedColumns: ["id"]
          },
        ]
      }
      induction_sessions: {
        Row: {
          company_id: string
          completed_at: string | null
          employee_id: string
          id: string
          induction_type_id: string
          started_at: string
          status: string
        }
        Insert: {
          company_id: string
          completed_at?: string | null
          employee_id: string
          id?: string
          induction_type_id: string
          started_at?: string
          status?: string
        }
        Update: {
          company_id?: string
          completed_at?: string | null
          employee_id?: string
          id?: string
          induction_type_id?: string
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "induction_sessions_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "induction_sessions_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "induction_sessions_induction_type_id_fkey"
            columns: ["induction_type_id"]
            referencedRelation: "induction_types"
            referencedColumns: ["id"]
          },
        ]
      }
      induction_types: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          status: string
        }
        Insert: {
          company_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "induction_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      interest_rates: {
        Row: {
          bank_rate: number
          company_id: string
          created_at: string
          id: string
          status: Database["public"]["Enums"]["employee_status"]
          usury_rate: number
          vigencia_month: number
          vigencia_year: number
        }
        Insert: {
          bank_rate: number
          company_id?: string
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["employee_status"]
          usury_rate: number
          vigencia_month: number
          vigencia_year: number
        }
        Update: {
          bank_rate?: number
          company_id?: string
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["employee_status"]
          usury_rate?: number
          vigencia_month?: number
          vigencia_year?: number
        }
        Relationships: [
          {
            foreignKeyName: "interest_rates_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_answers: {
        Row: {
          answer_text: string | null
          created_at: string
          evidence_url: string | null
          id: string
          interview_id: string
          notes: string | null
          option_id: string | null
          question_id: string
          updated_at: string
        }
        Insert: {
          answer_text?: string | null
          created_at?: string
          evidence_url?: string | null
          id?: string
          interview_id: string
          notes?: string | null
          option_id?: string | null
          question_id: string
          updated_at?: string
        }
        Update: {
          answer_text?: string | null
          created_at?: string
          evidence_url?: string | null
          id?: string
          interview_id?: string
          notes?: string | null
          option_id?: string | null
          question_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_answers_interview_id_fkey"
            columns: ["interview_id"]
            referencedRelation: "interviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_answers_option_id_fkey"
            columns: ["option_id"]
            referencedRelation: "interview_question_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_answers_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "interview_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_question_options: {
        Row: {
          company_id: string
          created_at: string
          id: string
          option_label: string
          question_id: string
          score: number
          sort_order: number
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          option_label: string
          question_id: string
          score?: number
          sort_order?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          option_label?: string
          question_id?: string
          score?: number
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "interview_question_options_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_question_options_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "interview_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_questions: {
        Row: {
          category: string | null
          company_id: string
          created_at: string
          id: string
          interview_type_id: string | null
          question_text: string
          question_type: string
          service_type_id: string | null
          sort_order: number
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          category?: string | null
          company_id?: string
          created_at?: string
          id?: string
          interview_type_id?: string | null
          question_text: string
          question_type?: string
          service_type_id?: string | null
          sort_order?: number
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          category?: string | null
          company_id?: string
          created_at?: string
          id?: string
          interview_type_id?: string | null
          question_text?: string
          question_type?: string
          service_type_id?: string | null
          sort_order?: number
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "interview_questions_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_questions_interview_type_id_fkey"
            columns: ["interview_type_id"]
            referencedRelation: "interview_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_questions_service_type_id_fkey"
            columns: ["service_type_id"]
            referencedRelation: "service_types"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_types: {
        Row: {
          applies_to: string
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          applies_to?: string
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          applies_to?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "interview_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      interviews: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          candidate_document: string | null
          candidate_name: string
          candidate_phone: string | null
          company_id: string
          created_at: string
          education_level: string | null
          employee_id: string | null
          experience_years: number | null
          id: string
          interview_date: string
          interview_type_id: string | null
          interviewer_id: string | null
          job_position_id: string | null
          max_possible_score: number
          notes: string | null
          position_applied: string | null
          residence_city_id: string | null
          residence_department_id: string | null
          residence_neighborhood_id: string | null
          salary_expectation: number | null
          status: Database["public"]["Enums"]["interview_status"]
          total_score: number
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          candidate_document?: string | null
          candidate_name: string
          candidate_phone?: string | null
          company_id?: string
          created_at?: string
          education_level?: string | null
          employee_id?: string | null
          experience_years?: number | null
          id?: string
          interview_date?: string
          interview_type_id?: string | null
          interviewer_id?: string | null
          job_position_id?: string | null
          max_possible_score?: number
          notes?: string | null
          position_applied?: string | null
          residence_city_id?: string | null
          residence_department_id?: string | null
          residence_neighborhood_id?: string | null
          salary_expectation?: number | null
          status?: Database["public"]["Enums"]["interview_status"]
          total_score?: number
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          candidate_document?: string | null
          candidate_name?: string
          candidate_phone?: string | null
          company_id?: string
          created_at?: string
          education_level?: string | null
          employee_id?: string | null
          experience_years?: number | null
          id?: string
          interview_date?: string
          interview_type_id?: string | null
          interviewer_id?: string | null
          job_position_id?: string | null
          max_possible_score?: number
          notes?: string | null
          position_applied?: string | null
          residence_city_id?: string | null
          residence_department_id?: string | null
          residence_neighborhood_id?: string | null
          salary_expectation?: number | null
          status?: Database["public"]["Enums"]["interview_status"]
          total_score?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interviews_approved_by_fkey"
            columns: ["approved_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_interview_type_id_fkey"
            columns: ["interview_type_id"]
            referencedRelation: "interview_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_interviewer_id_fkey"
            columns: ["interviewer_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_residence_city_id_fkey"
            columns: ["residence_city_id"]
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_residence_department_id_fkey"
            columns: ["residence_department_id"]
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_residence_neighborhood_id_fkey"
            columns: ["residence_neighborhood_id"]
            referencedRelation: "neighborhoods"
            referencedColumns: ["id"]
          },
        ]
      }
      inventario_cabanas: {
        Row: {
          created_at: string
          dotacion_id: string
          estado: string
          foto: string | null
          habitacion_id: string
          hotel_id: string
          id: string
          stock: number
        }
        Insert: {
          created_at?: string
          dotacion_id: string
          estado?: string
          foto?: string | null
          habitacion_id: string
          hotel_id: string
          id?: string
          stock?: number
        }
        Update: {
          created_at?: string
          dotacion_id?: string
          estado?: string
          foto?: string | null
          habitacion_id?: string
          hotel_id?: string
          id?: string
          stock?: number
        }
        Relationships: [
          {
            foreignKeyName: "inventario_cabanas_dotacion_id_fkey"
            columns: ["dotacion_id"]
            referencedRelation: "dotaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventario_cabanas_habitacion_id_fkey"
            columns: ["habitacion_id"]
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventario_cabanas_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_categories: {
        Row: {
          applies_to_client_contracts: boolean
          applies_to_operations: boolean
          company_id: string
          created_at: string
          id: string
          logbook_type_id: string | null
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          applies_to_client_contracts?: boolean
          applies_to_operations?: boolean
          company_id?: string
          created_at?: string
          id?: string
          logbook_type_id?: string | null
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          applies_to_client_contracts?: boolean
          applies_to_operations?: boolean
          company_id?: string
          created_at?: string
          id?: string
          logbook_type_id?: string | null
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "inventory_categories_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_categories_logbook_type_id_fkey"
            columns: ["logbook_type_id"]
            referencedRelation: "logbook_types"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_item_types: {
        Row: {
          applies_to_operation: boolean
          category_id: string | null
          company_id: string
          cost: number
          created_at: string
          gender: Database["public"]["Enums"]["inventory_gender"]
          id: string
          installation_price: number
          name: string
          sale_price: number
          status: Database["public"]["Enums"]["employee_status"]
          tax_rate: number
        }
        Insert: {
          applies_to_operation?: boolean
          category_id?: string | null
          company_id?: string
          cost?: number
          created_at?: string
          gender?: Database["public"]["Enums"]["inventory_gender"]
          id?: string
          installation_price?: number
          name: string
          sale_price?: number
          status?: Database["public"]["Enums"]["employee_status"]
          tax_rate?: number
        }
        Update: {
          applies_to_operation?: boolean
          category_id?: string | null
          company_id?: string
          cost?: number
          created_at?: string
          gender?: Database["public"]["Enums"]["inventory_gender"]
          id?: string
          installation_price?: number
          name?: string
          sale_price?: number
          status?: Database["public"]["Enums"]["employee_status"]
          tax_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "inventory_item_types_category_id_fkey"
            columns: ["category_id"]
            referencedRelation: "inventory_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_item_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          category_id: string | null
          company_id: string
          created_at: string
          id: string
          location: string | null
          min_stock: number | null
          name: string
          receipt_photo_url: string | null
          responsible_id: string | null
          size_id: string | null
          status: Database["public"]["Enums"]["employee_status"]
          stock_quantity: number
          type_id: string | null
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          company_id?: string
          created_at?: string
          id?: string
          location?: string | null
          min_stock?: number | null
          name: string
          receipt_photo_url?: string | null
          responsible_id?: string | null
          size_id?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          stock_quantity?: number
          type_id?: string | null
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          company_id?: string
          created_at?: string
          id?: string
          location?: string | null
          min_stock?: number | null
          name?: string
          receipt_photo_url?: string | null
          responsible_id?: string | null
          size_id?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          stock_quantity?: number
          type_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_category_id_fkey"
            columns: ["category_id"]
            referencedRelation: "inventory_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_responsible_id_fkey"
            columns: ["responsible_id"]
            referencedRelation: "inventory_responsibles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_size_id_fkey"
            columns: ["size_id"]
            referencedRelation: "garment_sizes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_type_id_fkey"
            columns: ["type_id"]
            referencedRelation: "inventory_item_types"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_responsibles: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "inventory_responsibles_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_allowance_charges: {
        Row: {
          ac_type: string
          amount: number
          base_amount: number
          company_id: string
          created_at: string
          id: string
          invoice_id: string
          reason_code: string | null
          reason_name: string | null
        }
        Insert: {
          ac_type: string
          amount?: number
          base_amount?: number
          company_id?: string
          created_at?: string
          id?: string
          invoice_id: string
          reason_code?: string | null
          reason_name?: string | null
        }
        Update: {
          ac_type?: string
          amount?: number
          base_amount?: number
          company_id?: string
          created_at?: string
          id?: string
          invoice_id?: string
          reason_code?: string | null
          reason_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_allowance_charges_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_allowance_charges_invoice_id_fkey"
            columns: ["invoice_id"]
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_lines: {
        Row: {
          aiu_base: number
          company_id: string
          concept_id: string | null
          concept_name: string
          cost_value: number
          created_at: string
          discount: number
          id: string
          inc_rate: number
          invoice_id: string
          iva_mode: string | null
          iva_rate: number
          line_extension: number
          line_tax: number
          margin: number
          quantity: number
          retefuente_rate: number
          reteica_rate: number
          reteiva_rate: number
          standard_item_code: string | null
          unit_code: string | null
          unit_price: number
        }
        Insert: {
          aiu_base?: number
          company_id?: string
          concept_id?: string | null
          concept_name: string
          cost_value?: number
          created_at?: string
          discount?: number
          id?: string
          inc_rate?: number
          invoice_id: string
          iva_mode?: string | null
          iva_rate?: number
          line_extension?: number
          line_tax?: number
          margin?: number
          quantity?: number
          retefuente_rate?: number
          reteica_rate?: number
          reteiva_rate?: number
          standard_item_code?: string | null
          unit_code?: string | null
          unit_price?: number
        }
        Update: {
          aiu_base?: number
          company_id?: string
          concept_id?: string | null
          concept_name?: string
          cost_value?: number
          created_at?: string
          discount?: number
          id?: string
          inc_rate?: number
          invoice_id?: string
          iva_mode?: string | null
          iva_rate?: number
          line_extension?: number
          line_tax?: number
          margin?: number
          quantity?: number
          retefuente_rate?: number
          reteica_rate?: number
          reteiva_rate?: number
          standard_item_code?: string | null
          unit_code?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_concept_id_fkey"
            columns: ["concept_id"]
            referencedRelation: "billing_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_taxes: {
        Row: {
          amount: number
          base_amount: number
          company_id: string
          created_at: string
          id: string
          invoice_id: string
          is_retention: boolean
          rate: number
          tax_type: string
        }
        Insert: {
          amount?: number
          base_amount?: number
          company_id?: string
          created_at?: string
          id?: string
          invoice_id: string
          is_retention?: boolean
          rate?: number
          tax_type: string
        }
        Update: {
          amount?: number
          base_amount?: number
          company_id?: string
          created_at?: string
          id?: string
          invoice_id?: string
          is_retention?: boolean
          rate?: number
          tax_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_taxes_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_taxes_invoice_id_fkey"
            columns: ["invoice_id"]
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          advance_amount: number
          ambiente: number
          base_gravable: number
          client_id: string | null
          company_id: string
          contract_id: string | null
          cost_total: number
          created_at: string
          created_by: string | null
          cufe: string | null
          delivered_at: string | null
          dian_response: Json | null
          due_date: string | null
          id: string
          invoice_type_code: string
          issue_date: string
          issue_time: string
          margin_total: number
          notes: string | null
          number: string | null
          payment_form: string
          payment_means_id: string | null
          pdf_url: string | null
          purchase_order: string | null
          resolution_id: string | null
          sent_at: string | null
          status: string
          subtotal: number
          total_cargos: number
          total_descuentos: number
          total_inc: number
          total_iva: number
          total_pagar: number
          total_retefuente: number
          total_reteica: number
          total_reteiva: number
          updated_at: string
          validation_rules: Json | null
          xml_url: string | null
          zip_url: string | null
        }
        Insert: {
          advance_amount?: number
          ambiente?: number
          base_gravable?: number
          client_id?: string | null
          company_id?: string
          contract_id?: string | null
          cost_total?: number
          created_at?: string
          created_by?: string | null
          cufe?: string | null
          delivered_at?: string | null
          dian_response?: Json | null
          due_date?: string | null
          id?: string
          invoice_type_code?: string
          issue_date?: string
          issue_time?: string
          margin_total?: number
          notes?: string | null
          number?: string | null
          payment_form?: string
          payment_means_id?: string | null
          pdf_url?: string | null
          purchase_order?: string | null
          resolution_id?: string | null
          sent_at?: string | null
          status?: string
          subtotal?: number
          total_cargos?: number
          total_descuentos?: number
          total_inc?: number
          total_iva?: number
          total_pagar?: number
          total_retefuente?: number
          total_reteica?: number
          total_reteiva?: number
          updated_at?: string
          validation_rules?: Json | null
          xml_url?: string | null
          zip_url?: string | null
        }
        Update: {
          advance_amount?: number
          ambiente?: number
          base_gravable?: number
          client_id?: string | null
          company_id?: string
          contract_id?: string | null
          cost_total?: number
          created_at?: string
          created_by?: string | null
          cufe?: string | null
          delivered_at?: string | null
          dian_response?: Json | null
          due_date?: string | null
          id?: string
          invoice_type_code?: string
          issue_date?: string
          issue_time?: string
          margin_total?: number
          notes?: string | null
          number?: string | null
          payment_form?: string
          payment_means_id?: string | null
          pdf_url?: string | null
          purchase_order?: string | null
          resolution_id?: string | null
          sent_at?: string | null
          status?: string
          subtotal?: number
          total_cargos?: number
          total_descuentos?: number
          total_inc?: number
          total_iva?: number
          total_pagar?: number
          total_retefuente?: number
          total_reteica?: number
          total_reteiva?: number
          updated_at?: string
          validation_rules?: Json | null
          xml_url?: string | null
          zip_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_contract_id_fkey"
            columns: ["contract_id"]
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_payment_means_id_fkey"
            columns: ["payment_means_id"]
            referencedRelation: "dian_payment_means"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_resolution_id_fkey"
            columns: ["resolution_id"]
            referencedRelation: "dian_resolutions"
            referencedColumns: ["id"]
          },
        ]
      }
      job_position_service_types: {
        Row: {
          company_id: string
          created_at: string
          id: string
          job_position_id: string
          service_type_id: string
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          job_position_id: string
          service_type_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          job_position_id?: string
          service_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_position_service_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_position_service_types_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_position_service_types_service_type_id_fkey"
            columns: ["service_type_id"]
            referencedRelation: "service_types"
            referencedColumns: ["id"]
          },
        ]
      }
      job_position_weekly_schedules: {
        Row: {
          breakfast_duration_minutes: number
          breakfast_time: string | null
          company_id: string
          created_at: string
          day_of_week: number
          end_time: string | null
          id: string
          is_working_day: boolean
          job_position_id: string
          lunch_duration_minutes: number
          lunch_time: string | null
          start_time: string | null
          updated_at: string
        }
        Insert: {
          breakfast_duration_minutes?: number
          breakfast_time?: string | null
          company_id: string
          created_at?: string
          day_of_week: number
          end_time?: string | null
          id?: string
          is_working_day?: boolean
          job_position_id: string
          lunch_duration_minutes?: number
          lunch_time?: string | null
          start_time?: string | null
          updated_at?: string
        }
        Update: {
          breakfast_duration_minutes?: number
          breakfast_time?: string | null
          company_id?: string
          created_at?: string
          day_of_week?: number
          end_time?: string | null
          id?: string
          is_working_day?: boolean
          job_position_id?: string
          lunch_duration_minutes?: number
          lunch_time?: string | null
          start_time?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_position_weekly_schedules_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      job_positions: {
        Row: {
          affects_inventory: boolean | null
          aplica_auxilio_transporte: boolean | null
          area_id: string | null
          arl_risk_id: string | null
          base_salary: number | null
          can_request_personnel: boolean
          company_id: string
          cost_center_id: string | null
          created_at: string
          id: string
          is_ruta: boolean
          jornada_semanal: number | null
          name: string
          nivel: string | null
          status: Database["public"]["Enums"]["employee_status"]
          tipo_salario: string | null
        }
        Insert: {
          affects_inventory?: boolean | null
          aplica_auxilio_transporte?: boolean | null
          area_id?: string | null
          arl_risk_id?: string | null
          base_salary?: number | null
          can_request_personnel?: boolean
          company_id?: string
          cost_center_id?: string | null
          created_at?: string
          id?: string
          is_ruta?: boolean
          jornada_semanal?: number | null
          name: string
          nivel?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          tipo_salario?: string | null
        }
        Update: {
          affects_inventory?: boolean | null
          aplica_auxilio_transporte?: boolean | null
          area_id?: string | null
          arl_risk_id?: string | null
          base_salary?: number | null
          can_request_personnel?: boolean
          company_id?: string
          cost_center_id?: string | null
          created_at?: string
          id?: string
          is_ruta?: boolean
          jornada_semanal?: number | null
          name?: string
          nivel?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          tipo_salario?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_positions_area_id_fkey"
            columns: ["area_id"]
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_positions_arl_risk_id_fkey"
            columns: ["arl_risk_id"]
            referencedRelation: "arl_risks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_positions_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_positions_cost_center_id_fkey"
            columns: ["cost_center_id"]
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_parameters: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          effective_from: string
          id: string
          key: string
          status: string
          unit: string
          updated_at: string
          value: string
        }
        Insert: {
          company_id?: string
          created_at?: string
          description?: string | null
          effective_from?: string
          id?: string
          key: string
          status?: string
          unit?: string
          updated_at?: string
          value: string
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          effective_from?: string
          id?: string
          key?: string
          status?: string
          unit?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      logbook_entries: {
        Row: {
          client_id: string
          company_id: string
          created_at: string
          description: string | null
          employee_id: string | null
          evidence_after_type: string | null
          evidence_after_url: string | null
          evidence_before_type: string | null
          evidence_before_url: string | null
          id: string
          inventory_item_type_id: string | null
          last_report_sent_at: string | null
          logbook_type_id: string
          proforma_downloaded_at: string | null
          reported_at: string
          reported_by: string | null
          resolution_description: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          supervisor_comments: string | null
          title: string | null
          validated_at: string | null
          validated_by: string | null
          validation_evidence_type: string | null
          validation_evidence_url: string | null
        }
        Insert: {
          client_id: string
          company_id?: string
          created_at?: string
          description?: string | null
          employee_id?: string | null
          evidence_after_type?: string | null
          evidence_after_url?: string | null
          evidence_before_type?: string | null
          evidence_before_url?: string | null
          id?: string
          inventory_item_type_id?: string | null
          last_report_sent_at?: string | null
          logbook_type_id: string
          proforma_downloaded_at?: string | null
          reported_at?: string
          reported_by?: string | null
          resolution_description?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          supervisor_comments?: string | null
          title?: string | null
          validated_at?: string | null
          validated_by?: string | null
          validation_evidence_type?: string | null
          validation_evidence_url?: string | null
        }
        Update: {
          client_id?: string
          company_id?: string
          created_at?: string
          description?: string | null
          employee_id?: string | null
          evidence_after_type?: string | null
          evidence_after_url?: string | null
          evidence_before_type?: string | null
          evidence_before_url?: string | null
          id?: string
          inventory_item_type_id?: string | null
          last_report_sent_at?: string | null
          logbook_type_id?: string
          proforma_downloaded_at?: string | null
          reported_at?: string
          reported_by?: string | null
          resolution_description?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          supervisor_comments?: string | null
          title?: string | null
          validated_at?: string | null
          validated_by?: string | null
          validation_evidence_type?: string | null
          validation_evidence_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "logbook_entries_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_entries_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_entries_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_entries_inventory_item_type_id_fkey"
            columns: ["inventory_item_type_id"]
            referencedRelation: "inventory_item_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_entries_logbook_type_id_fkey"
            columns: ["logbook_type_id"]
            referencedRelation: "logbook_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_entries_reported_by_fkey"
            columns: ["reported_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_entries_resolved_by_fkey"
            columns: ["resolved_by"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_entries_validated_by_fkey"
            columns: ["validated_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      logbook_entry_materials: {
        Row: {
          created_at: string
          id: string
          inventory_item_id: string
          logbook_entry_id: string
          quantity_used: number
        }
        Insert: {
          created_at?: string
          id?: string
          inventory_item_id: string
          logbook_entry_id: string
          quantity_used: number
        }
        Update: {
          created_at?: string
          id?: string
          inventory_item_id?: string
          logbook_entry_id?: string
          quantity_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "logbook_entry_materials_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_entry_materials_logbook_entry_id_fkey"
            columns: ["logbook_entry_id"]
            referencedRelation: "logbook_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      logbook_types: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          registrant_job_position_id: string | null
          report_frequency_days: number
          requires_supervisor_validation: boolean
          responsible_job_position_id: string
          status: Database["public"]["Enums"]["employee_status"]
          supervisor_job_position_id: string | null
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          name: string
          registrant_job_position_id?: string | null
          report_frequency_days?: number
          requires_supervisor_validation?: boolean
          responsible_job_position_id: string
          status?: Database["public"]["Enums"]["employee_status"]
          supervisor_job_position_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          registrant_job_position_id?: string | null
          report_frequency_days?: number
          requires_supervisor_validation?: boolean
          responsible_job_position_id?: string
          status?: Database["public"]["Enums"]["employee_status"]
          supervisor_job_position_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "logbook_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_types_registrant_job_position_id_fkey"
            columns: ["registrant_job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_types_responsible_job_position_id_fkey"
            columns: ["responsible_job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logbook_types_supervisor_job_position_id_fkey"
            columns: ["supervisor_job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_types: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          execution_days: number
          id: string
          interview_type_id: string | null
          name: string
          send_survey: boolean
          status: Database["public"]["Enums"]["employee_status"]
          survey_days_after: number | null
        }
        Insert: {
          company_id?: string
          created_at?: string
          description?: string | null
          execution_days?: number
          id?: string
          interview_type_id?: string | null
          name: string
          send_survey?: boolean
          status?: Database["public"]["Enums"]["employee_status"]
          survey_days_after?: number | null
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          execution_days?: number
          id?: string
          interview_type_id?: string | null
          name?: string
          send_survey?: boolean
          status?: Database["public"]["Enums"]["employee_status"]
          survey_days_after?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_types_interview_type_id_fkey"
            columns: ["interview_type_id"]
            referencedRelation: "interview_types"
            referencedColumns: ["id"]
          },
        ]
      }
      mantenimientos_dotacion: {
        Row: {
          created_at: string
          descripcion: string
          estado_equipo: string | null
          fecha: string
          foto: string | null
          fotos: Json | null
          hotel_id: string
          id: string
          tipo_dotacion_id: string
          tipo_evento: string
        }
        Insert: {
          created_at?: string
          descripcion: string
          estado_equipo?: string | null
          fecha?: string
          foto?: string | null
          fotos?: Json | null
          hotel_id: string
          id?: string
          tipo_dotacion_id: string
          tipo_evento?: string
        }
        Update: {
          created_at?: string
          descripcion?: string
          estado_equipo?: string | null
          fecha?: string
          foto?: string | null
          fotos?: Json | null
          hotel_id?: string
          id?: string
          tipo_dotacion_id?: string
          tipo_evento?: string
        }
        Relationships: [
          {
            foreignKeyName: "mantenimientos_dotacion_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mantenimientos_dotacion_tipo_dotacion_id_fkey"
            columns: ["tipo_dotacion_id"]
            referencedRelation: "tipos_dotacion"
            referencedColumns: ["id"]
          },
        ]
      }
      memo_types: {
        Row: {
          body_template: string | null
          company_id: string
          created_at: string
          description: string | null
          id: string
          legal_basis: string | null
          name: string
          requires_descargos: boolean
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          body_template?: string | null
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          legal_basis?: string | null
          name: string
          requires_descargos?: boolean
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          body_template?: string | null
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          legal_basis?: string | null
          name?: string
          requires_descargos?: boolean
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "memo_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      memos: {
        Row: {
          body: string
          company_id: string
          created_at: string
          descargos_submitted_at: string | null
          descargos_text: string | null
          email_sent_at: string | null
          employee_id: string
          id: string
          issued_at: string
          issued_by: string | null
          memo_type_id: string | null
          requires_descargos: boolean
          signature_data: string | null
          signed_at: string | null
          signed_by_name: string | null
          status: Database["public"]["Enums"]["memo_status"]
          subject: string
          whatsapp_sent_at: string | null
        }
        Insert: {
          body: string
          company_id?: string
          created_at?: string
          descargos_submitted_at?: string | null
          descargos_text?: string | null
          email_sent_at?: string | null
          employee_id: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          memo_type_id?: string | null
          requires_descargos?: boolean
          signature_data?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          status?: Database["public"]["Enums"]["memo_status"]
          subject: string
          whatsapp_sent_at?: string | null
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          descargos_submitted_at?: string | null
          descargos_text?: string | null
          email_sent_at?: string | null
          employee_id?: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          memo_type_id?: string | null
          requires_descargos?: boolean
          signature_data?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          status?: Database["public"]["Enums"]["memo_status"]
          subject?: string
          whatsapp_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "memos_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memos_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memos_issued_by_fkey"
            columns: ["issued_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memos_memo_type_id_fkey"
            columns: ["memo_type_id"]
            referencedRelation: "memo_types"
            referencedColumns: ["id"]
          },
        ]
      }
      menus: {
        Row: {
          activo: boolean
          codigo: string
          created_at: string
          descripcion: string | null
          icono: string | null
          id: string
          nombre: string
          orden: number
          padre_id: string | null
          ruta: string | null
        }
        Insert: {
          activo?: boolean
          codigo: string
          created_at?: string
          descripcion?: string | null
          icono?: string | null
          id?: string
          nombre: string
          orden?: number
          padre_id?: string | null
          ruta?: string | null
        }
        Update: {
          activo?: boolean
          codigo?: string
          created_at?: string
          descripcion?: string | null
          icono?: string | null
          id?: string
          nombre?: string
          orden?: number
          padre_id?: string | null
          ruta?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "menus_padre_id_fkey"
            columns: ["padre_id"]
            referencedRelation: "menus"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_shift_entries: {
        Row: {
          attendance_status: string
          created_at: string
          day: string
          id: string
          is_replacement: boolean
          notes: string | null
          replaced_employee_id: string | null
          schedule_id: string
          shift_type_id: string | null
          site_id: string | null
        }
        Insert: {
          attendance_status?: string
          created_at?: string
          day: string
          id?: string
          is_replacement?: boolean
          notes?: string | null
          replaced_employee_id?: string | null
          schedule_id: string
          shift_type_id?: string | null
          site_id?: string | null
        }
        Update: {
          attendance_status?: string
          created_at?: string
          day?: string
          id?: string
          is_replacement?: boolean
          notes?: string | null
          replaced_employee_id?: string | null
          schedule_id?: string
          shift_type_id?: string | null
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "monthly_shift_entries_replaced_employee_id_fkey"
            columns: ["replaced_employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_shift_entries_schedule_id_fkey"
            columns: ["schedule_id"]
            referencedRelation: "monthly_shift_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_shift_entries_shift_type_id_fkey"
            columns: ["shift_type_id"]
            referencedRelation: "shift_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_shift_entries_site_id_fkey"
            columns: ["site_id"]
            referencedRelation: "client_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_shift_schedules: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          company_id: string
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          month: number
          status: string
          updated_at: string
          year: number
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          month: number
          status?: string
          updated_at?: string
          year: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          month?: number
          status?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "monthly_shift_schedules_approved_by_fkey"
            columns: ["approved_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_shift_schedules_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_shift_schedules_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_shift_schedules_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      nacionalidades: {
        Row: {
          codigo: string
          created_at: string
          id: string
          nombre: string
        }
        Insert: {
          codigo: string
          created_at?: string
          id?: string
          nombre: string
        }
        Update: {
          codigo?: string
          created_at?: string
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      neighborhoods: {
        Row: {
          city_id: string
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          city_id: string
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          city_id?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "neighborhoods_city_id_fkey"
            columns: ["city_id"]
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "neighborhoods_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_concepts_catalog: {
        Row: {
          code: string
          company_id: string
          created_at: string
          id: string
          kind: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          code: string
          company_id?: string
          created_at?: string
          id?: string
          kind: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          id?: string
          kind?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "nomina_concepts_catalog_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_documents: {
        Row: {
          company_id: string
          comprobante_total: number
          created_at: string
          cune: string | null
          deduccion_total: number
          devengado_total: number
          dian_response: Json | null
          employee_id: string
          generated_at: string | null
          id: string
          numero: string | null
          origin_cune: string | null
          pdf_url: string | null
          status: string
          tipo_nota: number | null
          tipo_xml: number
          vigencia_month: number
          vigencia_year: number
          xml_url: string | null
        }
        Insert: {
          company_id?: string
          comprobante_total?: number
          created_at?: string
          cune?: string | null
          deduccion_total?: number
          devengado_total?: number
          dian_response?: Json | null
          employee_id: string
          generated_at?: string | null
          id?: string
          numero?: string | null
          origin_cune?: string | null
          pdf_url?: string | null
          status?: string
          tipo_nota?: number | null
          tipo_xml?: number
          vigencia_month: number
          vigencia_year: number
          xml_url?: string | null
        }
        Update: {
          company_id?: string
          comprobante_total?: number
          created_at?: string
          cune?: string | null
          deduccion_total?: number
          devengado_total?: number
          dian_response?: Json | null
          employee_id?: string
          generated_at?: string | null
          id?: string
          numero?: string | null
          origin_cune?: string | null
          pdf_url?: string | null
          status?: string
          tipo_nota?: number | null
          tipo_xml?: number
          vigencia_month?: number
          vigencia_year?: number
          xml_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nomina_documents_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_documents_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      operador_habitaciones: {
        Row: {
          documento: string | null
          documento_nombre: string | null
          habitacion_id: string
          hotel_id: string
          id: string
          operador_id: string
        }
        Insert: {
          documento?: string | null
          documento_nombre?: string | null
          habitacion_id: string
          hotel_id: string
          id?: string
          operador_id: string
        }
        Update: {
          documento?: string | null
          documento_nombre?: string | null
          habitacion_id?: string
          hotel_id?: string
          id?: string
          operador_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operador_habitaciones_habitacion_id_fkey"
            columns: ["habitacion_id"]
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operador_habitaciones_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operador_habitaciones_operador_id_fkey"
            columns: ["operador_id"]
            referencedRelation: "operadores"
            referencedColumns: ["id"]
          },
        ]
      }
      operadores: {
        Row: {
          activo: boolean
          apoderado_documento: string | null
          apoderado_email: string | null
          apoderado_nombre: string | null
          apoderado_telefono: string | null
          created_at: string
          hotel_id: string
          id: string
          poder_documento: string | null
          poder_referencia: string | null
          propietario_id: string | null
          rol_id: string | null
          tipo_operador: string
          usuario_id: string
        }
        Insert: {
          activo?: boolean
          apoderado_documento?: string | null
          apoderado_email?: string | null
          apoderado_nombre?: string | null
          apoderado_telefono?: string | null
          created_at?: string
          hotel_id: string
          id?: string
          poder_documento?: string | null
          poder_referencia?: string | null
          propietario_id?: string | null
          rol_id?: string | null
          tipo_operador?: string
          usuario_id: string
        }
        Update: {
          activo?: boolean
          apoderado_documento?: string | null
          apoderado_email?: string | null
          apoderado_nombre?: string | null
          apoderado_telefono?: string | null
          created_at?: string
          hotel_id?: string
          id?: string
          poder_documento?: string | null
          poder_referencia?: string | null
          propietario_id?: string | null
          rol_id?: string | null
          tipo_operador?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operadores_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operadores_propietario_id_fkey"
            columns: ["propietario_id"]
            referencedRelation: "propietarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operadores_rol_id_fkey"
            columns: ["rol_id"]
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos: {
        Row: {
          created_at: string
          fecha_pago: string
          hotel_id: string
          id: string
          metodo: string
          monto: number
          referencia: string | null
          reserva_id: string | null
        }
        Insert: {
          created_at?: string
          fecha_pago?: string
          hotel_id: string
          id?: string
          metodo?: string
          monto?: number
          referencia?: string | null
          reserva_id?: string | null
        }
        Update: {
          created_at?: string
          fecha_pago?: string
          hotel_id?: string
          id?: string
          metodo?: string
          monto?: number
          referencia?: string | null
          reserva_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagos_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_reserva_id_fkey"
            columns: ["reserva_id"]
            referencedRelation: "reservas"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_applications: {
        Row: {
          amount: number
          applied_to_capital: number
          applied_to_interest: number
          company_id: string
          created_at: string
          id: string
          invoice_id: string
          payment_id: string
        }
        Insert: {
          amount?: number
          applied_to_capital?: number
          applied_to_interest?: number
          company_id?: string
          created_at?: string
          id?: string
          invoice_id: string
          payment_id: string
        }
        Update: {
          amount?: number
          applied_to_capital?: number
          applied_to_interest?: number
          company_id?: string
          created_at?: string
          id?: string
          invoice_id?: string
          payment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_applications_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_applications_invoice_id_fkey"
            columns: ["invoice_id"]
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_applications_payment_id_fkey"
            columns: ["payment_id"]
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_format_fields: {
        Row: {
          column_label: string
          column_width: number
          company_id: string
          created_at: string
          data_format: string
          field_order: number
          fixed_value: string | null
          format_code: string
          id: string
          section: Database["public"]["Enums"]["payment_field_section"]
          source_field: string | null
          source_origin: Database["public"]["Enums"]["payment_field_origin"]
        }
        Insert: {
          column_label: string
          column_width?: number
          company_id?: string
          created_at?: string
          data_format?: string
          field_order?: number
          fixed_value?: string | null
          format_code: string
          id?: string
          section?: Database["public"]["Enums"]["payment_field_section"]
          source_field?: string | null
          source_origin?: Database["public"]["Enums"]["payment_field_origin"]
        }
        Update: {
          column_label?: string
          column_width?: number
          company_id?: string
          created_at?: string
          data_format?: string
          field_order?: number
          fixed_value?: string | null
          format_code?: string
          id?: string
          section?: Database["public"]["Enums"]["payment_field_section"]
          source_field?: string | null
          source_origin?: Database["public"]["Enums"]["payment_field_origin"]
        }
        Relationships: [
          {
            foreignKeyName: "payment_format_fields_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_formats: {
        Row: {
          code: string
          company_id: string
          created_at: string
          file_prefix: string
          has_payer_section: boolean
          id: string
          label: string
          sheet_name: string
        }
        Insert: {
          code: string
          company_id?: string
          created_at?: string
          file_prefix?: string
          has_payer_section?: boolean
          id?: string
          label: string
          sheet_name?: string
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          file_prefix?: string
          has_payer_section?: boolean
          id?: string
          label?: string
          sheet_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_formats_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_promises: {
        Row: {
          amount: number
          client_id: string
          company_id: string
          created_at: string
          fulfilled_at: string | null
          gestor_name: string | null
          id: string
          notes: string | null
          promise_date: string
          status: string
        }
        Insert: {
          amount?: number
          client_id: string
          company_id?: string
          created_at?: string
          fulfilled_at?: string | null
          gestor_name?: string | null
          id?: string
          notes?: string | null
          promise_date: string
          status?: string
        }
        Update: {
          amount?: number
          client_id?: string
          company_id?: string
          created_at?: string
          fulfilled_at?: string | null
          gestor_name?: string | null
          id?: string
          notes?: string | null
          promise_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_promises_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_promises_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_reversals: {
        Row: {
          amount: number
          company_id: string
          id: string
          payment_id: string
          reason: string | null
          reversed_at: string
          reversed_by: string | null
          reversed_by_name: string | null
        }
        Insert: {
          amount?: number
          company_id?: string
          id?: string
          payment_id: string
          reason?: string | null
          reversed_at?: string
          reversed_by?: string | null
          reversed_by_name?: string | null
        }
        Update: {
          amount?: number
          company_id?: string
          id?: string
          payment_id?: string
          reason?: string | null
          reversed_at?: string
          reversed_by?: string | null
          reversed_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_reversals_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_reversals_payment_id_fkey"
            columns: ["payment_id"]
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_reversals_reversed_by_fkey"
            columns: ["reversed_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          applied_amount: number
          bank_account_id: string | null
          client_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          payment_date: string
          payment_means_id: string | null
          reference: string | null
          status: string
          voucher_url: string | null
        }
        Insert: {
          amount?: number
          applied_amount?: number
          bank_account_id?: string | null
          client_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          payment_date?: string
          payment_means_id?: string | null
          reference?: string | null
          status?: string
          voucher_url?: string | null
        }
        Update: {
          amount?: number
          applied_amount?: number
          bank_account_id?: string | null
          client_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          payment_date?: string
          payment_means_id?: string | null
          reference?: string | null
          status?: string
          voucher_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_bank_account_id_fkey"
            columns: ["bank_account_id"]
            referencedRelation: "company_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_payment_means_id_fkey"
            columns: ["payment_means_id"]
            referencedRelation: "dian_payment_means"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_event_types: {
        Row: {
          affects_prestacional: boolean
          affects_salary: boolean
          affects_ss: boolean
          code: string
          company_id: string
          created_at: string
          dian_element: string | null
          id: string
          is_manual: boolean
          name: string
          pays_transport_allowance: boolean
          reporta_nomina_electronica: boolean | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          affects_prestacional?: boolean
          affects_salary?: boolean
          affects_ss?: boolean
          code: string
          company_id?: string
          created_at?: string
          dian_element?: string | null
          id?: string
          is_manual?: boolean
          name: string
          pays_transport_allowance?: boolean
          reporta_nomina_electronica?: boolean | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          affects_prestacional?: boolean
          affects_salary?: boolean
          affects_ss?: boolean
          code?: string
          company_id?: string
          created_at?: string
          dian_element?: string | null
          id?: string
          is_manual?: boolean
          name?: string
          pays_transport_allowance?: boolean
          reporta_nomina_electronica?: boolean | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "payroll_event_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_events: {
        Row: {
          amount: number | null
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          employee_id: string
          end_date: string | null
          event_type_id: string | null
          hours: number | null
          id: string
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: Database["public"]["Enums"]["payroll_event_status"]
          support_file_name: string | null
          support_url: string | null
          type: Database["public"]["Enums"]["payroll_event_type"] | null
        }
        Insert: {
          amount?: number | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id: string
          end_date?: string | null
          event_type_id?: string | null
          hours?: number | null
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["payroll_event_status"]
          support_file_name?: string | null
          support_url?: string | null
          type?: Database["public"]["Enums"]["payroll_event_type"] | null
        }
        Update: {
          amount?: number | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id?: string
          end_date?: string | null
          event_type_id?: string | null
          hours?: number | null
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["payroll_event_status"]
          support_file_name?: string | null
          support_url?: string | null
          type?: Database["public"]["Enums"]["payroll_event_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_events_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_events_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_events_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_events_event_type_id_fkey"
            columns: ["event_type_id"]
            referencedRelation: "payroll_event_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_events_reviewed_by_fkey"
            columns: ["reviewed_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_period_settings: {
        Row: {
          company_id: string
          created_at: string
          day_end_time: string
          day_start_time: string
          id: string
          night_end_time: string
          night_start_time: string
          vigencia_year: number
        }
        Insert: {
          company_id?: string
          created_at?: string
          day_end_time?: string
          day_start_time?: string
          id?: string
          night_end_time?: string
          night_start_time?: string
          vigencia_year?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          day_end_time?: string
          day_start_time?: string
          id?: string
          night_end_time?: string
          night_start_time?: string
          vigencia_year?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_period_settings_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_run_lines: {
        Row: {
          base_salary: number
          cesantias_prov: number
          created_at: string
          detail: Json
          dominical_festivo_hours: number
          dominical_festivo_pay: number
          employee_id: string
          extra_diurna_hours: number
          extra_diurna_pay: number
          extra_dominical_diurna_hours: number
          extra_dominical_diurna_pay: number
          extra_dominical_nocturna_hours: number
          extra_dominical_nocturna_pay: number
          extra_nocturna_hours: number
          extra_nocturna_pay: number
          extralegal_allowance: number
          food_allowance: number
          gross_total: number
          health_deduction: number
          id: string
          incapacidad_pay: number
          intereses_cesantias_prov: number
          net_total: number
          non_salary_bonuses_total: number
          novedades_bonuses: number
          novedades_deductions: number
          ordinary_hours: number
          ordinary_pay: number
          pension_deduction: number
          performance_bonus: number
          prima_prov: number
          recargo_nocturno_hours: number
          recargo_nocturno_pay: number
          run_id: string
          special_dates_bonus: number
          transport_allowance: number
          vacaciones_prov: number
          worked_days: number
        }
        Insert: {
          base_salary?: number
          cesantias_prov?: number
          created_at?: string
          detail?: Json
          dominical_festivo_hours?: number
          dominical_festivo_pay?: number
          employee_id: string
          extra_diurna_hours?: number
          extra_diurna_pay?: number
          extra_dominical_diurna_hours?: number
          extra_dominical_diurna_pay?: number
          extra_dominical_nocturna_hours?: number
          extra_dominical_nocturna_pay?: number
          extra_nocturna_hours?: number
          extra_nocturna_pay?: number
          extralegal_allowance?: number
          food_allowance?: number
          gross_total?: number
          health_deduction?: number
          id?: string
          incapacidad_pay?: number
          intereses_cesantias_prov?: number
          net_total?: number
          non_salary_bonuses_total?: number
          novedades_bonuses?: number
          novedades_deductions?: number
          ordinary_hours?: number
          ordinary_pay?: number
          pension_deduction?: number
          performance_bonus?: number
          prima_prov?: number
          recargo_nocturno_hours?: number
          recargo_nocturno_pay?: number
          run_id: string
          special_dates_bonus?: number
          transport_allowance?: number
          vacaciones_prov?: number
          worked_days?: number
        }
        Update: {
          base_salary?: number
          cesantias_prov?: number
          created_at?: string
          detail?: Json
          dominical_festivo_hours?: number
          dominical_festivo_pay?: number
          employee_id?: string
          extra_diurna_hours?: number
          extra_diurna_pay?: number
          extra_dominical_diurna_hours?: number
          extra_dominical_diurna_pay?: number
          extra_dominical_nocturna_hours?: number
          extra_dominical_nocturna_pay?: number
          extra_nocturna_hours?: number
          extra_nocturna_pay?: number
          extralegal_allowance?: number
          food_allowance?: number
          gross_total?: number
          health_deduction?: number
          id?: string
          incapacidad_pay?: number
          intereses_cesantias_prov?: number
          net_total?: number
          non_salary_bonuses_total?: number
          novedades_bonuses?: number
          novedades_deductions?: number
          ordinary_hours?: number
          ordinary_pay?: number
          pension_deduction?: number
          performance_bonus?: number
          prima_prov?: number
          recargo_nocturno_hours?: number
          recargo_nocturno_pay?: number
          run_id?: string
          special_dates_bonus?: number
          transport_allowance?: number
          vacaciones_prov?: number
          worked_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_run_lines_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_run_lines_run_id_fkey"
            columns: ["run_id"]
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          closed_at: string | null
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          month: number
          pay_period: string
          status: string
          year: number
        }
        Insert: {
          closed_at?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          month: number
          pay_period?: string
          status?: string
          year: number
        }
        Update: {
          closed_at?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          month?: number
          pay_period?: string
          status?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_runs_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_runs_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pension_funds: {
        Row: {
          access_password: string | null
          access_username: string | null
          address: string | null
          advisor_name: string | null
          code: string | null
          company_id: string
          created_at: string
          email: string | null
          id: string
          management_url: string | null
          name: string
          notes: string | null
          phone: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "pension_funds_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      perfil_menus: {
        Row: {
          id: string
          menu_id: string
          perfil_id: string
        }
        Insert: {
          id?: string
          menu_id: string
          perfil_id: string
        }
        Update: {
          id?: string
          menu_id?: string
          perfil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "perfil_menus_menu_id_fkey"
            columns: ["menu_id"]
            referencedRelation: "menus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perfil_menus_perfil_id_fkey"
            columns: ["perfil_id"]
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      perfiles: {
        Row: {
          activo: boolean
          created_at: string
          descripcion: string | null
          id: string
          nombre: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      permission_requests: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approver_job_position_id: string | null
          approver_signature_data: string | null
          approver_signed_by_name: string | null
          company_id: string
          created_at: string
          created_by: string | null
          employee_id: string
          employee_signature_data: string | null
          employee_signed_at: string | null
          employee_signed_by_name: string | null
          end_date: string | null
          hours_requested: number | null
          id: string
          payroll_event_id: string | null
          permission_type_id: string
          reason: string | null
          rejection_reason: string | null
          start_date: string
          status: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approver_job_position_id?: string | null
          approver_signature_data?: string | null
          approver_signed_by_name?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          employee_id: string
          employee_signature_data?: string | null
          employee_signed_at?: string | null
          employee_signed_by_name?: string | null
          end_date?: string | null
          hours_requested?: number | null
          id?: string
          payroll_event_id?: string | null
          permission_type_id: string
          reason?: string | null
          rejection_reason?: string | null
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approver_job_position_id?: string | null
          approver_signature_data?: string | null
          approver_signed_by_name?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string
          employee_signature_data?: string | null
          employee_signed_at?: string | null
          employee_signed_by_name?: string | null
          end_date?: string | null
          hours_requested?: number | null
          id?: string
          payroll_event_id?: string | null
          permission_type_id?: string
          reason?: string | null
          rejection_reason?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "permission_requests_approved_by_fkey"
            columns: ["approved_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permission_requests_approver_job_position_id_fkey"
            columns: ["approver_job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permission_requests_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permission_requests_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permission_requests_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permission_requests_payroll_event_id_fkey"
            columns: ["payroll_event_id"]
            referencedRelation: "payroll_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permission_requests_permission_type_id_fkey"
            columns: ["permission_type_id"]
            referencedRelation: "permission_types"
            referencedColumns: ["id"]
          },
        ]
      }
      permission_types: {
        Row: {
          approving_job_position_id: string | null
          causes_payroll_deduction: boolean
          company_id: string
          created_at: string
          deduction_hours: number | null
          id: string
          is_legal: boolean
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          approving_job_position_id?: string | null
          causes_payroll_deduction?: boolean
          company_id?: string
          created_at?: string
          deduction_hours?: number | null
          id?: string
          is_legal?: boolean
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          approving_job_position_id?: string | null
          causes_payroll_deduction?: boolean
          company_id?: string
          created_at?: string
          deduction_hours?: number | null
          id?: string
          is_legal?: boolean
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "permission_types_approving_job_position_id_fkey"
            columns: ["approving_job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permission_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      personnel_request_schedules: {
        Row: {
          activity_id: string
          created_at: string
          days_of_week: string[]
          end_time: string | null
          id: string
          personnel_request_id: string
          start_time: string | null
        }
        Insert: {
          activity_id: string
          created_at?: string
          days_of_week?: string[]
          end_time?: string | null
          id?: string
          personnel_request_id: string
          start_time?: string | null
        }
        Update: {
          activity_id?: string
          created_at?: string
          days_of_week?: string[]
          end_time?: string | null
          id?: string
          personnel_request_id?: string
          start_time?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "personnel_request_schedules_activity_id_fkey"
            columns: ["activity_id"]
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_request_schedules_personnel_request_id_fkey"
            columns: ["personnel_request_id"]
            referencedRelation: "personnel_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      personnel_request_types: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "personnel_request_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      personnel_requests: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          client_id: string
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          justification: string | null
          quantity: number
          rejected_by: string | null
          rejected_stage: string | null
          rejection_reason: string | null
          request_date: string
          request_type_id: string
          requested_job_position_id: string
          requesting_area_id: string
          requesting_job_position_id: string
          rrhh_notes: string | null
          rrhh_validated_at: string | null
          rrhh_validated_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          client_id: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          justification?: string | null
          quantity: number
          rejected_by?: string | null
          rejected_stage?: string | null
          rejection_reason?: string | null
          request_date?: string
          request_type_id: string
          requested_job_position_id: string
          requesting_area_id: string
          requesting_job_position_id: string
          rrhh_notes?: string | null
          rrhh_validated_at?: string | null
          rrhh_validated_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          client_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          justification?: string | null
          quantity?: number
          rejected_by?: string | null
          rejected_stage?: string | null
          rejection_reason?: string | null
          request_date?: string
          request_type_id?: string
          requested_job_position_id?: string
          requesting_area_id?: string
          requesting_job_position_id?: string
          rrhh_notes?: string | null
          rrhh_validated_at?: string | null
          rrhh_validated_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "personnel_requests_approved_by_fkey"
            columns: ["approved_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_requests_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_requests_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_requests_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_requests_rejected_by_fkey"
            columns: ["rejected_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_requests_request_type_id_fkey"
            columns: ["request_type_id"]
            referencedRelation: "personnel_request_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_requests_requested_job_position_id_fkey"
            columns: ["requested_job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_requests_requesting_area_id_fkey"
            columns: ["requesting_area_id"]
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_requests_requesting_job_position_id_fkey"
            columns: ["requesting_job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personnel_requests_rrhh_validated_by_fkey"
            columns: ["rrhh_validated_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      presence_checks: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          employee_id: string
          expires_at: string
          id: string
          inside_geofence: boolean | null
          latitude: number | null
          longitude: number | null
          responded_at: string | null
          sent_at: string
          shift_entry_id: string | null
          status: string
          token_hash: string
          verification_token: string
        }
        Insert: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          employee_id: string
          expires_at: string
          id?: string
          inside_geofence?: boolean | null
          latitude?: number | null
          longitude?: number | null
          responded_at?: string | null
          sent_at?: string
          shift_entry_id?: string | null
          status?: string
          token_hash: string
          verification_token: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string
          expires_at?: string
          id?: string
          inside_geofence?: boolean | null
          latitude?: number | null
          longitude?: number | null
          responded_at?: string | null
          sent_at?: string
          shift_entry_id?: string | null
          status?: string
          token_hash?: string
          verification_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "presence_checks_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presence_checks_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presence_checks_shift_entry_id_fkey"
            columns: ["shift_entry_id"]
            referencedRelation: "monthly_shift_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          access_profile_id: string | null
          company_id: string
          created_at: string
          deletion_password: string | null
          employee_id: string | null
          full_name: string
          id: string
          is_platform_admin: boolean
          receives_attendance_alerts: boolean
          role: Database["public"]["Enums"]["app_role"]
          role_id: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          access_profile_id?: string | null
          company_id?: string
          created_at?: string
          deletion_password?: string | null
          employee_id?: string | null
          full_name: string
          id: string
          is_platform_admin?: boolean
          receives_attendance_alerts?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          role_id?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          access_profile_id?: string | null
          company_id?: string
          created_at?: string
          deletion_password?: string | null
          employee_id?: string | null
          full_name?: string
          id?: string
          is_platform_admin?: boolean
          receives_attendance_alerts?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          role_id?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_access_profile_id_fkey"
            columns: ["access_profile_id"]
            referencedRelation: "access_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_role_id_fkey"
            columns: ["role_id"]
            referencedRelation: "role_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      propietario_habitaciones: {
        Row: {
          habitacion_id: string
          hotel_id: string
          id: string
          propietario_id: string
        }
        Insert: {
          habitacion_id: string
          hotel_id: string
          id?: string
          propietario_id: string
        }
        Update: {
          habitacion_id?: string
          hotel_id?: string
          id?: string
          propietario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "propietario_habitaciones_habitacion_id_fkey"
            columns: ["habitacion_id"]
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "propietario_habitaciones_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "propietario_habitaciones_propietario_id_fkey"
            columns: ["propietario_id"]
            referencedRelation: "propietarios"
            referencedColumns: ["id"]
          },
        ]
      }
      propietarios: {
        Row: {
          apellido: string | null
          created_at: string
          direccion: string | null
          documento: string | null
          email: string | null
          hotel_id: string
          id: string
          nombre: string
          notas: string | null
          telefono: string | null
        }
        Insert: {
          apellido?: string | null
          created_at?: string
          direccion?: string | null
          documento?: string | null
          email?: string | null
          hotel_id: string
          id?: string
          nombre: string
          notas?: string | null
          telefono?: string | null
        }
        Update: {
          apellido?: string | null
          created_at?: string
          direccion?: string | null
          documento?: string | null
          email?: string | null
          hotel_id?: string
          id?: string
          nombre?: string
          notas?: string | null
          telefono?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "propietarios_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_addons: {
        Row: {
          addon_id: string
          quote_id: string
        }
        Insert: {
          addon_id: string
          quote_id: string
        }
        Update: {
          addon_id?: string
          quote_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_addons_addon_id_fkey"
            columns: ["addon_id"]
            referencedRelation: "contract_addon_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_addons_quote_id_fkey"
            columns: ["quote_id"]
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_services: {
        Row: {
          created_at: string
          days_of_week: string[]
          flexible_schedule: boolean
          id: string
          job_position_id: string | null
          quote_id: string
          service_type_id: string
          shift_end_time: string | null
          shift_start_time: string | null
          staff_count: number
          unit_rate: number
        }
        Insert: {
          created_at?: string
          days_of_week?: string[]
          flexible_schedule?: boolean
          id?: string
          job_position_id?: string | null
          quote_id: string
          service_type_id: string
          shift_end_time?: string | null
          shift_start_time?: string | null
          staff_count?: number
          unit_rate?: number
        }
        Update: {
          created_at?: string
          days_of_week?: string[]
          flexible_schedule?: boolean
          id?: string
          job_position_id?: string | null
          quote_id?: string
          service_type_id?: string
          shift_end_time?: string | null
          shift_start_time?: string | null
          staff_count?: number
          unit_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_services_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_services_quote_id_fkey"
            columns: ["quote_id"]
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_services_service_type_id_fkey"
            columns: ["service_type_id"]
            referencedRelation: "service_types"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          approved_at: string | null
          billing_terms: string | null
          client_id: string
          client_photo_url: string | null
          client_signature_data: string | null
          client_signed_at: string | null
          client_signed_by_name: string | null
          company_id: string
          contract_id: string | null
          created_at: string
          custom_clause_text: string | null
          id: string
          issue_date: string
          link_disabled: boolean
          monthly_rate: number | null
          notes: string | null
          public_token: string
          quote_number: string | null
          staff_count: number | null
          status: string
          valid_until: string | null
        }
        Insert: {
          approved_at?: string | null
          billing_terms?: string | null
          client_id: string
          client_photo_url?: string | null
          client_signature_data?: string | null
          client_signed_at?: string | null
          client_signed_by_name?: string | null
          company_id?: string
          contract_id?: string | null
          created_at?: string
          custom_clause_text?: string | null
          id?: string
          issue_date?: string
          link_disabled?: boolean
          monthly_rate?: number | null
          notes?: string | null
          public_token?: string
          quote_number?: string | null
          staff_count?: number | null
          status?: string
          valid_until?: string | null
        }
        Update: {
          approved_at?: string | null
          billing_terms?: string | null
          client_id?: string
          client_photo_url?: string | null
          client_signature_data?: string | null
          client_signed_at?: string | null
          client_signed_by_name?: string | null
          company_id?: string
          contract_id?: string | null
          created_at?: string
          custom_clause_text?: string | null
          id?: string
          issue_date?: string
          link_disabled?: boolean
          monthly_rate?: number | null
          notes?: string | null
          public_token?: string
          quote_number?: string | null
          staff_count?: number | null
          status?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_contract_id_fkey"
            columns: ["contract_id"]
            referencedRelation: "client_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      reservas: {
        Row: {
          created_at: string
          created_by: string | null
          estado: string
          fecha_entrada: string
          fecha_salida: string
          habitacion_id: string | null
          hotel_id: string
          huesped_id: string | null
          id: string
          monto_total: number
          notas: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          estado?: string
          fecha_entrada: string
          fecha_salida: string
          habitacion_id?: string | null
          hotel_id: string
          huesped_id?: string | null
          id?: string
          monto_total?: number
          notas?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          estado?: string
          fecha_entrada?: string
          fecha_salida?: string
          habitacion_id?: string | null
          hotel_id?: string
          huesped_id?: string | null
          id?: string
          monto_total?: number
          notas?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservas_habitacion_id_fkey"
            columns: ["habitacion_id"]
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_huesped_id_fkey"
            columns: ["huesped_id"]
            referencedRelation: "huespedes"
            referencedColumns: ["id"]
          },
        ]
      }
      resignation_acceptances: {
        Row: {
          company_id: string
          created_at: string
          employee_document: string
          employee_id: string
          employee_name: string
          employee_photo_url: string | null
          employee_signature_data: string | null
          exam_decision: string | null
          id: string
          job_position_name: string | null
          link_disabled: boolean
          public_token: string | null
          resignation_date: string
          signed_at: string | null
          status: string
          termination_date: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          employee_document: string
          employee_id: string
          employee_name: string
          employee_photo_url?: string | null
          employee_signature_data?: string | null
          exam_decision?: string | null
          id?: string
          job_position_name?: string | null
          link_disabled?: boolean
          public_token?: string | null
          resignation_date: string
          signed_at?: string | null
          status?: string
          termination_date: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          employee_document?: string
          employee_id?: string
          employee_name?: string
          employee_photo_url?: string | null
          employee_signature_data?: string | null
          exam_decision?: string | null
          id?: string
          job_position_name?: string | null
          link_disabled?: boolean
          public_token?: string | null
          resignation_date?: string
          signed_at?: string | null
          status?: string
          termination_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "resignation_acceptances_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resignation_acceptances_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      resume_bank: {
        Row: {
          city_id: string | null
          company_id: string
          created_at: string
          department_id: string | null
          document_id: string | null
          email: string | null
          full_name: string
          id: string
          job_position_id: string | null
          neighborhood_id: string | null
          notes: string | null
          phone: string | null
          resume_name: string | null
          resume_url: string | null
          status: Database["public"]["Enums"]["employee_status"]
          updated_at: string
        }
        Insert: {
          city_id?: string | null
          company_id: string
          created_at?: string
          department_id?: string | null
          document_id?: string | null
          email?: string | null
          full_name: string
          id?: string
          job_position_id?: string | null
          neighborhood_id?: string | null
          notes?: string | null
          phone?: string | null
          resume_name?: string | null
          resume_url?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          updated_at?: string
        }
        Update: {
          city_id?: string | null
          company_id?: string
          created_at?: string
          department_id?: string | null
          document_id?: string | null
          email?: string | null
          full_name?: string
          id?: string
          job_position_id?: string | null
          neighborhood_id?: string | null
          notes?: string | null
          phone?: string | null
          resume_name?: string | null
          resume_url?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "resume_bank_city_id_fkey"
            columns: ["city_id"]
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resume_bank_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resume_bank_department_id_fkey"
            columns: ["department_id"]
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resume_bank_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resume_bank_neighborhood_id_fkey"
            columns: ["neighborhood_id"]
            referencedRelation: "neighborhoods"
            referencedColumns: ["id"]
          },
        ]
      }
      resume_job_positions: {
        Row: {
          company_id: string
          created_at: string
          id: string
          job_position_id: string
          resume_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          job_position_id: string
          resume_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          job_position_id?: string
          resume_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "resume_job_positions_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resume_job_positions_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resume_job_positions_resume_id_fkey"
            columns: ["resume_id"]
            referencedRelation: "resume_bank"
            referencedColumns: ["id"]
          },
        ]
      }
      role_menus: {
        Row: {
          id: string
          menu_id: string
          rol_id: string
        }
        Insert: {
          id?: string
          menu_id: string
          rol_id: string
        }
        Update: {
          id?: string
          menu_id?: string
          rol_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_menus_menu_id_fkey"
            columns: ["menu_id"]
            referencedRelation: "menus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_menus_rol_id_fkey"
            columns: ["rol_id"]
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_modules: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          id: string
          is_system: boolean
          modules: Json
          name: string | null
          role: string
          status: string
          updated_at: string
        }
        Insert: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          modules?: Json
          name?: string | null
          role: string
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          modules?: Json
          name?: string | null
          role?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_modules_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          activo: boolean
          created_at: string
          descripcion: string | null
          es_superadmin: boolean
          id: string
          nombre: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          es_superadmin?: boolean
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          es_superadmin?: boolean
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      schedule_entries: {
        Row: {
          activity_id: string
          company_id: string
          created_at: string
          days_of_week: string[]
          end_time: string | null
          id: string
          job_position_id: string
          start_time: string | null
        }
        Insert: {
          activity_id: string
          company_id?: string
          created_at?: string
          days_of_week?: string[]
          end_time?: string | null
          id?: string
          job_position_id: string
          start_time?: string | null
        }
        Update: {
          activity_id?: string
          company_id?: string
          created_at?: string
          days_of_week?: string[]
          end_time?: string | null
          id?: string
          job_position_id?: string
          start_time?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schedule_entries_activity_id_fkey"
            columns: ["activity_id"]
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_entries_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_entries_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      service_costing: {
        Row: {
          applies_to_payroll: boolean
          company_id: string
          created_at: string
          employee_salary: number | null
          id: string
          monthly_rate: number
          service_type_id: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          applies_to_payroll?: boolean
          company_id?: string
          created_at?: string
          employee_salary?: number | null
          id?: string
          monthly_rate?: number
          service_type_id: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          applies_to_payroll?: boolean
          company_id?: string
          created_at?: string
          employee_salary?: number | null
          id?: string
          monthly_rate?: number
          service_type_id?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "service_costing_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_costing_service_type_id_fkey"
            columns: ["service_type_id"]
            referencedRelation: "service_types"
            referencedColumns: ["id"]
          },
        ]
      }
      service_types: {
        Row: {
          company_id: string
          created_at: string
          id: string
          job_position_id: string | null
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          job_position_id?: string | null
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          job_position_id?: string | null
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "service_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_types_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      severance_funds: {
        Row: {
          access_password: string | null
          access_username: string | null
          address: string | null
          advisor_name: string | null
          code: string | null
          company_id: string
          created_at: string
          email: string | null
          id: string
          management_url: string | null
          name: string
          notes: string | null
          phone: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "severance_funds_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sgsst_survey_answers: {
        Row: {
          answer_text: string | null
          company_id: string
          created_at: string
          id: string
          option_id: string | null
          option_value: number | null
          question_id: string
          respondent_id: string
          survey_id: string
        }
        Insert: {
          answer_text?: string | null
          company_id: string
          created_at?: string
          id?: string
          option_id?: string | null
          option_value?: number | null
          question_id: string
          respondent_id: string
          survey_id: string
        }
        Update: {
          answer_text?: string | null
          company_id?: string
          created_at?: string
          id?: string
          option_id?: string | null
          option_value?: number | null
          question_id?: string
          respondent_id?: string
          survey_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sgsst_survey_answers_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_survey_answers_option_id_fkey"
            columns: ["option_id"]
            referencedRelation: "sgsst_survey_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_survey_answers_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "sgsst_survey_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_survey_answers_respondent_id_fkey"
            columns: ["respondent_id"]
            referencedRelation: "sgsst_survey_respondents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_survey_answers_survey_id_fkey"
            columns: ["survey_id"]
            referencedRelation: "sgsst_surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      sgsst_survey_options: {
        Row: {
          company_id: string
          created_at: string
          id: string
          option_label: string
          option_value: number | null
          question_id: string
          sort_order: number
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          option_label: string
          option_value?: number | null
          question_id: string
          sort_order?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          option_label?: string
          option_value?: number | null
          question_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "sgsst_survey_options_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_survey_options_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "sgsst_survey_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      sgsst_survey_questions: {
        Row: {
          attachment_name: string | null
          attachment_url: string | null
          company_id: string
          created_at: string
          id: string
          question_text: string
          question_type: Database["public"]["Enums"]["sgsst_question_type"]
          required: boolean
          sort_order: number
          survey_id: string
        }
        Insert: {
          attachment_name?: string | null
          attachment_url?: string | null
          company_id: string
          created_at?: string
          id?: string
          question_text: string
          question_type?: Database["public"]["Enums"]["sgsst_question_type"]
          required?: boolean
          sort_order?: number
          survey_id: string
        }
        Update: {
          attachment_name?: string | null
          attachment_url?: string | null
          company_id?: string
          created_at?: string
          id?: string
          question_text?: string
          question_type?: Database["public"]["Enums"]["sgsst_question_type"]
          required?: boolean
          sort_order?: number
          survey_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sgsst_survey_questions_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_survey_questions_survey_id_fkey"
            columns: ["survey_id"]
            referencedRelation: "sgsst_surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      sgsst_survey_respondents: {
        Row: {
          audience: Database["public"]["Enums"]["sgsst_audience"]
          client_id: string | null
          company_id: string
          created_at: string
          employee_id: string | null
          id: string
          identifier: string
          link_disabled: boolean
          public_token: string
          respondent_name: string
          submitted_at: string | null
          survey_id: string
        }
        Insert: {
          audience?: Database["public"]["Enums"]["sgsst_audience"]
          client_id?: string | null
          company_id: string
          created_at?: string
          employee_id?: string | null
          id?: string
          identifier: string
          link_disabled?: boolean
          public_token: string
          respondent_name: string
          submitted_at?: string | null
          survey_id: string
        }
        Update: {
          audience?: Database["public"]["Enums"]["sgsst_audience"]
          client_id?: string | null
          company_id?: string
          created_at?: string
          employee_id?: string | null
          id?: string
          identifier?: string
          link_disabled?: boolean
          public_token?: string
          respondent_name?: string
          submitted_at?: string | null
          survey_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sgsst_survey_respondents_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_survey_respondents_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_survey_respondents_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_survey_respondents_survey_id_fkey"
            columns: ["survey_id"]
            referencedRelation: "sgsst_surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      sgsst_surveys: {
        Row: {
          audience: Database["public"]["Enums"]["sgsst_audience"]
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          share_enabled: boolean
          share_token: string | null
          status: Database["public"]["Enums"]["sgsst_survey_status"]
          title: string
          updated_at: string
        }
        Insert: {
          audience?: Database["public"]["Enums"]["sgsst_audience"]
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          share_enabled?: boolean
          share_token?: string | null
          status?: Database["public"]["Enums"]["sgsst_survey_status"]
          title: string
          updated_at?: string
        }
        Update: {
          audience?: Database["public"]["Enums"]["sgsst_audience"]
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          share_enabled?: boolean
          share_token?: string | null
          status?: Database["public"]["Enums"]["sgsst_survey_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sgsst_surveys_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sgsst_surveys_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_checklist_completions: {
        Row: {
          activity_name: string
          company_id: string
          completed_at: string | null
          created_at: string
          employee_id: string
          id: string
          inside_geofence: boolean | null
          lat: number | null
          lng: number | null
          notes: string | null
          photo_url: string | null
          shift_entry_id: string | null
          status: string
          updated_at: string
          work_plan_activity_id: string | null
        }
        Insert: {
          activity_name: string
          company_id?: string
          completed_at?: string | null
          created_at?: string
          employee_id: string
          id?: string
          inside_geofence?: boolean | null
          lat?: number | null
          lng?: number | null
          notes?: string | null
          photo_url?: string | null
          shift_entry_id?: string | null
          status?: string
          updated_at?: string
          work_plan_activity_id?: string | null
        }
        Update: {
          activity_name?: string
          company_id?: string
          completed_at?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          inside_geofence?: boolean | null
          lat?: number | null
          lng?: number | null
          notes?: string | null
          photo_url?: string | null
          shift_entry_id?: string | null
          status?: string
          updated_at?: string
          work_plan_activity_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_checklist_completions_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_checklist_completions_shift_entry_id_fkey"
            columns: ["shift_entry_id"]
            referencedRelation: "monthly_shift_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_checklist_completions_work_plan_activity_id_fkey"
            columns: ["work_plan_activity_id"]
            referencedRelation: "work_plan_activities"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_schedule_template_entries: {
        Row: {
          created_at: string
          day_of_week: string
          id: string
          shift_type_id: string | null
          template_id: string
        }
        Insert: {
          created_at?: string
          day_of_week: string
          id?: string
          shift_type_id?: string | null
          template_id: string
        }
        Update: {
          created_at?: string
          day_of_week?: string
          id?: string
          shift_type_id?: string | null
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_schedule_template_entries_shift_type_id_fkey"
            columns: ["shift_type_id"]
            referencedRelation: "shift_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_template_entries_template_id_fkey"
            columns: ["template_id"]
            referencedRelation: "shift_schedule_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_schedule_templates: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          id: string
          job_position_id: string | null
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          job_position_id?: string | null
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          job_position_id?: string | null
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "shift_schedule_templates_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_templates_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_types: {
        Row: {
          applies_night_surcharge: boolean
          applies_overtime_surcharge: boolean
          applies_sunday_holiday_surcharge: boolean
          code: string
          color: string
          company_id: string
          counts_as_work: boolean
          counts_as_worked_day: boolean
          created_at: string
          crosses_midnight: boolean
          early_arrival_minutes: number
          end_time: string | null
          entry_tolerance_minutes: number
          exit_window_minutes: number
          id: string
          lunch_break_minutes: number
          lunch_deducts_hours: boolean
          name: string
          no_arrival_after_minutes: number
          requires_handover: boolean
          start_time: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          applies_night_surcharge?: boolean
          applies_overtime_surcharge?: boolean
          applies_sunday_holiday_surcharge?: boolean
          code: string
          color?: string
          company_id?: string
          counts_as_work?: boolean
          counts_as_worked_day?: boolean
          created_at?: string
          crosses_midnight?: boolean
          early_arrival_minutes?: number
          end_time?: string | null
          entry_tolerance_minutes?: number
          exit_window_minutes?: number
          id?: string
          lunch_break_minutes?: number
          lunch_deducts_hours?: boolean
          name: string
          no_arrival_after_minutes?: number
          requires_handover?: boolean
          start_time?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          applies_night_surcharge?: boolean
          applies_overtime_surcharge?: boolean
          applies_sunday_holiday_surcharge?: boolean
          code?: string
          color?: string
          company_id?: string
          counts_as_work?: boolean
          counts_as_worked_day?: boolean
          created_at?: string
          crosses_midnight?: boolean
          early_arrival_minutes?: number
          end_time?: string | null
          entry_tolerance_minutes?: number
          exit_window_minutes?: number
          id?: string
          lunch_break_minutes?: number
          lunch_deducts_hours?: boolean
          name?: string
          no_arrival_after_minutes?: number
          requires_handover?: boolean
          start_time?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "shift_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_bitacora_estados: {
        Row: {
          bitacora_id: string
          comentario: string | null
          created_at: string
          created_by: string | null
          estado: string
          id: string
        }
        Insert: {
          bitacora_id: string
          comentario?: string | null
          created_at?: string
          created_by?: string | null
          estado: string
          id?: string
        }
        Update: {
          bitacora_id?: string
          comentario?: string | null
          created_at?: string
          created_by?: string | null
          estado?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sm_bitacora_estados_bitacora_id_fkey"
            columns: ["bitacora_id"]
            referencedRelation: "sm_bitacoras"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_bitacora_fotos: {
        Row: {
          bitacora_estado_id: string
          created_at: string
          id: string
          url: string
        }
        Insert: {
          bitacora_estado_id: string
          created_at?: string
          id?: string
          url: string
        }
        Update: {
          bitacora_estado_id?: string
          created_at?: string
          id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "sm_bitacora_fotos_bitacora_estado_id_fkey"
            columns: ["bitacora_estado_id"]
            referencedRelation: "sm_bitacora_estados"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_bitacoras: {
        Row: {
          cliente_id: string | null
          created_at: string
          created_by: string | null
          descripcion: string | null
          empresa_id: string
          estado_actual: string
          id: string
          numero: string | null
          prioridad: string
          titulo: string
          ubicacion: string | null
        }
        Insert: {
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          descripcion?: string | null
          empresa_id: string
          estado_actual?: string
          id?: string
          numero?: string | null
          prioridad?: string
          titulo: string
          ubicacion?: string | null
        }
        Update: {
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          descripcion?: string | null
          empresa_id?: string
          estado_actual?: string
          id?: string
          numero?: string | null
          prioridad?: string
          titulo?: string
          ubicacion?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sm_bitacoras_cliente_id_fkey"
            columns: ["cliente_id"]
            referencedRelation: "sm_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_bitacoras_empresa_id_fkey"
            columns: ["empresa_id"]
            referencedRelation: "sm_empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_clientes: {
        Row: {
          ciudad: string | null
          contacto: string | null
          created_at: string
          direccion: string | null
          email: string | null
          empresa_id: string
          id: string
          nit: string | null
          nombre: string
          notas: string | null
          telefono: string | null
          tipo_persona: string
          user_id: string | null
        }
        Insert: {
          ciudad?: string | null
          contacto?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          empresa_id: string
          id?: string
          nit?: string | null
          nombre: string
          notas?: string | null
          telefono?: string | null
          tipo_persona?: string
          user_id?: string | null
        }
        Update: {
          ciudad?: string | null
          contacto?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          empresa_id?: string
          id?: string
          nit?: string | null
          nombre?: string
          notas?: string | null
          telefono?: string | null
          tipo_persona?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sm_clientes_empresa_id_fkey"
            columns: ["empresa_id"]
            referencedRelation: "sm_empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_contadores: {
        Row: {
          empresa_id: string
          tipo: string
          valor: number
        }
        Insert: {
          empresa_id: string
          tipo: string
          valor?: number
        }
        Update: {
          empresa_id?: string
          tipo?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "sm_contadores_empresa_id_fkey"
            columns: ["empresa_id"]
            referencedRelation: "sm_empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_cotizacion_items: {
        Row: {
          alcance: string | null
          cantidad: number
          cotizacion_id: string
          descripcion: string
          descriptor: string | null
          id: string
          orden: number
          servicio_id: string | null
          subtotal: number
          unidad: string
          valor_unitario: number
        }
        Insert: {
          alcance?: string | null
          cantidad?: number
          cotizacion_id: string
          descripcion: string
          descriptor?: string | null
          id?: string
          orden?: number
          servicio_id?: string | null
          subtotal?: number
          unidad?: string
          valor_unitario?: number
        }
        Update: {
          alcance?: string | null
          cantidad?: number
          cotizacion_id?: string
          descripcion?: string
          descriptor?: string | null
          id?: string
          orden?: number
          servicio_id?: string | null
          subtotal?: number
          unidad?: string
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "sm_cotizacion_items_cotizacion_id_fkey"
            columns: ["cotizacion_id"]
            referencedRelation: "sm_cotizaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_cotizacion_items_servicio_id_fkey"
            columns: ["servicio_id"]
            referencedRelation: "sm_servicios"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_cotizaciones: {
        Row: {
          cliente_id: string | null
          condiciones: string | null
          created_at: string
          created_by: string | null
          descuento: number
          empresa_id: string
          estado: string
          fecha: string
          id: string
          imagen_referencia_url: string | null
          impuesto: number
          numero: string | null
          subtotal: number
          total: number
          updated_at: string
          validez_dias: number
        }
        Insert: {
          cliente_id?: string | null
          condiciones?: string | null
          created_at?: string
          created_by?: string | null
          descuento?: number
          empresa_id: string
          estado?: string
          fecha?: string
          id?: string
          imagen_referencia_url?: string | null
          impuesto?: number
          numero?: string | null
          subtotal?: number
          total?: number
          updated_at?: string
          validez_dias?: number
        }
        Update: {
          cliente_id?: string | null
          condiciones?: string | null
          created_at?: string
          created_by?: string | null
          descuento?: number
          empresa_id?: string
          estado?: string
          fecha?: string
          id?: string
          imagen_referencia_url?: string | null
          impuesto?: number
          numero?: string | null
          subtotal?: number
          total?: number
          updated_at?: string
          validez_dias?: number
        }
        Relationships: [
          {
            foreignKeyName: "sm_cotizaciones_cliente_id_fkey"
            columns: ["cliente_id"]
            referencedRelation: "sm_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_cotizaciones_empresa_id_fkey"
            columns: ["empresa_id"]
            referencedRelation: "sm_empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_empresas: {
        Row: {
          activa: boolean
          ciudad: string | null
          created_at: string
          direccion: string | null
          email: string | null
          firma_url: string | null
          id: string
          impuesto_porcentaje: number
          logo_url: string | null
          moneda: string
          nit: string | null
          razon_social: string
          representante: string | null
          telefono: string | null
        }
        Insert: {
          activa?: boolean
          ciudad?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          firma_url?: string | null
          id?: string
          impuesto_porcentaje?: number
          logo_url?: string | null
          moneda?: string
          nit?: string | null
          razon_social: string
          representante?: string | null
          telefono?: string | null
        }
        Update: {
          activa?: boolean
          ciudad?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          firma_url?: string | null
          id?: string
          impuesto_porcentaje?: number
          logo_url?: string | null
          moneda?: string
          nit?: string | null
          razon_social?: string
          representante?: string | null
          telefono?: string | null
        }
        Relationships: []
      }
      sm_funcionalidades: {
        Row: {
          clave: string
          descripcion: string | null
          id: string
          modulo: string
          nombre: string
        }
        Insert: {
          clave: string
          descripcion?: string | null
          id?: string
          modulo: string
          nombre: string
        }
        Update: {
          clave?: string
          descripcion?: string | null
          id?: string
          modulo?: string
          nombre?: string
        }
        Relationships: []
      }
      sm_perfil_funcionalidades: {
        Row: {
          funcionalidad_id: string
          perfil_id: string
        }
        Insert: {
          funcionalidad_id: string
          perfil_id: string
        }
        Update: {
          funcionalidad_id?: string
          perfil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sm_perfil_funcionalidades_funcionalidad_id_fkey"
            columns: ["funcionalidad_id"]
            referencedRelation: "sm_funcionalidades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_perfil_funcionalidades_perfil_id_fkey"
            columns: ["perfil_id"]
            referencedRelation: "sm_perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_perfiles: {
        Row: {
          created_at: string
          descripcion: string | null
          editable: boolean
          empresa_id: string | null
          es_cliente: boolean
          id: string
          nombre: string
          rol_id: string
        }
        Insert: {
          created_at?: string
          descripcion?: string | null
          editable?: boolean
          empresa_id?: string | null
          es_cliente?: boolean
          id?: string
          nombre: string
          rol_id: string
        }
        Update: {
          created_at?: string
          descripcion?: string | null
          editable?: boolean
          empresa_id?: string | null
          es_cliente?: boolean
          id?: string
          nombre?: string
          rol_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sm_perfiles_empresa_id_fkey"
            columns: ["empresa_id"]
            referencedRelation: "sm_empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_perfiles_rol_id_fkey"
            columns: ["rol_id"]
            referencedRelation: "sm_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_profiles: {
        Row: {
          activo: boolean
          created_at: string
          email: string | null
          empresa_id: string | null
          id: string
          nombre: string | null
          perfil_id: string | null
          telefono: string | null
        }
        Insert: {
          activo?: boolean
          created_at?: string
          email?: string | null
          empresa_id?: string | null
          id: string
          nombre?: string | null
          perfil_id?: string | null
          telefono?: string | null
        }
        Update: {
          activo?: boolean
          created_at?: string
          email?: string | null
          empresa_id?: string | null
          id?: string
          nombre?: string | null
          perfil_id?: string | null
          telefono?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sm_profiles_empresa_id_fkey"
            columns: ["empresa_id"]
            referencedRelation: "sm_empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_profiles_perfil_id_fkey"
            columns: ["perfil_id"]
            referencedRelation: "sm_perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_roles: {
        Row: {
          codigo: string
          descripcion: string | null
          id: string
          nombre: string
        }
        Insert: {
          codigo: string
          descripcion?: string | null
          id?: string
          nombre: string
        }
        Update: {
          codigo?: string
          descripcion?: string | null
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      sm_servicios: {
        Row: {
          activo: boolean
          alcance: string | null
          categoria: string
          created_at: string
          descripcion: string | null
          empresa_id: string
          id: string
          nombre: string
          plazo_estimado_dias: number | null
          tarifa: number
          unidad: string
        }
        Insert: {
          activo?: boolean
          alcance?: string | null
          categoria?: string
          created_at?: string
          descripcion?: string | null
          empresa_id: string
          id?: string
          nombre: string
          plazo_estimado_dias?: number | null
          tarifa?: number
          unidad?: string
        }
        Update: {
          activo?: boolean
          alcance?: string | null
          categoria?: string
          created_at?: string
          descripcion?: string | null
          empresa_id?: string
          id?: string
          nombre?: string
          plazo_estimado_dias?: number | null
          tarifa?: number
          unidad?: string
        }
        Relationships: [
          {
            foreignKeyName: "sm_servicios_empresa_id_fkey"
            columns: ["empresa_id"]
            referencedRelation: "sm_empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_tokens_provision: {
        Row: {
          creado_por: string | null
          created_at: string
          estado: string
          expira_en: string | null
          id: string
          tipo: string
          token: string
          usado_en: string | null
          usado_por: string | null
        }
        Insert: {
          creado_por?: string | null
          created_at?: string
          estado?: string
          expira_en?: string | null
          id?: string
          tipo?: string
          token: string
          usado_en?: string | null
          usado_por?: string | null
        }
        Update: {
          creado_por?: string | null
          created_at?: string
          estado?: string
          expira_en?: string | null
          id?: string
          tipo?: string
          token?: string
          usado_en?: string | null
          usado_por?: string | null
        }
        Relationships: []
      }
      solicitudes_eliminacion_reserva: {
        Row: {
          created_at: string
          estado: string
          hotel_id: string
          id: string
          operador_id: string | null
          reserva_id: string
          responded_at: string | null
          solicitante_id: string | null
          token: string
        }
        Insert: {
          created_at?: string
          estado?: string
          hotel_id: string
          id?: string
          operador_id?: string | null
          reserva_id: string
          responded_at?: string | null
          solicitante_id?: string | null
          token: string
        }
        Update: {
          created_at?: string
          estado?: string
          hotel_id?: string
          id?: string
          operador_id?: string | null
          reserva_id?: string
          responded_at?: string | null
          solicitante_id?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "solicitudes_eliminacion_reserva_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_eliminacion_reserva_reserva_id_fkey"
            columns: ["reserva_id"]
            referencedRelation: "reservas"
            referencedColumns: ["id"]
          },
        ]
      }
      special_dates: {
        Row: {
          company_id: string
          created_at: string
          date: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          date: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          date?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "special_dates_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_rates: {
        Row: {
          base_min_uvt: number
          company_id: string
          created_at: string
          description: string | null
          id: string
          municipality: string | null
          rate: number
          status: Database["public"]["Enums"]["employee_status"]
          tax_type: string
          vigencia_year: number
        }
        Insert: {
          base_min_uvt?: number
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          municipality?: string | null
          rate: number
          status?: Database["public"]["Enums"]["employee_status"]
          tax_type: string
          vigencia_year: number
        }
        Update: {
          base_min_uvt?: number
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          municipality?: string | null
          rate?: number
          status?: Database["public"]["Enums"]["employee_status"]
          tax_type?: string
          vigencia_year?: number
        }
        Relationships: [
          {
            foreignKeyName: "tax_rates_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      tipo_dotaciones: {
        Row: {
          created_at: string
          descripcion: string | null
          hotel_id: string
          id: string
          nombre: string
        }
        Insert: {
          created_at?: string
          descripcion?: string | null
          hotel_id: string
          id?: string
          nombre: string
        }
        Update: {
          created_at?: string
          descripcion?: string | null
          hotel_id?: string
          id?: string
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "tipo_dotaciones_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      tipos_dotacion: {
        Row: {
          asignacion: string
          created_at: string
          descripcion: string | null
          estado: string
          foto_inicial: string | null
          habitacion_id: string | null
          hotel_id: string
          id: string
          nombre: string
          notas: string | null
          stock: number
          zona_comun: string | null
        }
        Insert: {
          asignacion?: string
          created_at?: string
          descripcion?: string | null
          estado?: string
          foto_inicial?: string | null
          habitacion_id?: string | null
          hotel_id: string
          id?: string
          nombre: string
          notas?: string | null
          stock?: number
          zona_comun?: string | null
        }
        Update: {
          asignacion?: string
          created_at?: string
          descripcion?: string | null
          estado?: string
          foto_inicial?: string | null
          habitacion_id?: string | null
          hotel_id?: string
          id?: string
          nombre?: string
          notas?: string | null
          stock?: number
          zona_comun?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tipos_dotacion_habitacion_id_fkey"
            columns: ["habitacion_id"]
            referencedRelation: "habitaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tipos_dotacion_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
        ]
      }
      uniform_deliveries: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          delivered_date: string | null
          employee_id: string
          id: string
          inventory_item_id: string | null
          issue_type_id: string | null
          items_description: string | null
          link_disabled: boolean
          period_label: string
          photo_url: string | null
          public_token: string | null
          quantity: number
          scheduled_date: string
          signature_data: string | null
          signed_at: string | null
          signed_by_name: string | null
          status: Database["public"]["Enums"]["delivery_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          delivered_date?: string | null
          employee_id: string
          id?: string
          inventory_item_id?: string | null
          issue_type_id?: string | null
          items_description?: string | null
          link_disabled?: boolean
          period_label: string
          photo_url?: string | null
          public_token?: string | null
          quantity?: number
          scheduled_date: string
          signature_data?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          status?: Database["public"]["Enums"]["delivery_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          delivered_date?: string | null
          employee_id?: string
          id?: string
          inventory_item_id?: string | null
          issue_type_id?: string | null
          items_description?: string | null
          link_disabled?: boolean
          period_label?: string
          photo_url?: string | null
          public_token?: string | null
          quantity?: number
          scheduled_date?: string
          signature_data?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          status?: Database["public"]["Enums"]["delivery_status"]
        }
        Relationships: [
          {
            foreignKeyName: "uniform_deliveries_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uniform_deliveries_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uniform_deliveries_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uniform_deliveries_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uniform_deliveries_issue_type_id_fkey"
            columns: ["issue_type_id"]
            referencedRelation: "uniform_issue_types"
            referencedColumns: ["id"]
          },
        ]
      }
      uniform_delivery_items: {
        Row: {
          company_id: string
          created_at: string
          delivery_id: string
          id: string
          inventory_item_id: string
          quantity: number
        }
        Insert: {
          company_id?: string
          created_at?: string
          delivery_id: string
          id?: string
          inventory_item_id: string
          quantity?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          delivery_id?: string
          id?: string
          inventory_item_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "uniform_delivery_items_delivery_id_fkey"
            columns: ["delivery_id"]
            referencedRelation: "uniform_deliveries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uniform_delivery_items_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      uniform_issue_types: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          company_id?: string
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "uniform_issue_types_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      usuario_menus: {
        Row: {
          id: string
          menu_id: string
          usuario_id: string
        }
        Insert: {
          id?: string
          menu_id: string
          usuario_id: string
        }
        Update: {
          id?: string
          menu_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuario_menus_menu_id_fkey"
            columns: ["menu_id"]
            referencedRelation: "menus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuario_menus_usuario_id_fkey"
            columns: ["usuario_id"]
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      usuarios: {
        Row: {
          activo: boolean
          created_at: string
          email: string
          hotel_id: string | null
          id: string
          nombre_completo: string
          perfil_id: string | null
          propietario_id: string | null
          rol_id: string | null
          telefono: string | null
        }
        Insert: {
          activo?: boolean
          created_at?: string
          email: string
          hotel_id?: string | null
          id: string
          nombre_completo: string
          perfil_id?: string | null
          propietario_id?: string | null
          rol_id?: string | null
          telefono?: string | null
        }
        Update: {
          activo?: boolean
          created_at?: string
          email?: string
          hotel_id?: string | null
          id?: string
          nombre_completo?: string
          perfil_id?: string | null
          propietario_id?: string | null
          rol_id?: string | null
          telefono?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "usuarios_hotel_id_fkey"
            columns: ["hotel_id"]
            referencedRelation: "hotels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_perfil_id_fkey"
            columns: ["perfil_id"]
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_propietario_id_fkey"
            columns: ["propietario_id"]
            referencedRelation: "propietarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_rol_id_fkey"
            columns: ["rol_id"]
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      wage_rate_parameters: {
        Row: {
          code: string
          company_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["employee_status"]
          unit: Database["public"]["Enums"]["wage_unit"]
          value: number
          vigencia_year: number
        }
        Insert: {
          code: string
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["employee_status"]
          unit?: Database["public"]["Enums"]["wage_unit"]
          value?: number
          vigencia_year?: number
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["employee_status"]
          unit?: Database["public"]["Enums"]["wage_unit"]
          value?: number
          vigencia_year?: number
        }
        Relationships: [
          {
            foreignKeyName: "wage_rate_parameters_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      wellness_funds: {
        Row: {
          access_password: string | null
          access_username: string | null
          address: string | null
          advisor_name: string | null
          code: string | null
          company_id: string
          created_at: string
          email: string | null
          id: string
          management_url: string | null
          name: string
          notes: string | null
          phone: string | null
          status: Database["public"]["Enums"]["employee_status"]
        }
        Insert: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Update: {
          access_password?: string | null
          access_username?: string | null
          address?: string | null
          advisor_name?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          management_url?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
        }
        Relationships: [
          {
            foreignKeyName: "wellness_funds_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      work_plan_activities: {
        Row: {
          activity_id: string
          created_at: string
          days_of_week: string[]
          end_time: string | null
          id: string
          start_time: string | null
          work_plan_id: string
        }
        Insert: {
          activity_id: string
          created_at?: string
          days_of_week?: string[]
          end_time?: string | null
          id?: string
          start_time?: string | null
          work_plan_id: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          days_of_week?: string[]
          end_time?: string | null
          id?: string
          start_time?: string | null
          work_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_plan_activities_activity_id_fkey"
            columns: ["activity_id"]
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_plan_activities_work_plan_id_fkey"
            columns: ["work_plan_id"]
            referencedRelation: "work_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      work_plan_versions: {
        Row: {
          activities_snapshot: Json
          client_id: string | null
          client_photo_url: string | null
          client_signature_data: string | null
          client_signed_at: string | null
          client_signed_by_name: string | null
          client_token: string | null
          company_id: string
          created_at: string
          document_url: string | null
          employee_document_id: string | null
          employee_id: string
          employee_photo_url: string | null
          employee_signature_data: string | null
          employee_signed_at: string | null
          employee_signed_by_name: string | null
          employee_token: string | null
          id: string
          instructions_text: string | null
          published_at: string
          recommendations: string | null
          snapshot_meta: Json
          status: string
          updated_at: string
          version_number: number
          work_plan_id: string
        }
        Insert: {
          activities_snapshot?: Json
          client_id?: string | null
          client_photo_url?: string | null
          client_signature_data?: string | null
          client_signed_at?: string | null
          client_signed_by_name?: string | null
          client_token?: string | null
          company_id?: string
          created_at?: string
          document_url?: string | null
          employee_document_id?: string | null
          employee_id: string
          employee_photo_url?: string | null
          employee_signature_data?: string | null
          employee_signed_at?: string | null
          employee_signed_by_name?: string | null
          employee_token?: string | null
          id?: string
          instructions_text?: string | null
          published_at?: string
          recommendations?: string | null
          snapshot_meta?: Json
          status?: string
          updated_at?: string
          version_number?: number
          work_plan_id: string
        }
        Update: {
          activities_snapshot?: Json
          client_id?: string | null
          client_photo_url?: string | null
          client_signature_data?: string | null
          client_signed_at?: string | null
          client_signed_by_name?: string | null
          client_token?: string | null
          company_id?: string
          created_at?: string
          document_url?: string | null
          employee_document_id?: string | null
          employee_id?: string
          employee_photo_url?: string | null
          employee_signature_data?: string | null
          employee_signed_at?: string | null
          employee_signed_by_name?: string | null
          employee_token?: string | null
          id?: string
          instructions_text?: string | null
          published_at?: string
          recommendations?: string | null
          snapshot_meta?: Json
          status?: string
          updated_at?: string
          version_number?: number
          work_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_plan_versions_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_plan_versions_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_plan_versions_employee_document_id_fkey"
            columns: ["employee_document_id"]
            referencedRelation: "employee_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_plan_versions_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_plan_versions_work_plan_id_fkey"
            columns: ["work_plan_id"]
            referencedRelation: "work_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      work_plans: {
        Row: {
          client_id: string | null
          company_id: string
          created_at: string
          employee_id: string
          id: string
          job_position_id: string | null
          recommendations: string | null
          status: Database["public"]["Enums"]["employee_status"]
          updated_at: string
        }
        Insert: {
          client_id?: string | null
          company_id?: string
          created_at?: string
          employee_id: string
          id?: string
          job_position_id?: string | null
          recommendations?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          company_id?: string
          created_at?: string
          employee_id?: string
          id?: string
          job_position_id?: string | null
          recommendations?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_plans_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_plans_company_id_fkey"
            columns: ["company_id"]
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_plans_employee_id_fkey"
            columns: ["employee_id"]
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_plans_job_position_id_fkey"
            columns: ["job_position_id"]
            referencedRelation: "job_positions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_inventory_stock: {
        Args: { p_delta: number; p_item_id: string }
        Returns: number
      }
      can_manage_sgsst: {
        Args: { _user_id: string }
        Returns: boolean
      }
      generate_contract_number: {
        Args: { p_company_id: string; p_prefix: string }
        Returns: string
      }
      get_current_company_id: {
        Args: { _user_id: string }
        Returns: string
      }
      get_current_employee_id: {
        Args: { _user_id: string }
        Returns: string
      }
      get_current_job_position_id: {
        Args: { _user_id: string }
        Returns: string
      }
      get_current_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args:
          | { _role: Database["public"]["Enums"]["app_role"]; _user_id: string }
          | { _role: string; _user_id: string }
        Returns: boolean
      }
      hotel_is_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      hotel_is_superadmin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      hotel_user_hotel_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      is_staff: {
        Args: { _user_id: string }
        Returns: boolean
      }
      profile_allows: {
        Args: {
          _action: string
          _module: string
          _submodule: string
          _user_id: string
        }
        Returns: boolean
      }
      sm_es_propietario: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      sm_usuario_empresa: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      sm_usuario_rol: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      usuario_room_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      usuario_room_scoped: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "director_operativo"
        | "coordinador_rrhh"
        | "supervisor"
        | "empleado"
        | "gerencia"
        | "contador"
        | "costos"
        | "facturador"
        | "tesoreria"
        | "gestor_cobranza"
        | "aprobador_nomina"
        | "admin_maestras"
      assignment_status: "activa" | "finalizada"
      contract_status: "vigente" | "vencido" | "terminado"
      delivery_act_kind: "entrega" | "devolucion"
      delivery_act_status: "borrador" | "entregado" | "devuelto" | "anulado"
      delivery_mode: "prestamo" | "comodato" | "definitivo"
      delivery_status: "pendiente" | "entregada"
      employee_specialty:
        | "aseo"
        | "mantenimiento"
        | "limpieza"
        | "jardineria"
        | "plomeria"
        | "locativo_varios"
        | "otro"
      employee_status: "activo" | "inactivo"
      interview_status: "en_progreso" | "completada"
      inventory_gender: "mujer" | "hombre" | "nino" | "na"
      item_condition: "bueno" | "regular" | "danado"
      memo_status:
        | "borrador"
        | "enviado"
        | "firmado"
        | "con_descargos"
        | "cerrado"
      payment_field_origin:
        | "empleado"
        | "nomina"
        | "empresa"
        | "cuenta_bancaria"
        | "fijo"
        | "calculado"
      payment_field_section: "pagador" | "beneficiario"
      payroll_event_status: "pendiente" | "aprobada" | "rechazada"
      payroll_event_type:
        | "ausencia_injustificada"
        | "incapacidad"
        | "permiso_remunerado"
        | "permiso_no_remunerado"
        | "vacaciones"
        | "tardanza"
        | "horas_extra"
      sgsst_audience: "empleado" | "cliente"
      sgsst_question_type: "opcion_unica" | "opcion_multiple" | "abierta"
      sgsst_survey_status: "borrador" | "abierta" | "cerrada"
      wage_unit: "cop" | "percent" | "hora"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  realtime: {
    Tables: {
      messages: {
        Row: {
          event: string | null
          extension: string
          id: string
          inserted_at: string
          payload: Json | null
          private: boolean | null
          topic: string
          updated_at: string
        }
        Insert: {
          event?: string | null
          extension: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic: string
          updated_at?: string
        }
        Update: {
          event?: string | null
          extension?: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages_2026_12_20: {
        Row: {
          event: string | null
          extension: string
          id: string
          inserted_at: string
          payload: Json | null
          private: boolean | null
          topic: string
          updated_at: string
        }
        Insert: {
          event?: string | null
          extension: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic: string
          updated_at?: string
        }
        Update: {
          event?: string | null
          extension?: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages_2026_12_21: {
        Row: {
          event: string | null
          extension: string
          id: string
          inserted_at: string
          payload: Json | null
          private: boolean | null
          topic: string
          updated_at: string
        }
        Insert: {
          event?: string | null
          extension: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic: string
          updated_at?: string
        }
        Update: {
          event?: string | null
          extension?: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages_2026_12_22: {
        Row: {
          event: string | null
          extension: string
          id: string
          inserted_at: string
          payload: Json | null
          private: boolean | null
          topic: string
          updated_at: string
        }
        Insert: {
          event?: string | null
          extension: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic: string
          updated_at?: string
        }
        Update: {
          event?: string | null
          extension?: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages_2026_12_23: {
        Row: {
          event: string | null
          extension: string
          id: string
          inserted_at: string
          payload: Json | null
          private: boolean | null
          topic: string
          updated_at: string
        }
        Insert: {
          event?: string | null
          extension: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic: string
          updated_at?: string
        }
        Update: {
          event?: string | null
          extension?: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages_2026_12_24: {
        Row: {
          event: string | null
          extension: string
          id: string
          inserted_at: string
          payload: Json | null
          private: boolean | null
          topic: string
          updated_at: string
        }
        Insert: {
          event?: string | null
          extension: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic: string
          updated_at?: string
        }
        Update: {
          event?: string | null
          extension?: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages_2026_12_25: {
        Row: {
          event: string | null
          extension: string
          id: string
          inserted_at: string
          payload: Json | null
          private: boolean | null
          topic: string
          updated_at: string
        }
        Insert: {
          event?: string | null
          extension: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic: string
          updated_at?: string
        }
        Update: {
          event?: string | null
          extension?: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages_2026_12_26: {
        Row: {
          event: string | null
          extension: string
          id: string
          inserted_at: string
          payload: Json | null
          private: boolean | null
          topic: string
          updated_at: string
        }
        Insert: {
          event?: string | null
          extension: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic: string
          updated_at?: string
        }
        Update: {
          event?: string | null
          extension?: string
          id?: string
          inserted_at?: string
          payload?: Json | null
          private?: boolean | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      schema_migrations: {
        Row: {
          inserted_at: string | null
          version: number
        }
        Insert: {
          inserted_at?: string | null
          version: number
        }
        Update: {
          inserted_at?: string | null
          version?: number
        }
        Relationships: []
      }
      subscription: {
        Row: {
          claims: Json
          claims_role: unknown
          created_at: string
          entity: unknown
          filters: Database["realtime"]["CompositeTypes"]["user_defined_filter"][]
          id: number
          subscription_id: string
        }
        Insert: {
          claims: Json
          claims_role?: unknown
          created_at?: string
          entity: unknown
          filters?: Database["realtime"]["CompositeTypes"]["user_defined_filter"][]
          id?: never
          subscription_id: string
        }
        Update: {
          claims?: Json
          claims_role?: unknown
          created_at?: string
          entity?: unknown
          filters?: Database["realtime"]["CompositeTypes"]["user_defined_filter"][]
          id?: never
          subscription_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_rls: {
        Args: { max_record_bytes?: number; wal: Json }
        Returns: Database["realtime"]["CompositeTypes"]["wal_rls"][]
      }
      broadcast_changes: {
        Args: {
          event_name: string
          level?: string
          new: Record<string, unknown>
          old: Record<string, unknown>
          operation: string
          table_name: string
          table_schema: string
          topic_name: string
        }
        Returns: undefined
      }
      build_prepared_statement_sql: {
        Args: {
          columns: Database["realtime"]["CompositeTypes"]["wal_column"][]
          entity: unknown
          prepared_statement_name: string
        }
        Returns: string
      }
      cast: {
        Args: { type_: unknown; val: string }
        Returns: Json
      }
      check_equality_op: {
        Args: {
          op: Database["realtime"]["Enums"]["equality_op"]
          type_: unknown
          val_1: string
          val_2: string
        }
        Returns: boolean
      }
      is_visible_through_filters: {
        Args: {
          columns: Database["realtime"]["CompositeTypes"]["wal_column"][]
          filters: Database["realtime"]["CompositeTypes"]["user_defined_filter"][]
        }
        Returns: boolean
      }
      list_changes: {
        Args: {
          max_changes: number
          max_record_bytes: number
          publication: unknown
          slot_name: unknown
        }
        Returns: Database["realtime"]["CompositeTypes"]["wal_rls"][]
      }
      quote_wal2json: {
        Args: { entity: unknown }
        Returns: string
      }
      send: {
        Args: { event: string; payload: Json; private?: boolean; topic: string }
        Returns: undefined
      }
      to_regrole: {
        Args: { role_name: string }
        Returns: unknown
      }
      topic: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
    }
    Enums: {
      action: "INSERT" | "UPDATE" | "DELETE" | "TRUNCATE" | "ERROR"
      equality_op: "eq" | "neq" | "lt" | "lte" | "gt" | "gte" | "in"
    }
    CompositeTypes: {
      user_defined_filter: {
        column_name: string | null
        op: Database["realtime"]["Enums"]["equality_op"] | null
        value: string | null
      }
      wal_column: {
        name: string | null
        type_name: string | null
        type_oid: unknown | null
        value: Json | null
        is_pkey: boolean | null
        is_selectable: boolean | null
      }
      wal_rls: {
        wal: Json | null
        is_rls_enabled: boolean | null
        subscription_ids: string[] | null
        errors: string[] | null
      }
    }
  }
  storage: {
    Tables: {
      buckets: {
        Row: {
          allowed_mime_types: string[] | null
          avif_autodetection: boolean | null
          created_at: string | null
          file_size_limit: number | null
          id: string
          name: string
          owner: string | null
          owner_id: string | null
          public: boolean | null
          type: Database["storage"]["Enums"]["buckettype"]
          updated_at: string | null
        }
        Insert: {
          allowed_mime_types?: string[] | null
          avif_autodetection?: boolean | null
          created_at?: string | null
          file_size_limit?: number | null
          id: string
          name: string
          owner?: string | null
          owner_id?: string | null
          public?: boolean | null
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string | null
        }
        Update: {
          allowed_mime_types?: string[] | null
          avif_autodetection?: boolean | null
          created_at?: string | null
          file_size_limit?: number | null
          id?: string
          name?: string
          owner?: string | null
          owner_id?: string | null
          public?: boolean | null
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string | null
        }
        Relationships: []
      }
      buckets_analytics: {
        Row: {
          created_at: string
          format: string
          id: string
          type: Database["storage"]["Enums"]["buckettype"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          format?: string
          id: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          format?: string
          id?: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Relationships: []
      }
      config: {
        Row: {
          description: string | null
          key: string
          updated_at: string | null
          updated_by: string | null
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string | null
          updated_by?: string | null
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string | null
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      iceberg_namespaces: {
        Row: {
          bucket_id: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "iceberg_namespaces_bucket_id_fkey"
            columns: ["bucket_id"]
            referencedRelation: "buckets_analytics"
            referencedColumns: ["id"]
          },
        ]
      }
      iceberg_tables: {
        Row: {
          bucket_id: string
          created_at: string
          id: string
          location: string
          name: string
          namespace_id: string
          updated_at: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          id?: string
          location: string
          name: string
          namespace_id: string
          updated_at?: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          id?: string
          location?: string
          name?: string
          namespace_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "iceberg_tables_bucket_id_fkey"
            columns: ["bucket_id"]
            referencedRelation: "buckets_analytics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "iceberg_tables_namespace_id_fkey"
            columns: ["namespace_id"]
            referencedRelation: "iceberg_namespaces"
            referencedColumns: ["id"]
          },
        ]
      }
      migrations: {
        Row: {
          executed_at: string | null
          hash: string
          id: number
          name: string
        }
        Insert: {
          executed_at?: string | null
          hash: string
          id: number
          name: string
        }
        Update: {
          executed_at?: string | null
          hash?: string
          id?: number
          name?: string
        }
        Relationships: []
      }
      objects: {
        Row: {
          bucket_id: string | null
          created_at: string | null
          id: string
          last_accessed_at: string | null
          level: number | null
          metadata: Json | null
          name: string | null
          owner: string | null
          owner_id: string | null
          path_tokens: string[] | null
          updated_at: string | null
          user_metadata: Json | null
          version: string | null
        }
        Insert: {
          bucket_id?: string | null
          created_at?: string | null
          id?: string
          last_accessed_at?: string | null
          level?: number | null
          metadata?: Json | null
          name?: string | null
          owner?: string | null
          owner_id?: string | null
          path_tokens?: string[] | null
          updated_at?: string | null
          user_metadata?: Json | null
          version?: string | null
        }
        Update: {
          bucket_id?: string | null
          created_at?: string | null
          id?: string
          last_accessed_at?: string | null
          level?: number | null
          metadata?: Json | null
          name?: string | null
          owner?: string | null
          owner_id?: string | null
          path_tokens?: string[] | null
          updated_at?: string | null
          user_metadata?: Json | null
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "objects_bucketId_fkey"
            columns: ["bucket_id"]
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
        ]
      }
      prefixes: {
        Row: {
          bucket_id: string
          created_at: string | null
          level: number
          name: string
          updated_at: string | null
        }
        Insert: {
          bucket_id: string
          created_at?: string | null
          level?: number
          name: string
          updated_at?: string | null
        }
        Update: {
          bucket_id?: string
          created_at?: string | null
          level?: number
          name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prefixes_bucketId_fkey"
            columns: ["bucket_id"]
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
        ]
      }
      s3_multipart_uploads: {
        Row: {
          bucket_id: string
          created_at: string
          id: string
          in_progress_size: number
          key: string
          owner_id: string | null
          upload_signature: string
          user_metadata: Json | null
          version: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          id: string
          in_progress_size?: number
          key: string
          owner_id?: string | null
          upload_signature: string
          user_metadata?: Json | null
          version: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          id?: string
          in_progress_size?: number
          key?: string
          owner_id?: string | null
          upload_signature?: string
          user_metadata?: Json | null
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "s3_multipart_uploads_bucket_id_fkey"
            columns: ["bucket_id"]
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
        ]
      }
      s3_multipart_uploads_parts: {
        Row: {
          bucket_id: string
          created_at: string
          etag: string
          id: string
          key: string
          owner_id: string | null
          part_number: number
          size: number
          upload_id: string
          version: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          etag: string
          id?: string
          key: string
          owner_id?: string | null
          part_number: number
          size?: number
          upload_id: string
          version: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          etag?: string
          id?: string
          key?: string
          owner_id?: string | null
          part_number?: number
          size?: number
          upload_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "s3_multipart_uploads_parts_bucket_id_fkey"
            columns: ["bucket_id"]
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "s3_multipart_uploads_parts_upload_id_fkey"
            columns: ["upload_id"]
            referencedRelation: "s3_multipart_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_prefixes: {
        Args: { _bucket_id: string; _name: string }
        Returns: undefined
      }
      can_insert_object: {
        Args: { bucketid: string; metadata: Json; name: string; owner: string }
        Returns: undefined
      }
      delete_prefix: {
        Args: { _bucket_id: string; _name: string }
        Returns: boolean
      }
      extension: {
        Args: { name: string }
        Returns: string
      }
      filename: {
        Args: { name: string }
        Returns: string
      }
      foldername: {
        Args: { name: string }
        Returns: string[]
      }
      get_level: {
        Args: { name: string }
        Returns: number
      }
      get_prefix: {
        Args: { name: string }
        Returns: string
      }
      get_prefixes: {
        Args: { name: string }
        Returns: string[]
      }
      get_size_by_bucket: {
        Args: Record<PropertyKey, never>
        Returns: {
          bucket_id: string
          size: number
        }[]
      }
      list_multipart_uploads_with_delimiter: {
        Args: {
          bucket_id: string
          delimiter_param: string
          max_keys?: number
          next_key_token?: string
          next_upload_token?: string
          prefix_param: string
        }
        Returns: {
          created_at: string
          id: string
          key: string
        }[]
      }
      list_objects_with_delimiter: {
        Args: {
          bucket_id: string
          delimiter_param: string
          max_keys?: number
          next_token?: string
          prefix_param: string
          start_after?: string
        }
        Returns: {
          id: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      operation: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      search: {
        Args: {
          bucketname: string
          levels?: number
          limits?: number
          offsets?: number
          prefix: string
          search?: string
          sortcolumn?: string
          sortorder?: string
        }
        Returns: {
          created_at: string
          id: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      search_legacy_v1: {
        Args: {
          bucketname: string
          levels?: number
          limits?: number
          offsets?: number
          prefix: string
          search?: string
          sortcolumn?: string
          sortorder?: string
        }
        Returns: {
          created_at: string
          id: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      search_v1_optimised: {
        Args: {
          bucketname: string
          levels?: number
          limits?: number
          offsets?: number
          prefix: string
          search?: string
          sortcolumn?: string
          sortorder?: string
        }
        Returns: {
          created_at: string
          id: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      search_v2: {
        Args: {
          bucket_name: string
          levels?: number
          limits?: number
          prefix: string
          start_after?: string
        }
        Returns: {
          created_at: string
          id: string
          key: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
    }
    Enums: {
      buckettype: "STANDARD" | "ANALYTICS"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  supabase_functions: {
    Tables: {
      hooks: {
        Row: {
          created_at: string
          hook_name: string
          hook_table_id: number
          id: number
          request_id: number | null
        }
        Insert: {
          created_at?: string
          hook_name: string
          hook_table_id: number
          id?: number
          request_id?: number | null
        }
        Update: {
          created_at?: string
          hook_name?: string
          hook_table_id?: number
          id?: number
          request_id?: number | null
        }
        Relationships: []
      }
      migrations: {
        Row: {
          inserted_at: string
          version: string
        }
        Insert: {
          inserted_at?: string
          version: string
        }
        Update: {
          inserted_at?: string
          version?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  vault: {
    Tables: {
      secrets: {
        Row: {
          created_at: string
          description: string
          id: string
          key_id: string | null
          name: string | null
          nonce: string | null
          secret: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string
          id?: string
          key_id?: string | null
          name?: string | null
          nonce?: string | null
          secret: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          key_id?: string | null
          name?: string | null
          nonce?: string | null
          secret?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      decrypted_secrets: {
        Row: {
          created_at: string | null
          decrypted_secret: string | null
          description: string | null
          id: string | null
          key_id: string | null
          name: string | null
          nonce: string | null
          secret: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          decrypted_secret?: never
          description?: string | null
          id?: string | null
          key_id?: string | null
          name?: string | null
          nonce?: string | null
          secret?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          decrypted_secret?: never
          description?: string | null
          id?: string | null
          key_id?: string | null
          name?: string | null
          nonce?: string | null
          secret?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      _crypto_aead_det_decrypt: {
        Args: {
          additional: string
          context?: string
          key_id: number
          message: string
          nonce?: string
        }
        Returns: string
      }
      _crypto_aead_det_encrypt: {
        Args: {
          additional: string
          context?: string
          key_id: number
          message: string
          nonce?: string
        }
        Returns: string
      }
      _crypto_aead_det_noncegen: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      create_secret: {
        Args: {
          new_description?: string
          new_key_id?: string
          new_name?: string
          new_secret: string
        }
        Returns: string
      }
      update_secret: {
        Args: {
          new_description?: string
          new_key_id?: string
          new_name?: string
          new_secret?: string
          secret_id: string
        }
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
  _analytics: {
    Enums: {},
  },
  _realtime: {
    Enums: {},
  },
  auth: {
    Enums: {
      aal_level: ["aal1", "aal2", "aal3"],
      code_challenge_method: ["s256", "plain"],
      factor_status: ["unverified", "verified"],
      factor_type: ["totp", "webauthn", "phone"],
      oauth_authorization_status: ["pending", "approved", "denied", "expired"],
      oauth_client_type: ["public", "confidential"],
      oauth_registration_type: ["dynamic", "manual"],
      oauth_response_type: ["code"],
      one_time_token_type: [
        "confirmation_token",
        "reauthentication_token",
        "recovery_token",
        "email_change_token_new",
        "email_change_token_current",
        "phone_change_token",
      ],
    },
  },
  cron: {
    Enums: {},
  },
  extensions: {
    Enums: {},
  },
  graphql: {
    Enums: {},
  },
  graphql_public: {
    Enums: {},
  },
  net: {
    Enums: {
      request_status: ["PENDING", "SUCCESS", "ERROR"],
    },
  },
  pgbouncer: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: [
        "admin",
        "director_operativo",
        "coordinador_rrhh",
        "supervisor",
        "empleado",
        "gerencia",
        "contador",
        "costos",
        "facturador",
        "tesoreria",
        "gestor_cobranza",
        "aprobador_nomina",
        "admin_maestras",
      ],
      assignment_status: ["activa", "finalizada"],
      contract_status: ["vigente", "vencido", "terminado"],
      delivery_act_kind: ["entrega", "devolucion"],
      delivery_act_status: ["borrador", "entregado", "devuelto", "anulado"],
      delivery_mode: ["prestamo", "comodato", "definitivo"],
      delivery_status: ["pendiente", "entregada"],
      employee_specialty: [
        "aseo",
        "mantenimiento",
        "limpieza",
        "jardineria",
        "plomeria",
        "locativo_varios",
        "otro",
      ],
      employee_status: ["activo", "inactivo"],
      interview_status: ["en_progreso", "completada"],
      inventory_gender: ["mujer", "hombre", "nino", "na"],
      item_condition: ["bueno", "regular", "danado"],
      memo_status: [
        "borrador",
        "enviado",
        "firmado",
        "con_descargos",
        "cerrado",
      ],
      payment_field_origin: [
        "empleado",
        "nomina",
        "empresa",
        "cuenta_bancaria",
        "fijo",
        "calculado",
      ],
      payment_field_section: ["pagador", "beneficiario"],
      payroll_event_status: ["pendiente", "aprobada", "rechazada"],
      payroll_event_type: [
        "ausencia_injustificada",
        "incapacidad",
        "permiso_remunerado",
        "permiso_no_remunerado",
        "vacaciones",
        "tardanza",
        "horas_extra",
      ],
      sgsst_audience: ["empleado", "cliente"],
      sgsst_question_type: ["opcion_unica", "opcion_multiple", "abierta"],
      sgsst_survey_status: ["borrador", "abierta", "cerrada"],
      wage_unit: ["cop", "percent", "hora"],
    },
  },
  realtime: {
    Enums: {
      action: ["INSERT", "UPDATE", "DELETE", "TRUNCATE", "ERROR"],
      equality_op: ["eq", "neq", "lt", "lte", "gt", "gte", "in"],
    },
  },
  storage: {
    Enums: {
      buckettype: ["STANDARD", "ANALYTICS"],
    },
  },
  supabase_functions: {
    Enums: {},
  },
  vault: {
    Enums: {},
  },
} as const
