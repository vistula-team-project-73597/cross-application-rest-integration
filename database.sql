create table if not exists public.integration_products (
    id integer generated always as identity primary key,
    name text not null check (char_length(btrim(name)) between 1 and 100),
    description text not null check (char_length(description) <= 500),
    price_cents integer not null check (price_cents between 0 and 100000000),
    stock integer not null check (stock between 0 and 1000000)
);

alter table public.integration_products enable row level security;
revoke all on public.integration_products from anon, authenticated;
grant select, insert, update, delete on public.integration_products to service_role;
notify pgrst, 'reload schema';
