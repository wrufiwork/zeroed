-- The app now pulls only what changed since its last sync ("updated_at >= x").
-- These keep those reads quick however many expenses a group has.
create index if not exists expenses_updated_at on expenses (updated_at);
create index if not exists expense_revisions_created_at on expense_revisions (created_at);
create index if not exists activity_events_created_at on activity_events (created_at);
