-- Tablée : comptes, pseudos, amis et invitations.
-- À coller une seule fois dans Supabase → SQL Editor → New query → Run.
-- Le script peut être relancé sans risque : il ne recrée que ce qui manque.

-- ===== Profils (un par compte) =====
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_-]{3,20}$'),
  created_at timestamptz not null default now()
);
-- Pseudo unique sans tenir compte des majuscules (Louis = louis).
create unique index if not exists profiles_username_ci on public.profiles (lower(username));

alter table public.profiles enable row level security;

-- Droits d'accès explicites : les projets Supabase récents ne les donnent plus
-- automatiquement aux tables créées en SQL (sinon « permission denied for table »).
-- Les règles RLS ci-dessous limitent ensuite chaque joueur à ses propres lignes.
grant usage on schema public to authenticated;
grant select, insert on public.profiles to authenticated;
grant update (username) on public.profiles to authenticated;

drop policy if exists "profils visibles par les comptes" on public.profiles;
create policy "profils visibles par les comptes" on public.profiles
  for select to authenticated using (true);

drop policy if exists "créer son profil" on public.profiles;
create policy "créer son profil" on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "modifier son profil" on public.profiles;
create policy "modifier son profil" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ===== Amitiés =====
-- requester envoie la demande, addressee l'accepte (status passe à 'accepted').
create table if not exists public.friendships (
  requester uuid not null references public.profiles (id) on delete cascade,
  addressee uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
-- Une seule ligne par paire, dans un sens ou dans l'autre.
create unique index if not exists friendships_pair on public.friendships
  (least(requester, addressee), greatest(requester, addressee));

alter table public.friendships enable row level security;

drop policy if exists "voir ses amitiés" on public.friendships;
create policy "voir ses amitiés" on public.friendships
  for select to authenticated using (auth.uid() in (requester, addressee));

drop policy if exists "demander en ami" on public.friendships;
create policy "demander en ami" on public.friendships
  for insert to authenticated with check (requester = auth.uid() and status = 'pending');

drop policy if exists "accepter une demande" on public.friendships;
create policy "accepter une demande" on public.friendships
  for update to authenticated using (addressee = auth.uid())
  with check (addressee = auth.uid() and status = 'accepted');

drop policy if exists "retirer une amitié" on public.friendships;
create policy "retirer une amitié" on public.friendships
  for delete to authenticated using (auth.uid() in (requester, addressee));

-- Seule la colonne status peut être modifiée (on ne peut pas changer qui est dans la paire).
revoke update on public.friendships from authenticated, anon;
grant select, insert, delete on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;

-- ===== Invitations à une partie =====
create table if not exists public.invites (
  id bigint generated always as identity primary key,
  sender uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient uuid not null references public.profiles (id) on delete cascade,
  game text not null check (game ~ '^[a-z0-9-]{1,40}$'),
  code text not null check (code ~ '^[A-Z0-9]{4}$'),
  created_at timestamptz not null default now()
);
create index if not exists invites_recipient on public.invites (recipient);

alter table public.invites enable row level security;
grant select, insert, delete on public.invites to authenticated;

drop policy if exists "voir ses invitations" on public.invites;
create policy "voir ses invitations" on public.invites
  for select to authenticated using (auth.uid() in (sender, recipient));

drop policy if exists "inviter un ami" on public.invites;
create policy "inviter un ami" on public.invites
  for insert to authenticated with check (
    sender = auth.uid() and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester = auth.uid() and f.addressee = recipient)
          or (f.addressee = auth.uid() and f.requester = recipient))
    )
  );

drop policy if exists "effacer une invitation" on public.invites;
create policy "effacer une invitation" on public.invites
  for delete to authenticated using (auth.uid() in (sender, recipient));

-- ===== Temps réel : le hub se met à jour tout seul =====
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'friendships') then
    alter publication supabase_realtime add table public.friendships;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'invites') then
    alter publication supabase_realtime add table public.invites;
  end if;
end $$;

