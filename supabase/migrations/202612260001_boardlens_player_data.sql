create table public.player_records (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('game','analysis','personal_puzzle','attempt','resume','goal','preferences','level')),
 record_id text not null check(length(record_id) between 1 and 160),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=1048576),
 revision bigint not null default 1,
 changed_at timestamptz not null default now(),
 primary key(user_id,kind,record_id)
);
create index player_changes on public.player_records(user_id,changed_at);
alter table public.player_records enable row level security;
revoke all on public.player_records from anon,authenticated,public;
grant select,delete on public.player_records to authenticated;
grant insert(kind,record_id,payload),update(payload) on public.player_records to authenticated;
create policy own_records on public.player_records for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create function public.advance_record() returns trigger language plpgsql set search_path='' as $$
begin
 new.changed_at=clock_timestamp();new.revision=old.revision+1;return new;
end $$;
revoke execute on function public.advance_record() from public,anon,authenticated;
create trigger advance_record before update on public.player_records for each row execute function public.advance_record();
create table public.puzzle_packs (
 pack_id smallint primary key,
 level smallint not null check(level between 0 and 5),
 puzzles jsonb not null check(jsonb_typeof(puzzles)='array' and jsonb_array_length(puzzles)=500)
);
alter table public.puzzle_packs enable row level security;
revoke all on public.puzzle_packs from anon,authenticated,public;
grant select on public.puzzle_packs to authenticated;
create policy read_catalogue on public.puzzle_packs for select to authenticated using(true);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('game-backups','game-backups',false,2097152,array['application/json','application/x-chess-pgn']);
create policy own_backups on storage.objects for all to authenticated using (bucket_id='game-backups' and (storage.foldername(name))[1]=(select auth.uid()::text)) with check (bucket_id='game-backups' and (storage.foldername(name))[1]=(select auth.uid()::text));
