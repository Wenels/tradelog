export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AccountType = "demo" | "live";
export type Direction = "buy" | "sell";
export type TradingSession = "Asia" | "London" | "New York";
export type HtfBias = "bullish" | "bearish";
export type EntryType = string;
export type ScreenshotLabel =
  | "4H bias"
  | "15M structure"
  | "Entry"
  | "Exit"
  | "Other";
export type MarketCondition = "trending" | "ranging" | "news";
export type WeaknessStatus = "active" | "improving" | "fixed";
export type JournalEntryType =
  | "general"
  | "weekly reflection"
  | "after a big win"
  | "after a big loss"
  | "pre-live-trading commitment";

export type PipSizeMap = Record<string, number>;

export type ChecklistConfigItem = {
  key: string;
  label: string;
};

export type ChecklistItems = Record<string, boolean | undefined>;

export type AccountRow = {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  broker: string;
  starting_balance: number;
  currency: string;
  is_archived: boolean;
  created_at: string;
};

export type AccountInsert = {
  id?: string;
  user_id?: string;
  name: string;
  type: AccountType;
  broker?: string;
  starting_balance?: number;
  currency?: string;
  is_archived?: boolean;
  created_at?: string;
};

export type AccountUpdate = {
  name?: string;
  type?: AccountType;
  broker?: string;
  starting_balance?: number;
  currency?: string;
  is_archived?: boolean;
};

export type TradeRow = {
  id: string;
  user_id: string;
  account_id: string;
  symbol: string;
  direction: Direction;
  lot_size: number;
  open_time: string;
  close_time: string | null;
  entry_price: number;
  exit_price: number | null;
  stop_loss: number | null;
  take_profit: number | null;
  pnl_usd: number | null;
  sl_pips: number | null;
  tp_pips: number | null;
  risk_usd: number | null;
  r_multiple: number | null;
  session: TradingSession | null;
  htf_bias: HtfBias | null;
  bias_flip_recent: boolean;
  entry_type: EntryType | null;
  zone_correct: boolean;
  liquidity_target: boolean;
  be_hit: boolean;
  partial_taken: boolean;
  reached_tp_after_exit: boolean;
  checklist_passed: boolean;
  checklist_items: ChecklistItems;
  followed_plan: boolean;
  mental_state_before: number | null;
  emotion_tags_before: string[];
  emotion_tags_after: string[];
  what_i_felt_during: string | null;
  mistake_tags: string[];
  mistake_explanation: string | null;
  lesson_learned: string | null;
  notes: string | null;
  is_sample: boolean;
  import_hash: string | null;
  created_at: string;
  updated_at: string;
};

export type TradeInsert = {
  id?: string;
  user_id?: string;
  account_id: string;
  symbol: string;
  direction: Direction;
  lot_size: number;
  open_time: string;
  close_time?: string | null;
  entry_price: number;
  exit_price?: number | null;
  stop_loss?: number | null;
  take_profit?: number | null;
  pnl_usd?: number | null;
  sl_pips?: number | null;
  tp_pips?: number | null;
  risk_usd?: number | null;
  r_multiple?: number | null;
  session?: TradingSession | null;
  htf_bias?: HtfBias | null;
  bias_flip_recent?: boolean;
  entry_type?: EntryType | null;
  zone_correct?: boolean;
  liquidity_target?: boolean;
  be_hit?: boolean;
  partial_taken?: boolean;
  reached_tp_after_exit?: boolean;
  checklist_passed?: boolean;
  checklist_items?: ChecklistItems;
  followed_plan?: boolean;
  mental_state_before?: number | null;
  emotion_tags_before?: string[];
  emotion_tags_after?: string[];
  what_i_felt_during?: string | null;
  mistake_tags?: string[];
  mistake_explanation?: string | null;
  lesson_learned?: string | null;
  notes?: string | null;
  is_sample?: boolean;
  import_hash?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type TradeUpdate = Partial<TradeInsert>;

export type TradeScreenshotRow = {
  id: string;
  trade_id: string;
  user_id: string;
  storage_path: string;
  label: ScreenshotLabel;
  caption: string | null;
  file_size_bytes: number | null;
  created_at: string;
};

export type TradeScreenshotInsert = {
  id?: string;
  trade_id: string;
  user_id?: string;
  storage_path: string;
  label?: ScreenshotLabel;
  caption?: string | null;
  file_size_bytes?: number | null;
  created_at?: string;
};

export type TradeScreenshotUpdate = Partial<TradeScreenshotInsert>;

export type DailyReviewRow = {
  id: string;
  user_id: string;
  date: string;
  market_condition: MarketCondition;
  what_went_well: string | null;
  what_to_improve: string | null;
  followed_rules_score: number | null;
  created_at: string;
  updated_at: string;
};

export type DailyReviewInsert = {
  id?: string;
  user_id?: string;
  date: string;
  market_condition: MarketCondition;
  what_went_well?: string | null;
  what_to_improve?: string | null;
  followed_rules_score?: number | null;
  created_at?: string;
  updated_at?: string;
};

export type DailyReviewUpdate = Partial<DailyReviewInsert>;

export type WeaknessRow = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  trigger: string | null;
  first_noticed_date: string;
  status: WeaknessStatus;
  linked_mistake_tag: string | null;
  action_plan: string | null;
  created_at: string;
  updated_at: string;
};

