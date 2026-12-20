# Costa D'Oro • Pizzaria (versão HTML)

Site da pizzaria com cardápio, carrinho, conta de cliente, "Meus pedidos", painel da cozinha,
cadastro manual de pedidos e comanda para impressão. Todas as páginas são HTML com JavaScript.
Os dados podem ficar no **Supabase** (banco online, funciona no GitHub Pages), no **MySQL** (XAMPP) ou no **próprio navegador**.

## Dados da loja (retirada, Pix e entrega)

No começo de `assets/js/db.js`:

```js
const ENDERECO_RETIRADA = 'Avenida Antônio José Barlete, 10 - Santo Antônio'; // rodapé, carrinho, Meus pedidos, comanda
const CHAVE_PIX = '94661769020';   // aparece quando o cliente escolhe Pix
const ENTREGA_ATIVA = false;       // false = só retirada na loja
```

Por enquanto **só existe retirada na loja**. O servidor também recusa pedidos de entrega:
no Supabase, pela função `entrega_ativa()` do `supabase.sql`; no MySQL, por `ENTREGA_ATIVA` em `api/api.php`.
Para voltar a oferecer entrega, troque nos três lugares (`db.js`, `supabase.sql` e, se usar MySQL, `api/config.php`)
e rode o `supabase.sql` de novo.

## Páginas

| HTML | Antes (PHP) |
|---|---|
| `index.html` | `index.php` (cardápio e carrinho) |
| `login.html` / `cadastro.html` / `logout.html` | `login.php` / `cadastro.php` / `logout.php` |
| `meus-pedidos.html` | `meus-pedidos.php` |
| `admin-pedidos.html` | `admin/pedidos.php` (painel da cozinha) |
| `admin-cadastrar.html` | `admin/cadastrar.php` |
| `admin-imprimir.html?id=N` | `admin/imprimir.php?id=N` |
| `api/api.php` | lógica de `pedido.php` e dos formulários, agora em JSON |

## Como o modo é escolhido

Em `assets/js/db.js`, `MODO_CONFIG = 'auto'`:

1. **Supabase** (recomendado para o GitHub Pages), quando `SUPABASE_URL` e `SUPABASE_CHAVE` estão preenchidos.
   O banco fica online e todos os aparelhos veem os mesmos pedidos.
2. **Local**, no GitHub Pages (`*.github.io`) ou abrindo o arquivo direto do disco, se o Supabase não estiver configurado.
   Os dados ficam só no navegador.
3. **MySQL**, em qualquer outro endereço (ex.: `http://localhost/costadoro/` no XAMPP), pela API em `api/api.php`.

Também dá para fixar `'supabase'`, `'mysql'` ou `'local'`.

## Banco online com Supabase (para o GitHub Pages)

1. Crie uma conta grátis em https://supabase.com e clique em **New project**. Anote a senha do banco.
2. No projeto, abra **SQL Editor → New query**, cole todo o conteúdo de `supabase.sql` e clique em **Run**.
   Isso cria as tabelas, o cardápio, a segurança e as funções. Pode rodar de novo sem perder dados.
3. Abra **Authentication → Sign In / Providers → Email** e **desligue "Confirm email"**.
   O cliente entra com telefone e senha e não recebe e-mail. Deixe "Allow new users to sign up" ligado.
4. Abra **Project Settings → API** (ou o botão **Connect**) e copie:
   - **Project URL**, por exemplo `https://abcdefghijk.supabase.co`;
   - a chave pública **anon** / **publishable**. **Nunca** use a chave `service_role` / `secret` no site.
5. Em `assets/js/db.js`, preencha:
   ```js
   const SUPABASE_URL = CFG.SUPABASE_URL || 'https://abcdefghijk.supabase.co';
   const SUPABASE_CHAVE = CFG.SUPABASE_CHAVE || 'sua-chave-publica-aqui';
   ```
6. Envie para o GitHub. Pronto: o site no Pages passa a usar o Supabase.

**Administrador:** crie a conta pelo site com o telefone (54) 99987-2017. Para liberar outros telefones,
rode no SQL Editor: `insert into public.admin_telefones values ('54999998888');`
(ou marque `is_admin = true` na tabela `usuarios`).

**Observações**
- A chave pública pode ficar no site: a segurança está no banco. Sem login, só o cardápio é lido.
  O cliente só vê os próprios pedidos. Só o admin vê o painel, muda status e imprime.
  Os preços sempre vêm do cardápio no banco.
- Por baixo, cada conta usa um e-mail interno `<telefone>@costadoro.app`. Se o Supabase recusar esse e-mail,
  troque `EMAIL_DOMINIO` no `db.js` (antes de existirem contas).
- Crie as contas pelo site. Contas criadas direto no painel do Supabase não têm nome e telefone e são recusadas.
- No plano grátis, o Supabase pausa o projeto depois de cerca de uma semana sem uso. Basta reativá-lo no painel.

## Rodar com MySQL (XAMPP)

1. Copie a pasta para `C:\xampp\htdocs\costadoro`.
2. Ligue o **Apache** e o **MySQL** no XAMPP.
3. No phpMyAdmin, aba **Importar**, envie o arquivo `database.sql`.
4. Se o seu MySQL tiver usuário ou senha diferentes, ajuste `api/config.php`.
5. Abra `http://localhost/costadoro/`.

Os bancos criados pela versão PHP funcionam sem mudanças (as tabelas são as mesmas).

## Publicar no GitHub Pages

1. Envie todos os arquivos para a raiz do repositório (branch `main`).
2. No GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   escolha `main` e a pasta `/ (root)` e salve.
3. Em alguns minutos o site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

O `_config.yml` impede que a pasta `api/` e os arquivos `.sql` sejam publicados no Pages.

Sem o Supabase configurado, o Pages usa o modo local: cada navegador guarda os próprios dados e os pedidos
não chegam à cozinha a partir de outro aparelho. **Configure o Supabase** (seção acima) para ter um banco de verdade.

## Administrador (equipe da cozinha)

Crie uma conta com um telefone da lista `ADMIN_TELEFONES` e ela entra como administradora.
Por padrão, a lista tem o telefone da loja, `(54) 99987-2017`.

- Modo MySQL: a lista fica em `api/config.php`. Marcar `is_admin = 1` na tabela `usuarios` também continua valendo.
- Modo Supabase: tabela `admin_telefones` (veja acima).
- Modo local: a lista fica em `assets/js/db.js`.
