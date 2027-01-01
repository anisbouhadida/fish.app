export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      balance_group_context: {
        Args: { p_currency: string; p_today: string };
        Returns: {
          holding_id: string;
          reserved: number;
        }[];
      };
      balance_history: {
        Args: { p_holding_id: string };
        Returns: {
          amount: number;
          effective_date: string;
          is_closure: boolean;
          previous_amount: number;
          saved_at: string;
          weight_mg: number;
        }[];
      };
      cancel_balance_group_save: { Args: { p_request_id: string }; Returns: Json };
      cancel_holding_save: { Args: { p_request_id: string }; Returns: Json };
      change_savings_entry: {
        Args: {
          p_entry: Json;
          p_id: string;
          p_preview?: boolean;
          p_request_id: string;
          p_today: string;
          p_version: number;
        };
        Returns: Json;
      };
      daily_net_worth: {
        Args: { p_today: string };
        Returns: {
          account_type: string;
          added_holding_id: string;
          amount: number;
          bank_account_type: string;
          category: string;
          currency: string;
          due: number;
          holding_id: string;
          institution: string;
          investment_holding_type: string;
          is_closure: boolean;
          name: string;
          position_date: string;
          previous_net: number;
          resulting_net: number;
          saved_at: string;
          valuation_date: string;
          weight_mg: number;
        }[];
      };
      expense_history: {
        Args: { p_month: string };
        Returns: {
          currency: string;
          lines: Json;
          month: string;
        }[];
      };
      get_balance_group: { Args: { p_group_id: string }; Returns: Json };
      get_budget: {
        Args: { p_month: string };
        Returns: {
          annual_tax: number;
          currency: string;
          expected_pay: number;
          lines: Json;
          month: string;
          received_pay: number;
          targets: number[];
          version: number;
        }[];
      };
      get_emergency_fund: {
        Args: { p_currency: string; p_month?: string; p_time_zone?: string };
        Returns: {
          as_of: string;
          categories: string[];
          holdings: Json;
          method: string;
          plan_version: number;
          target_months: number;
          version: number;
        }[];
      };
      holding_positions: {
        Args: { p_date: string };
        Returns: {
          account_type: string;
          amount: number;
          bank_account_type: string;
          carried: boolean;
          category: string;
          currency: string;
          due: number;
          entry_id: string;
          holding_id: string;
          institution: string;
          investment_holding_type: string;
          is_closure: boolean;
          name: string;
          review_date: string;
          saved_at: string;
          valuation_date: string;
          weight_mg: number;
        }[];
      };
      ledger_balance_history: {
        Args: { p_holding_id: string };
        Returns: {
          amount: number;
          effective_date: string;
          entry_id: string;
          group_ids: string[];
          is_closure: boolean;
          previous_amount: number;
          saved_at: string;
          superseded: boolean;
          weight_mg: number;
        }[];
      };
      ledger_daily_net_worth: {
        Args: { p_today: string };
        Returns: {
          account_type: string;
          added_holding_id: string;
          added_holding_ids: string[];
          amount: number;
          bank_account_type: string;
          category: string;
          currency: string;
          due: number;
          holding_id: string;
          institution: string;
          investment_holding_type: string;
          is_closure: boolean;
          name: string;
          position_date: string;
          previous_net: number;
          resulting_net: number;
          saved_at: string;
          valuation_date: string;
          weight_mg: number;
        }[];
      };
      review_balances: {
        Args: { p_date: string; p_review_id?: string };
        Returns: {
          account_type: string;
          amount: number;
          bank_account_type: string;
          carried: boolean;
          category: string;
          currency: string;
          due: number;
          entry_id: string;
          holding_id: string;
          institution: string;
          investment_holding_type: string;
          is_closure: boolean;
          name: string;
          review_date: string;
          saved_at: string;
          valuation_date: string;
          weight_mg: number;
        }[];
      };
      review_history: {
        Args: Record<PropertyKey, never>;
        Returns: {
          account_type: string;
          amount: number;
          bank_account_type: string;
          carried: boolean;
          category: string;
          currency: string;
          due: number;
          holding_id: string;
          institution: string;
          investment_holding_type: string;
          is_closure: boolean;
          name: string;
          review_date: string;
          review_id: string;
          save_order: number;
          saved_at: string;
          valuation_date: string;
          weight_mg: number;
        }[];
      };
      save_balance_group: {
        Args: { p_group: Json; p_request_id: string; p_today: string };
        Returns: Json;
      };
      save_budget: {
        Args: {
          p_lines: Json;
          p_month: string;
          p_plan: Json;
          p_request: string;
          p_version: number;
        };
        Returns: number;
      };
      save_budget_actuals: {
        Args: { p_changes: Json; p_month: string; p_request: string; p_version: number };
        Returns: number;
      };
      save_emergency_fund: {
        Args: {
          p_categories: string[];
          p_currency: string;
          p_method: string;
          p_month: string;
          p_plan_version: number;
          p_portions: Json;
          p_request: string;
          p_target_months: number;
          p_time_zone?: string;
          p_version: number;
        };
        Returns: number;
      };
      save_holding: {
        Args: { p_item: Json; p_request_id: string; p_today: string };
        Returns: Json;
      };
      save_review: {
        Args: {
          p_date: string;
          p_draft_id?: string;
          p_expected_entries?: string[];
          p_items: Json;
          p_request_id: string;
        };
        Returns: string;
      };
      save_savings_entry: {
        Args: {
          p_amount: number;
          p_currency: string;
          p_holding_id: string;
          p_id: string;
          p_kind: string;
          p_month: string;
          p_purpose?: string;
        };
        Returns: string;
      };
      savings_accounts: {
        Args: { p_month: string; p_today: string };
        Returns: {
          account_type: string;
          amount: number;
          bank_account_type: string;
          category: string;
          currency: string;
          holding_id: string;
          institution: string;
          investment_holding_type: string;
          name: string;
        }[];
      };
      savings_activity: {
        Args: { p_month: string };
        Returns: {
          account_type: string;
          amount: number;
          bank_account_type: string;
          category: string;
          currency: string;
          holding_id: string;
          id: string;
          institution: string;
          investment_holding_type: string;
          kind: string;
          month: string;
          name: string;
          purpose: string;
          saved_at: string;
        }[];
      };
      savings_destinations: {
        Args: { p_month: string };
        Returns: {
          account_type: string;
          bank_account_type: string;
          category: string;
          currency: string;
          holding_id: string;
          institution: string;
          investment_holding_type: string;
          name: string;
        }[];
      };
      savings_ledger: {
        Args: { p_month?: string };
        Returns: {
          account_type: string;
          affects_balance: boolean;
          amount: number;
          bank_account_type: string;
          category: string;
          currency: string;
          holding_id: string;
          id: string;
          institution: string;
          investment_holding_type: string;
          kind: string;
          month: string;
          name: string;
          purpose: string;
          saved_at: string;
          source_id: string;
          source_name: string;
          version: number;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
