import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '../shared/supabase-client';
import { checkedAmount, Currency } from '../shared/money';
import { readPages } from '../shared/read-pages';
import type { Json } from '../shared/database.types';
import type { ReviewItem } from './review-service';

export type GroupAction = 'update' | 'close' | 'create' | 'reference';

export interface GroupRow {
  client_id: string;
  action: GroupAction;
  item: ReviewItem;
  reference_entry_id?: string;
  confirmed_close?: boolean;
  reserve_excluded?: number;
}

export interface GroupIntent {
  effective_date: string;
  preview_date: string;
  currency: Currency;
  note: string;
  current_before: number | null;
  dated_before: number | null;
  rows: GroupRow[];
}

export interface GroupReceipt {
  group_id: string;
  affects_current: boolean;
  effective_date: string;
  preview_date: string;
  saved_at: string;
  currency: Currency;
  note: string | null;
  current_before: number | null;
  current_after: number;
  dated_before: number | null;
  dated_after: number;
  rows: {
    holding_id: string;
    entry_id: string;
    client_id: string;
    action: GroupAction;
    affects_current: boolean;
    amount?: number;
    name?: string;
    effective_date?: string;
    superseded?: boolean;
  }[];
}

export class GroupRejected extends Error {
  constructor(
    message: string,
    readonly row?: string,
  ) {
    super(message);
  }
}

function receipt(value: Json, id: string, intent?: GroupIntent): GroupReceipt {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    value['group_id'] !== id ||
    typeof value['affects_current'] !== 'boolean' ||
    typeof value['effective_date'] !== 'string' ||
    typeof value['preview_date'] !== 'string' ||
    typeof value['saved_at'] !== 'string' ||
    (value['note'] !== null && typeof value['note'] !== 'string') ||
    (value['currency'] !== 'EUR' && value['currency'] !== 'DZD') ||
    !Number.isSafeInteger(value['current_after']) ||
    !Number.isSafeInteger(value['dated_after']) ||
    (value['current_before'] !== null && !Number.isSafeInteger(value['current_before'])) ||
    (value['dated_before'] !== null && !Number.isSafeInteger(value['dated_before'])) ||
    !Array.isArray(value['rows']) ||
    value['rows'].length < 2 ||
    value['rows'].some(
      (row) =>
        !row ||
        typeof row !== 'object' ||
        Array.isArray(row) ||
        typeof row['holding_id'] !== 'string' ||
        typeof row['entry_id'] !== 'string' ||
        typeof row['client_id'] !== 'string' ||
        typeof row['affects_current'] !== 'boolean' ||
        !['create', 'update', 'close', 'reference'].includes(String(row['action'])) ||
        (row['amount'] !== undefined &&
          (typeof row['amount'] !== 'number' ||
            !Number.isSafeInteger(row['amount']) ||
            row['amount'] < 0)) ||
        (row['name'] !== undefined && typeof row['name'] !== 'string'),
    )
  ) {
    throw new Error('Invalid related balances receipt.');
  }
  const result = value as unknown as GroupReceipt;
  if (
    !result.rows.some((row) => row.action !== 'reference') ||
    result.affects_current !== result.rows.some((row) => row.affects_current) ||
    new Set(result.rows.map((row) => row.holding_id)).size !== result.rows.length ||
    (intent &&
      (result.currency !== intent.currency ||
        result.effective_date !== intent.effective_date ||
        result.preview_date !== intent.preview_date ||
        result.current_before !== intent.current_before ||
        result.dated_before !== intent.dated_before ||
        result.rows.length !== intent.rows.length ||
        result.rows.some((row, index) => {
          const expected = intent.rows[index];
          return (
            row.client_id !== expected.client_id ||
            row.action !== expected.action ||
            (expected.item.holding_id && row.holding_id !== expected.item.holding_id) ||
            (row.action === 'reference' &&
              (row.affects_current || row.entry_id !== expected.reference_entry_id))
          );
        })))
  )
    throw new Error('Unexpected related balances receipt.');
  return result;
}

@Injectable({ providedIn: 'root' })
export class BalanceGroupService {
  private readonly supabase = inject(SupabaseClient);

  private get client() {
    if (!this.supabase.client) throw new Error('Supabase is not configured.');
    return this.supabase.client;
  }

  async save(id: string, intent: GroupIntent, today: string) {
    const { data, error } = await this.client.rpc('save_balance_group', {
      p_request_id: id,
      p_group: intent as unknown as Json,
      p_today: today,
    });
    if (error) {
      if (
        (error.code === 'P0001' &&
          !['Group request already used', 'Balance group cancelled'].includes(error.message)) ||
        /^[23][23]/.test(error.code)
      ) {
        throw new GroupRejected(error.message, error.details ?? undefined);
      }
      throw error;
    }
    return receipt(data, id, intent);
  }

  async cancel(id: string, intent: GroupIntent) {
    const { data, error } = await this.client.rpc('cancel_balance_group_save', {
      p_request_id: id,
    });
    if (error) throw error;
    return data === null ? null : receipt(data, id, intent);
  }

  async reserves(date: string, currency: Currency) {
    const data = await readPages((from, to) =>
      this.client
        .rpc('balance_group_context', { p_today: date, p_currency: currency }, { count: 'exact' })
        .order('holding_id')
        .range(from, to),
    );
    return new Map(data.map((row) => [row.holding_id, checkedAmount(row.reserved)]));
  }

  async history(holding: string) {
    const rows = await readPages((from, to) =>
      this.client
        .rpc('ledger_balance_history', { p_holding_id: holding }, { count: 'exact' })
        .range(from, to),
    );
    return rows.map((row) => ({ ...row, amount: checkedAmount(row.amount) }));
  }

  async get(id: string) {
    const { data, error } = await this.client.rpc('get_balance_group', { p_group_id: id });
    if (error) throw error;
    const result = receipt(data, id);
    if (
      result.rows.some(
        (row) =>
          typeof row.name !== 'string' ||
          row.amount === undefined ||
          typeof row.effective_date !== 'string' ||
          typeof row.superseded !== 'boolean',
      )
    ) {
      throw new Error('Incomplete related balances receipt.');
    }
    return result;
  }
}
