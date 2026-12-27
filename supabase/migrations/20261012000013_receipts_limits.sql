-- Receipt photos and upload limits.

-- ---------------------------------------------------------------- upload limits
-- Profile photos: the app sends a 512 px JPEG (well under 100 KB); refuse anything big or odd.
update storage.buckets set file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png'] where id = 'avatars';

-- ---------------------------------------------------------------- receipts
-- Private: a receipt opens only for people who can see its expense (and the uploader).
-- Files live under the uploader's own folder: <auth user id>/<random>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 2097152, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png'];

drop policy if exists receipts_insert_own on storage.objects;
create policy receipts_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists receipts_delete_own on storage.objects;
create policy receipts_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists receipts_read on storage.objects;
create policy receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.expenses x where x.receipt_path = name and public.can_see_expense(x.id))
  ));

-- A receipt path must be a file in the receipts bucket shape, nothing else.
alter table expenses drop constraint if exists receipt_path_shape;
alter table expenses add constraint receipt_path_shape
  check (receipt_path is null or receipt_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{6,64}\.(jpg|png)$');
