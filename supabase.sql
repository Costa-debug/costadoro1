-- Costa D'Oro • Banco de dados no Supabase
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo inteiro e clique em "Run".
-- Pode rodar de novo quando quiser: não apaga usuários, pedidos nem o cardápio.
--
-- Segurança: o navegador só consegue LER o cardápio direto das tabelas. Todo o resto (pedidos, painel,
-- status, comanda) passa pelas funções abaixo, que conferem quem está logado e se é administrador,
-- e pegam os preços do cardápio (nunca do navegador), como a versão PHP fazia.

-- ===================== Tabelas =====================

create table if not exists public.usuarios (
  id uuid primary key references auth.users (id) on delete cascade,
  nome varchar(60) not null,
  sobrenome varchar(80) not null,
  telefone varchar(15) not null unique,
  is_admin boolean not null default false,
  criado_em timestamptz not null default now()
);

-- Telefones (só dígitos, com DDD) que entram como administrador (equipe da cozinha).
-- Para adicionar outro: insert into public.admin_telefones values ('54999998888');
create table if not exists public.admin_telefones (
  telefone varchar(15) primary key
);
insert into public.admin_telefones values ('54999872017') on conflict do nothing;

create table if not exists public.produtos (
  id serial primary key,
  categoria text not null default 'pizza' check (categoria in ('pizza')),
  nome varchar(80) not null,
  descricao varchar(255) not null,
  preco numeric(8,2) not null,
  imagem varchar(120) not null,
  ativo boolean not null default true
);

create table if not exists public.pedidos (
  id integer primary key,
  usuario_id uuid null references public.usuarios (id) on delete set null,
  cliente_nome varchar(120) null,
  cliente_telefone varchar(15) null,
  origem text not null default 'site' check (origem in ('site', 'manual')),
  tipo text not null check (tipo in ('entrega', 'retirada')),
  endereco varchar(255) null,
  pagamento text not null check (pagamento in ('pix', 'cartao', 'dinheiro')),
  observacoes varchar(255) null,
  total numeric(9,2) not null,
  status text not null default 'novo' check (status in ('novo', 'preparo', 'pronto', 'saiu', 'entregue', 'cancelado')),
  criado_em timestamptz not null default now()
);
create index if not exists pedidos_usuario_idx on public.pedidos (usuario_id);
create index if not exists pedidos_status_idx on public.pedidos (status);

create table if not exists public.pedido_itens (
  id serial primary key,
  pedido_id integer not null references public.pedidos (id) on delete cascade,
  produto_id integer not null,
  nome varchar(80) not null,
  preco numeric(8,2) not null,
  quantidade integer not null
);
create index if not exists pedido_itens_pedido_idx on public.pedido_itens (pedido_id);