-- ===== Sauvegarde des parties en ligne (reprise si l'hôte part) =====
-- L'hôte enregistre l'état de la partie ; si son navigateur disparaît, un autre joueur
-- la recharge et devient l'hôte. Accessible seulement par deux fonctions, avec le secret
-- du salon que seuls les joueurs de la partie reçoivent. Les sauvegardes de plus de
-- 2 jours sont effacées automatiquement.
create table if not exists public.rooms (
  game text not null check (game ~ '^[a-z0-9-]{1,40}$'),
  code text not null check (code ~ '^[A-Z0-9]{4}$'),
  secret text not null check (length(secret) between 16 and 64),
  gid text not null check (length(gid) <= 40),
  epoch integer not null default 0,
  state jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (game, code)
);
alter table public.rooms enable row level security;
-- Aucun accès direct à la table : tout passe par room_save et room_load.
revoke all on public.rooms from anon, authenticated;

-- Renvoie 'ok', 'taken' (code déjà pris par une autre partie récente) ou 'stale'
-- (un autre joueur a repris cette partie : l'appelant doit rendre la main).
create or replace function public.room_save(p_game text, p_code text, p_secret text, p_gid text, p_epoch integer, p_state jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare r public.rooms;
begin
  if octet_length(p_state::text) > 200000 then raise exception 'Partie trop volumineuse'; end if;
  select * into r from public.rooms where game = p_game and code = p_code for update;
  if not found then
    -- Ménage des vieilles parties seulement à la création d'une sauvegarde, pas à chaque coup.
    delete from public.rooms where updated_at < now() - interval '2 days';
    -- Plafond : la fonction est ouverte à tous (clé publique) ; sans limite, un petit script
    -- pourrait remplir la base gratuite (500 Mo) de fausses parties. 1 000 parties × 200 Ko = 200 Mo au pire.
    if (select count(*) from public.rooms) >= 1000 then raise exception 'Trop de parties en cours, réessayez plus tard'; end if;
  else
    if r.secret <> p_secret and r.updated_at > now() - interval '12 hours' then return 'taken'; end if;
    if r.secret = p_secret and r.gid = p_gid and r.epoch > p_epoch then return 'stale'; end if;
  end if;
  insert into public.rooms (game, code, secret, gid, epoch, state, updated_at)
    values (p_game, p_code, p_secret, p_gid, p_epoch, p_state, now())
  on conflict (game, code) do update
    set secret = excluded.secret, gid = excluded.gid, epoch = excluded.epoch, state = excluded.state, updated_at = now();
  return 'ok';
end $$;

create or replace function public.room_load(p_game text, p_code text, p_secret text)
returns jsonb language sql security definer set search_path = public stable as $$
  select jsonb_build_object('gid', gid, 'epoch', epoch, 'state', state)
  from public.rooms where game = p_game and code = p_code and secret = p_secret;
$$;

revoke all on function public.room_save(text, text, text, text, integer, jsonb) from public;
revoke all on function public.room_load(text, text, text) from public;
grant execute on function public.room_save(text, text, text, text, integer, jsonb) to anon, authenticated;
grant execute on function public.room_load(text, text, text) to anon, authenticated;
grant usage on schema public to anon;
notify pgrst, 'reload schema';

-- ===== Présence « en ligne » : visible seulement par ses amis =====
-- Chaque joueur s'annonce sur son propre canal temps réel privé « tablee-u-<son id> »
-- (voir shared/presence.js). Seuls lui et ses amis (amitié acceptée) peuvent écouter ce canal,
-- et seul lui peut s'y annoncer : un inconnu ne voit plus qui est en ligne.
drop policy if exists "présence : écouter soi et ses amis" on realtime.messages;
create policy "présence : écouter soi et ses amis" on realtime.messages
  for select to authenticated using (
    -- « broadcast » aussi : selon la version du serveur temps réel, l'entrée dans un canal privé
    -- peut vérifier les deux. Aucun message n'y est envoyé, seuls lui et ses amis y ont accès.
    realtime.messages.extension in ('presence', 'broadcast') and (
      realtime.topic() = 'tablee-u-' || auth.uid()::text
      or exists (
        select 1 from public.friendships f
        where f.status = 'accepted'
          and ((f.requester = auth.uid() and realtime.topic() = 'tablee-u-' || f.addressee::text)
            or (f.addressee = auth.uid() and realtime.topic() = 'tablee-u-' || f.requester::text))
      )
    )
  );

drop policy if exists "présence : s'annoncer sur son canal" on realtime.messages;
create policy "présence : s'annoncer sur son canal" on realtime.messages
  for insert to authenticated with check (
    realtime.messages.extension = 'presence'
    and realtime.topic() = 'tablee-u-' || auth.uid()::text
  );
