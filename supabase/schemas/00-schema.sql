-- Only public RPCs are exposed through PostgREST. They run with caller privileges.
create schema finance;
grant usage on schema finance to authenticated;

create table finance.holdings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users,
  name text not null check (btrim(name) <> ''),
  category text not null check (category in (
    'bank', 'cash', 'investment', 'gold', 'property', 'other',
    'current_debt', 'credit', 'long_term_debt'
  )),
  currency text not null check (currency in ('EUR', 'DZD')),
  institution text,
  account_type text,
  closed_on date,
  bank_account_type text,
  investment_holding_type text,
  unique (owner_id, id),
  check (category <> 'bank' or (
    nullif(btrim(institution), '') is not null and nullif(btrim(account_type), '') is not null
  )),
  constraint holdings_bank_account_type check (
    bank_account_type is null or (category='bank' and bank_account_type in
      ('checking','savings','regulated_savings','money_market_deposit','other'))
  ),
  constraint holdings_investment_holding_type check (
    investment_holding_type is null or (category='investment' and
      ((investment_holding_type='account' and nullif(btrim(institution),'') is not null and account_type is null)
        or (investment_holding_type in ('business','other') and institution is null and account_type is null)))
  )
);

create table finance.balance_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  holding_id uuid not null,
  effective_date date not null,
  saved_at timestamptz not null default clock_timestamp(),
  save_order bigint generated always as identity,
  previous_amount bigint,
  is_closure boolean not null default false,
  amount bigint not null check (amount between 0 and 9007199254740991),
  due bigint check (due between 0 and amount),
  weight_mg bigint check (weight_mg between 1 and 9007199254740991),
  savings_adjustment boolean not null default false,
  foreign key (owner_id, holding_id) references finance.holdings (owner_id, id),
  unique (owner_id, holding_id, id)
);

create index balance_as_of on finance.balance_entries
  (owner_id, holding_id, effective_date desc, save_order desc);

create table finance.reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users,
  review_date date not null,
  saved_at timestamptz not null default clock_timestamp(),
  save_order bigint generated always as identity,
  request_id uuid not null,
  draft_id uuid,
  request_items jsonb not null,
  unique (owner_id, draft_id),
  unique (owner_id, request_id),
  unique (owner_id, id)
);

create table finance.review_items (
  owner_id uuid not null default auth.uid(),
  review_id uuid not null,
  holding_id uuid not null,
  entry_id uuid not null,
  name text not null,
  category text not null,
  currency text not null,
  institution text,
  account_type text,
  valuation_date date not null,
  amount bigint not null check (amount between 0 and 9007199254740991),
  due bigint check (due between 0 and amount),
  bank_account_type text,
  investment_holding_type text,
  weight_mg bigint check (weight_mg is null or (category='gold' and weight_mg between 1 and 9007199254740991)),
  primary key (review_id, holding_id),
  foreign key (owner_id, review_id) references finance.reviews (owner_id, id),
  foreign key (owner_id, holding_id, entry_id)
    references finance.balance_entries (owner_id, holding_id, id)
);

create index snapshots_by_entry on finance.review_items (owner_id, entry_id);

alter table finance.holdings enable row level security;
alter table finance.balance_entries enable row level security;
alter table finance.reviews enable row level security;
alter table finance.review_items enable row level security;

create policy own_holdings on finance.holdings to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_entries on finance.balance_entries to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_reviews on finance.reviews to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_items on finance.review_items to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

grant select, insert on finance.holdings, finance.balance_entries,
  finance.reviews, finance.review_items to authenticated;
grant update (closed_on) on finance.holdings to authenticated;
