-- Personal finance: transfers, attached documents, balances that follow transactions, and an explicit opt-in for AI.
alter table fin_transactions drop constraint fin_transactions_type_check;
alter table fin_transactions add constraint fin_transactions_type_check check (type in ('income','expense','transfer'));
alter table fin_transactions add column to_account_id uuid references fin_accounts(id) on delete set null;
alter table fin_transactions add column document_id uuid references documents(id) on delete set null;
alter table fin_recurring add column document_id uuid references documents(id) on delete set null;
-- balance is what the user last typed; only entries added afterwards (and not dated before it) move it.
alter table fin_accounts add column balance_set_at timestamptz not null default now();

create view fin_account_balances as
select a.id, a.workspace_id, a.user_id, a.name, a.kind, a.currency, a.archived_at, a.created_at, a.balance_set_at,
       a.balance + (case when a.kind in ('card','loan','other_liability') then -1 else 1 end) * coalesce((
           select sum(case when t.type = 'income' and t.account_id = a.id then t.amount
                           when t.type = 'expense' and t.account_id = a.id then -t.amount
                           when t.type = 'transfer' and t.to_account_id = a.id then t.amount
                           when t.type = 'transfer' and t.account_id = a.id then -t.amount else 0 end)
           from fin_transactions t
           where (t.account_id = a.id or t.to_account_id = a.id) and t.currency = a.currency and t.created_at > a.balance_set_at and t.txn_date >= a.balance_set_at::date), 0) as balance
from fin_accounts a;

create table fin_settings (
    user_id uuid primary key references users(id) on delete cascade,
    ai_enabled boolean not null default false
);