-- Cardápio inicial (só entra se a tabela estiver vazia)
insert into public.produtos (categoria, nome, descricao, preco, imagem)
select * from (values
  ('pizza', 'Frango e Bacon', 'Frango, bacon, queijo muzzarella, requeijão cremoso, cheddar e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 30.00, 'frango-bacon.jpg'),
  ('pizza', 'Lombo', 'Lombo fatiado, queijo muzzarella, requeijão cremoso, barbecue e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 30.00, 'lombo.jpg'),
  ('pizza', 'Quatro Queijos', 'Queijo muzzarella, requeijão cremoso, cheddar e gorgonzola, com orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 30.00, 'quatro-queijos.jpg'),
  ('pizza', 'Calabresa', 'Calabresa fatiada, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 30.00, 'calabresa.jpg'),
  ('pizza', 'Pepperoni', 'Pepperoni, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 30.00, 'pepperoni.jpg'),
  ('pizza', 'Salaminho', 'Salaminho, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 30.00, 'salaminho.jpg'),
  ('pizza', 'Presunto e Queijo', 'Presunto, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 30.00, 'presunto-queijo.jpg')
) as v (categoria, nome, descricao, preco, imagem)
where not exists (select 1 from public.produtos);

-- ===================== Segurança (RLS) =====================

alter table public.usuarios enable row level security;
alter table public.admin_telefones enable row level security;
alter table public.produtos enable row level security;
alter table public.pedidos enable row level security;
alter table public.pedido_itens enable row level security;

-- Somente o cardápio (itens ativos) pode ser lido direto pelo site
drop policy if exists "cardapio publico" on public.produtos;
create policy "cardapio publico" on public.produtos for select to anon, authenticated using (ativo);

-- Acesso básico ao schema (necessário mesmo com "Grant API access to new tables automatically" desligado)
grant usage on schema public to anon, authenticated;

revoke all on public.usuarios, public.admin_telefones, public.produtos, public.pedidos, public.pedido_itens from anon, authenticated;
grant select on public.produtos to anon, authenticated;

-- ===================== Conta do cliente =====================

-- Cria o perfil (nome, sobrenome, telefone) quando alguém se cadastra pelo site
create or replace function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_nome text := btrim(coalesce(m ->> 'nome', ''));
  v_sobrenome text := btrim(coalesce(m ->> 'sobrenome', ''));
  v_tel text := regexp_replace(coalesce(m ->> 'telefone', ''), '\D', '', 'g');
begin
  if char_length(v_nome) < 2 then raise exception 'Informe seu nome.'; end if;
  if char_length(v_sobrenome) < 2 then raise exception 'Informe seu sobrenome.'; end if;
  if v_tel !~ '^\d{10,11}$' then raise exception 'Informe o telefone com DDD.'; end if;
  insert into public.usuarios (id, nome, sobrenome, telefone)
  values (new.id, left(v_nome, 60), left(v_sobrenome, 80), v_tel);
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

create or replace function public.e_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.usuarios u
     where u.id = auth.uid()
       and (u.is_admin or u.telefone in (select a.telefone from public.admin_telefones a))
  );
$$;

-- Usuário logado: { id, nome, admin } ou null
create or replace function public.eu()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'nome', u.nome, 'admin', public.e_admin())
    from public.usuarios u where u.id = auth.uid();
$$;

-- ===================== Funções internas =====================

-- Entrega desligada por enquanto: só retirada na loja.
-- Para voltar a oferecer entrega: troque "false" por "true" abaixo, rode este arquivo de novo
-- e troque também ENTREGA_ATIVA para true em assets/js/db.js.
create or replace function public.entrega_ativa()
returns boolean language sql immutable set search_path = '' as $$ select false $$;

-- Pedido com nome/telefone do cliente (o COALESCE / LEFT JOIN do PHP) e os itens
create or replace function public._pedido_json(p public.pedidos)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(p) || jsonb_build_object(
    'cli_nome', coalesce(nullif(p.cliente_nome, ''),
                         (select u.nome || ' ' || u.sobrenome from public.usuarios u where u.id = p.usuario_id), ''),
    'cli_tel', coalesce(nullif(p.cliente_telefone, ''),
                        (select u.telefone from public.usuarios u where u.id = p.usuario_id), ''),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('nome', i.nome, 'quantidade', i.quantidade, 'preco', i.preco) order by i.id)
                         from public.pedido_itens i where i.pedido_id = p.id), '[]'::jsonb)
  );
$$;

-- Grava pedido e itens juntos. linhas = [{id, nome, preco, qtd}] (já conferidas com o cardápio)
create or replace function public._inserir_pedido(d jsonb, linhas jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_id integer;
  v_total numeric(9,2);
begin
  -- Numeração: o próximo pedido continua do maior número que existe (como ajustar_numeracao_pedidos)
  lock table public.pedidos in exclusive mode;
  select coalesce(max(id), 0) + 1 into v_id from public.pedidos;
  select coalesce(sum((x ->> 'preco')::numeric * (x ->> 'qtd')::int), 0) into v_total from jsonb_array_elements(linhas) x;
  insert into public.pedidos (id, usuario_id, cliente_nome, cliente_telefone, origem, tipo, endereco, pagamento, observacoes, total)
  values (v_id, (d ->> 'usuario_id')::uuid, d ->> 'cliente_nome', d ->> 'cliente_telefone', d ->> 'origem',
          d ->> 'tipo', d ->> 'endereco', d ->> 'pagamento', d ->> 'observacoes', v_total);
  insert into public.pedido_itens (pedido_id, produto_id, nome, preco, quantidade)
  select v_id, (x ->> 'id')::int, x ->> 'nome', (x ->> 'preco')::numeric, (x ->> 'qtd')::int
    from jsonb_array_elements(linhas) with ordinality as t (x, n) order by n;
  return v_id;
end $$;

-- Converte para inteiro como o (int) do PHP: o que não for número vira 0
create or replace function public._inteiro(t text)
returns integer language plpgsql immutable set search_path = '' as $$
begin
  return coalesce(trunc(t::numeric)::int, 0);
exception when others then
  return 0;
end $$;

-- ===================== Funções chamadas pelo site =====================

-- Pedido feito pelo carrinho (antes: pedido.php)
create or replace function public.fazer_pedido(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_tipo text := coalesce(p ->> 'tipo', '');
  v_pag text := coalesce(p ->> 'pagamento', '');
  v_end text := btrim(coalesce(p ->> 'endereco', ''));
  v_obs text := btrim(coalesce(p ->> 'observacoes', ''));
  v_itens jsonb := p -> 'itens';
  i jsonb;
  v_qtd integer;
  pr public.produtos;
  linhas jsonb := '[]'::jsonb;
begin
  if v_uid is null or not exists (select 1 from public.usuarios where id = v_uid) then
    return jsonb_build_object('erro', 'Entre na sua conta para enviar o pedido.');
  end if;
  if v_tipo not in ('entrega', 'retirada') then return jsonb_build_object('erro', 'Escolha entrega ou retirada.'); end if;
  if v_tipo = 'entrega' and not public.entrega_ativa() then
    return jsonb_build_object('erro', 'No momento só temos retirada na loja.');
  end if;
  if v_pag not in ('pix', 'cartao', 'dinheiro') then return jsonb_build_object('erro', 'Escolha a forma de pagamento.'); end if;
  if v_tipo = 'entrega' and char_length(v_end) < 8 then
    return jsonb_build_object('erro', 'Informe o endereço completo para a entrega.');
  end if;
  if v_itens is null or jsonb_typeof(v_itens) <> 'array' or jsonb_array_length(v_itens) = 0 then
    return jsonb_build_object('erro', 'Seu carrinho está vazio.');
  end if;

  -- Os preços vêm do banco, nunca do navegador.
  for i in select * from jsonb_array_elements(v_itens) loop
    v_qtd := public._inteiro(i ->> 'qtd');
    if v_qtd < 1 or v_qtd > 20 then return jsonb_build_object('erro', 'Quantidade inválida.'); end if;
    select * into pr from public.produtos where id = public._inteiro(i ->> 'id') and ativo;
    if not found then
      return jsonb_build_object('erro', 'Um dos itens não está mais disponível. Atualize o carrinho.');
    end if;
    linhas := linhas || jsonb_build_array(jsonb_build_object('id', pr.id, 'nome', pr.nome, 'preco', pr.preco, 'qtd', v_qtd));
  end loop;

  return jsonb_build_object('ok', true, 'id', public._inserir_pedido(jsonb_build_object(
    'usuario_id', v_uid, 'origem', 'site', 'tipo', v_tipo,
    'endereco', case when v_tipo = 'entrega' then left(v_end, 255) end,
    'pagamento', v_pag, 'observacoes', nullif(left(v_obs, 255), '')
  ), linhas));
end $$;

-- Pedido cadastrado pelo administrador (antes: admin/cadastrar.php)
create or replace function public.pedido_manual(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nome text := btrim(coalesce(p ->> 'nome', ''));
  v_tel text := regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g');
  v_tipo text := btrim(coalesce(p ->> 'tipo', ''));
  v_end text := btrim(coalesce(p ->> 'endereco', ''));
  v_pag text := btrim(coalesce(p ->> 'pagamento', ''));
  v_obs text := btrim(coalesce(p ->> 'observacoes', ''));
  erros text[] := '{}';
  linhas jsonb := '[]'::jsonb;
  pr public.produtos;
  v_q integer;
  v_usuario uuid;
begin
  if not public.e_admin() then
    return jsonb_build_object('erros', jsonb_build_array('Acesso restrito à equipe da Costa D''Oro.'));
  end if;
  if char_length(v_nome) < 2 then erros := array_append(erros, 'Informe o nome do cliente.'); end if;
  if v_tel <> '' and v_tel !~ '^\d{10,11}$' then
    erros := array_append(erros, 'O telefone precisa ter DDD, por exemplo (54) 99999-9999. Se o cliente não tiver, deixe em branco.');
  end if;
  if v_tipo not in ('entrega', 'retirada') then erros := array_append(erros, 'Escolha entrega ou retirada.'); end if;
  if v_tipo = 'entrega' and not public.entrega_ativa() then erros := array_append(erros, 'No momento só temos retirada na loja.'); end if;
  if v_pag not in ('pix', 'cartao', 'dinheiro') then erros := array_append(erros, 'Escolha a forma de pagamento.'); end if;
  if v_tipo = 'entrega' and char_length(v_end) < 8 then erros := array_append(erros, 'Informe o endereço completo para a entrega.'); end if;

  -- Os preços vêm do banco, nunca do formulário.
  for pr in select * from public.produtos where ativo order by id loop
    v_q := least(public._inteiro(p -> 'qtd' ->> pr.id::text), 20);
    if v_q > 0 then
      linhas := linhas || jsonb_build_array(jsonb_build_object('id', pr.id, 'nome', pr.nome, 'preco', pr.preco, 'qtd', v_q));
    end if;
  end loop;
  if jsonb_array_length(linhas) = 0 then erros := array_append(erros, 'Escolha pelo menos uma pizza.'); end if;

  if array_length(erros, 1) > 0 then return jsonb_build_object('erros', to_jsonb(erros)); end if;

  -- Se o cliente já tem conta no site, o pedido também aparece em "Meus pedidos" dele.
  if v_tel <> '' then select id into v_usuario from public.usuarios where telefone = v_tel; end if;

  return jsonb_build_object('ok', true, 'id', public._inserir_pedido(jsonb_build_object(
    'usuario_id', v_usuario, 'cliente_nome', left(v_nome, 120), 'cliente_telefone', nullif(v_tel, ''),
    'origem', 'manual', 'tipo', v_tipo,
    'endereco', case when v_tipo = 'entrega' then left(v_end, 255) end,
    'pagamento', v_pag, 'observacoes', nullif(left(v_obs, 255), '')
  ), linhas));
end $$;

-- Últimos 30 pedidos do cliente logado (antes: meus-pedidos.php)
create or replace function public.meus_pedidos()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public._pedido_json(p) order by p.id desc), '[]'::jsonb)
    from (select * from public.pedidos where usuario_id = auth.uid() order by id desc limit 30) p;
$$;

-- Painel da cozinha (antes: admin/pedidos.php)
create or replace function public.painel(filtro text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_f text := case when filtro in ('ativos', 'entregue', 'cancelado', 'todos') then filtro else 'ativos' end;
  v_lista jsonb;
begin
  if not public.e_admin() then return jsonb_build_object('erro', 'Acesso restrito à equipe da Costa D''Oro.'); end if;
  -- Em andamento: os mais ANTIGOS primeiro. Entregues, cancelados e todos: os mais recentes primeiro.
  select coalesce(jsonb_agg(public._pedido_json(p) order by
           case when v_f = 'ativos' then p.criado_em end asc, case when v_f = 'ativos' then p.id end asc,
           case when v_f <> 'ativos' then p.criado_em end desc, case when v_f <> 'ativos' then p.id end desc), '[]'::jsonb)
    into v_lista
    from (select * from public.pedidos x
           where case v_f
                   when 'ativos' then x.status in ('novo', 'preparo', 'pronto', 'saiu')
                   when 'entregue' then x.status = 'entregue'
                   when 'cancelado' then x.status = 'cancelado'
                   else true end
           order by case when v_f = 'ativos' then x.criado_em end asc, case when v_f = 'ativos' then x.id end asc,
                    case when v_f <> 'ativos' then x.criado_em end desc, case when v_f <> 'ativos' then x.id end desc
           limit 100) p;
  return jsonb_build_object(
    'contagens', jsonb_build_object(
      'ativos', (select count(*) from public.pedidos where status in ('novo', 'preparo', 'pronto', 'saiu')),
      'entregue', (select count(*) from public.pedidos where status = 'entregue'),
      'cancelado', (select count(*) from public.pedidos where status = 'cancelado'),
      'todos', (select count(*) from public.pedidos)),
    'pedidos', v_lista);
end $$;

-- Avançar ou cancelar um pedido
create or replace function public.mudar_status(p_id integer, p_acao text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v public.pedidos;
  v_novo text;
begin
  if not public.e_admin() then return jsonb_build_object('erro', 'Acesso restrito à equipe da Costa D''Oro.'); end if;
  select * into v from public.pedidos where id = p_id for update;
  if not found then return jsonb_build_object('ok', true); end if;
  if p_acao = 'avancar' then
    v_novo := case v.status
                when 'novo' then 'preparo'
                when 'preparo' then 'pronto'
                when 'pronto' then case when v.tipo = 'entrega' then 'saiu' else 'entregue' end
                when 'saiu' then 'entregue'
              end;
  elsif p_acao = 'cancelar' and v.status not in ('entregue', 'cancelado') then
    v_novo := 'cancelado';
  end if;
  if v_novo is not null then update public.pedidos set status = v_novo where id = p_id; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Um pedido para a comanda de impressão (antes: admin/imprimir.php)
create or replace function public.pedido_ver(p_id integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v public.pedidos;
begin
  if not public.e_admin() then return null; end if;
  select * into v from public.pedidos where id = p_id;
  if not found then return null; end if;
  return public._pedido_json(v);
end $$;

-- ===================== Permissões das funções =====================
-- Internas: ninguém de fora pode chamar
revoke all on function public.criar_perfil() from public, anon, authenticated;
revoke all on function public._pedido_json(public.pedidos) from public, anon, authenticated;
revoke all on function public._inserir_pedido(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public._inteiro(text) from public, anon, authenticated;
revoke all on function public.entrega_ativa() from public, anon, authenticated;
-- Do site: só para quem entrou na conta
revoke all on function public.e_admin() from public, anon;
revoke all on function public.eu() from public, anon;
revoke all on function public.fazer_pedido(jsonb) from public, anon;
revoke all on function public.pedido_manual(jsonb) from public, anon;
revoke all on function public.meus_pedidos() from public, anon;
revoke all on function public.painel(text) from public, anon;
revoke all on function public.mudar_status(integer, text) from public, anon;
revoke all on function public.pedido_ver(integer) from public, anon;
grant execute on function public.e_admin(), public.eu(), public.fazer_pedido(jsonb), public.pedido_manual(jsonb),
  public.meus_pedidos(), public.painel(text), public.mudar_status(integer, text), public.pedido_ver(integer) to authenticated;