export type WeaknessInsert = {
  id?: string;
  user_id?: string;
  title: string;
  description?: string | null;
  trigger?: string | null;
  first_noticed_date?: string;
  status?: WeaknessStatus;
  linked_mistake_tag?: string | null;
  action_plan?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type WeaknessUpdate = Partial<WeaknessInsert>;

export type JournalEntryRow = {
  id: string;
  user_id: string;
  date: string;
  title: string;
  body: string;
  mood: number | null;
  type: JournalEntryType;
  created_at: string;
  updated_at: string;
};

export type JournalEntryInsert = {
  id?: string;
  user_id?: string;
  date?: string;
  title: string;
  body?: string;
  mood?: number | null;
  type?: JournalEntryType;
  created_at?: string;
  updated_at?: string;
};

export type JournalEntryUpdate = Partial<JournalEntryInsert>;

export type RuleToRememberRow = {
  id: string;
  user_id: string;
  rule_text: string;
  source: string | null;
  active: boolean;
  sort_order: number;
  created_at: string;
};

export type RuleToRememberInsert = {
  id?: string;
  user_id?: string;
  rule_text: string;
  source?: string | null;
  active?: boolean;
  sort_order?: number;
  created_at?: string;
};

export type RuleToRememberUpdate = Partial<RuleToRememberInsert>;

export type UserSettingsRow = {
  user_id: string;
  max_risk_per_trade_usd: number;
  max_daily_loss_usd: number;
  max_trades_per_day: number;
  timezone: string;
  breakeven_threshold_usd: number;
  pip_size_per_symbol: PipSizeMap;
  custom_mistake_tags: string[];
  custom_entry_types: string[];
  custom_checklist_items: ChecklistConfigItem[];
  created_at: string;
  updated_at: string;
};

export type UserSettingsInsert = {
  user_id?: string;
  max_risk_per_trade_usd?: number;
  max_daily_loss_usd?: number;
  max_trades_per_day?: number;
  timezone?: string;
  breakeven_threshold_usd?: number;
  pip_size_per_symbol?: PipSizeMap;
  custom_mistake_tags?: string[];
  custom_entry_types?: string[];
  custom_checklist_items?: ChecklistConfigItem[];
  created_at?: string;
  updated_at?: string;
};

export type UserSettingsUpdate = Partial<UserSettingsInsert>;

export type Database = {
  public: {
    Tables: {
      accounts: {
        Row: AccountRow;
        Insert: AccountInsert;
        Update: AccountUpdate;
        Relationships: [];
      };
      trades: {
        Row: TradeRow;
        Insert: TradeInsert;
        Update: TradeUpdate;
        Relationships: [];
      };
      trade_screenshots: {
        Row: TradeScreenshotRow;
        Insert: TradeScreenshotInsert;
        Update: TradeScreenshotUpdate;
        Relationships: [];
      };
      daily_reviews: {
        Row: DailyReviewRow;
        Insert: DailyReviewInsert;
        Update: DailyReviewUpdate;
        Relationships: [];
      };
      weaknesses: {
        Row: WeaknessRow;
        Insert: WeaknessInsert;
        Update: WeaknessUpdate;
        Relationships: [];
      };
      journal_entries: {
        Row: JournalEntryRow;
        Insert: JournalEntryInsert;
        Update: JournalEntryUpdate;
        Relationships: [];
      };
      rules_to_remember: {
        Row: RuleToRememberRow;
        Insert: RuleToRememberInsert;
        Update: RuleToRememberUpdate;
        Relationships: [];
      };
      user_settings: {
        Row: UserSettingsRow;
        Insert: UserSettingsInsert;
        Update: UserSettingsUpdate;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};
