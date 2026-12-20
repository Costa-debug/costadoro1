/* Costa D'Oro • Dados e funções comuns (substitui config.php e includes/auth.php)
 *
 * Três modos de guardar os dados (escolhido sozinho em MODO_CONFIG = 'auto', logo abaixo):
 *   'supabase' → banco online no Supabase, direto do navegador. Funciona no GitHub Pages e todos os
 *                aparelhos veem os mesmos pedidos. Preencha SUPABASE_URL e SUPABASE_CHAVE abaixo
 *                e rode o arquivo supabase.sql no SQL Editor do Supabase.
 *   'mysql'    → banco MySQL do XAMPP através da API em api/api.php (http://localhost/costadoro/).
 *   'local'    → guarda tudo no próprio navegador (localStorage). Cada navegador tem os seus dados.
 */
(function () {
  'use strict';

  /* ===== Configuração ===== */
  const CFG = window.CD_CONFIG || {}; // (opcional) permite trocar a configuração sem editar este arquivo

  // Supabase: no painel do projeto, menu "Project Settings → API" (ou botão "Connect"):
  //   SUPABASE_URL   = Project URL, por exemplo 'https://abcdefghijk.supabase.co'
  //   SUPABASE_CHAVE = chave pública "anon" / "publishable" (NUNCA a "service_role" / "secret")
  const SUPABASE_URL = CFG.SUPABASE_URL || 'https://heftfgyoernonshnlbir.supabase.co';
  const SUPABASE_CHAVE = CFG.SUPABASE_CHAVE || 'sb_publishable_chSDbsKxJaLD1dcpxpuHPQ_klmD_6st';
  // As contas usam telefone + senha. Por baixo, o Supabase guarda um e-mail interno: <telefone>@<este domínio>.
  const EMAIL_DOMINIO = CFG.EMAIL_DOMINIO || 'costadoro.app';
  const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';

  // 'auto' = Supabase se estiver configurado; senão GitHub Pages / arquivo do disco → 'local'; outro servidor → 'mysql'.
  // Também pode fixar 'supabase', 'mysql' ou 'local'.
  const MODO_CONFIG = CFG.MODO || 'auto';
  const MODO = MODO_CONFIG !== 'auto' ? MODO_CONFIG
    : (SUPABASE_URL && SUPABASE_CHAVE) ? 'supabase'
    : (location.protocol === 'file:' || /\.github\.io$/i.test(location.hostname)) ? 'local' : 'mysql';
  const API_URL = 'api/api.php';      // caminho da API do modo mysql (relativo às páginas)

  // Somente no modo 'local': telefones (só dígitos, com DDD) que entram como administrador.
  // No modo 'mysql' a lista fica em api/config.php; no 'supabase', na tabela admin_telefones.
  const ADMIN_TELEFONES = ['54999872017'];

  // Dados da loja: mude aqui e vale para o site inteiro.
  //   ENTREGA_ATIVA = false → só retirada na loja. Para voltar a oferecer entrega, troque por true
  //   (no modo Supabase, troque também a função entrega_ativa() no supabase.sql; no modo MySQL, veja api/api.php).
  const ENDERECO_RETIRADA = 'Avenida Antônio José Barlete, 10 - Santo Antônio';
  const CHAVE_PIX = '94661769020';
  const ENTREGA_ATIVA = false;

  const CHAVE_DB = 'costadoro_db';
  const CHAVE_SESSAO = 'costadoro_sessao';

  const STATUS_ROTULOS = {
    novo: 'Pedido recebido', preparo: 'Em preparo', pronto: 'Pronto',
    saiu: 'Saiu para entrega', entregue: 'Entregue', cancelado: 'Cancelado',
  };
  const PAGAMENTO_ROTULOS = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' };
  const FILTROS = {
    ativos: ['Em andamento', function (p) { return ['novo', 'preparo', 'pronto', 'saiu'].indexOf(p.status) !== -1; }],
    entregue: ['Entregues', function (p) { return p.status === 'entregue'; }],
    cancelado: ['Cancelados', function (p) { return p.status === 'cancelado'; }],
    todos: ['Todos', function () { return true; }],
  };

  /* ===== Utilitários (e, moeda, so_digitos, formatar_telefone) ===== */
  function e(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }
  function moeda(v) {
    const partes = (Number(v) || 0).toFixed(2).split('.');
    return 'R$ ' + partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + partes[1];
  }
  function soDigitos(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  function formatarTelefone(d) {
    if (d.length === 11) return '(' + d.substr(0, 2) + ') ' + d.substr(2, 5) + '-' + d.substr(7);
    if (d.length === 10) return '(' + d.substr(0, 2) + ') ' + d.substr(2, 4) + '-' + d.substr(6);
    return d;
  }
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  // 'd/m/Y às H:i' (completo) ou 'd/m H:i' (curto). Aceita ISO ou 'AAAA-MM-DD HH:MM:SS' do MySQL.
  function data(valor, curto) {
    const s = String(valor || '');
    const d = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s) ? new Date(s.replace(' ', 'T')) : new Date(s);
    const dm = dois(d.getDate()) + '/' + dois(d.getMonth() + 1);
    const hm = dois(d.getHours()) + ':' + dois(d.getMinutes());
    return curto ? dm + ' ' + hm : dm + '/' + d.getFullYear() + ' às ' + hm;
  }
  function param(nome) { return new URLSearchParams(location.search).get(nome); }
  function tamanho(s) { return Array.from(String(s)).length; }        // mb_strlen
  function corta(s, n) { return Array.from(String(s)).slice(0, n).join(''); } // mb_substr

  /* ===== Validações (as mesmas do PHP; no modo mysql a API valida de novo) ===== */
  function validarCadastro(v) {
    const erros = {};
    const tel = soDigitos(v.telefone);
    if (tamanho(v.nome.trim()) < 2) erros.nome = 'Informe seu nome.';
    if (tamanho(v.sobrenome.trim()) < 2) erros.sobrenome = 'Informe seu sobrenome.';
    if (!/^\d{10,11}$/.test(tel)) erros.telefone = 'Informe o telefone com DDD, por exemplo (51) 99999-9999.';
    if (v.senha.length < 6) erros.senha = 'A senha precisa ter pelo menos 6 caracteres.';
    else if (v.senha !== v.confirmar) erros.confirmar = 'As senhas não são iguais.';
    return erros;
  }
  // Pedido cadastrado pelo admin. Retorna { erros: [...], linhas: [[produto, qtd]], tel }
  function validarManual(v, qtds, produtos) {
    const erros = [];
    const tel = soDigitos(v.telefone);
    if (tamanho(v.nome) < 2) erros.push('Informe o nome do cliente.');
    if (tel !== '' && !/^\d{10,11}$/.test(tel)) erros.push('O telefone precisa ter DDD, por exemplo (54) 99999-9999. Se o cliente não tiver, deixe em branco.');
    if (['entrega', 'retirada'].indexOf(v.tipo) === -1) erros.push('Escolha entrega ou retirada.');
    if (v.tipo === 'entrega' && !ENTREGA_ATIVA) erros.push('No momento só temos retirada na loja.');
    if (['pix', 'cartao', 'dinheiro'].indexOf(v.pagamento) === -1) erros.push('Escolha a forma de pagamento.');
    if (v.tipo === 'entrega' && tamanho(v.endereco) < 8) erros.push('Informe o endereço completo para a entrega.');
    const linhas = [];
    produtos.forEach(function (p) {
      let q = parseInt(qtds[p.id], 10) || 0;
      if (q > 20) q = 20;
      if (q > 0) linhas.push([p, q]);
    });
    if (!linhas.length) erros.push('Escolha pelo menos uma pizza.');
    return { erros: erros, linhas: linhas, tel: tel };
  }
  function validarPedidoSite(d, produtos) {
    const tipo = d.tipo || '', pagamento = d.pagamento || '';
    const endereco = String(d.endereco || '').trim();
    const itens = d.itens || [];
    if (['entrega', 'retirada'].indexOf(tipo) === -1) return { erro: 'Escolha entrega ou retirada.' };
    if (tipo === 'entrega' && !ENTREGA_ATIVA) return { erro: 'No momento só temos retirada na loja.' };
    if (['pix', 'cartao', 'dinheiro'].indexOf(pagamento) === -1) return { erro: 'Escolha a forma de pagamento.' };
    if (tipo === 'entrega' && tamanho(endereco) < 8) return { erro: 'Informe o endereço completo para a entrega.' };
    if (!Array.isArray(itens) || !itens.length) return { erro: 'Seu carrinho está vazio.' };
    const linhas = [];
    for (let k = 0; k < itens.length; k++) {
      const id = parseInt(itens[k].id, 10) || 0, qtd = parseInt(itens[k].qtd, 10) || 0;
      if (qtd < 1 || qtd > 20) return { erro: 'Quantidade inválida.' };
      const p = produtos.find(function (x) { return x.id === id; });
      if (!p) return { erro: 'Um dos itens não está mais disponível. Atualize o carrinho.' };
      linhas.push([p, qtd]);
    }
    return { linhas: linhas };
  }

  // Só aceita páginas internas do próprio site (sem protocolo, sem "//", sem "..").
  function destinoSeguro(url, padrao) {
    return (typeof url === 'string' && /^[a-z0-9\-]+\.html([?#][^\s]*)?$/i.test(url)) ? url : padrao;
  }

  /* ===== Senha (equivale a password_hash / password_verify) =====
     PBKDF2-SHA256 em JavaScript puro, com sal aleatório: funciona também abrindo os arquivos direto do disco. */
  function sha256(bytes) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const len = bytes.length;
    const total = ((len + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(total);
    m.set(bytes); m[len] = 0x80;
    const bits = len * 8;
    m[total - 4] = (bits >>> 24) & 255; m[total - 3] = (bits >>> 16) & 255; m[total - 2] = (bits >>> 8) & 255; m[total - 1] = bits & 255;
    m[total - 5] = Math.floor(bits / 0x100000000) & 255;
    const w = new Uint32Array(64);
    for (let o = 0; o < total; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = (m[o + i * 4] << 24) | (m[o + i * 4 + 1] << 16) | (m[o + i * 4 + 2] << 8) | m[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const a = w[i - 15], b = w[i - 2];
        const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
        const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, f, g, h, k] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((f >>> 6) | (f << 26)) ^ ((f >>> 11) | (f << 21)) ^ ((f >>> 25) | (f << 7));
        const ch = (f & g) ^ (~f & h);
        const t1 = (k + S1 + ch + K[i] + w[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) | 0;
        k = h; h = g; g = f; f = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + f) | 0; H[5] = (H[5] + g) | 0; H[6] = (H[6] + h) | 0; H[7] = (H[7] + k) | 0;
    }
    const out = new Uint8Array(32);
    H.forEach(function (v, i) { out[i * 4] = v >>> 24; out[i * 4 + 1] = (v >>> 16) & 255; out[i * 4 + 2] = (v >>> 8) & 255; out[i * 4 + 3] = v & 255; });
    return out;
  }
  function concat(a, b) { const r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; }
  function hmac(chave, msg) {
    if (chave.length > 64) chave = sha256(chave);
    const k = new Uint8Array(64); k.set(chave);
    const ipad = k.map(function (x) { return x ^ 0x36; }), opad = k.map(function (x) { return x ^ 0x5c; });
    return sha256(concat(opad, sha256(concat(ipad, msg))));
  }
  function pbkdf2(senha, sal, iter) {
    let u = hmac(senha, concat(sal, new Uint8Array([0, 0, 0, 1])));
    const r = u.slice();
    for (let i = 1; i < iter; i++) { u = hmac(senha, u); for (let j = 0; j < 32; j++) r[j] ^= u[j]; }
    return r;
  }
  const hex = function (b) { return Array.from(b, function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join(''); };
  const deHex = function (s) { return new Uint8Array((s.match(/../g) || []).map(function (x) { return parseInt(x, 16); })); };
  const utf8 = function (s) { return new TextEncoder().encode(s); };
  const ITERACOES = 3000;

  function senhaHash(senha) {
    const sal = new Uint8Array(16);
    (window.crypto || window.msCrypto).getRandomValues(sal);
    return 'pbkdf2$' + ITERACOES + '$' + hex(sal) + '$' + hex(pbkdf2(utf8(senha), sal, ITERACOES));
  }
  function senhaConfere(senha, guardado) {
    const p = String(guardado || '').split('$');
    if (p.length !== 4 || p[0] !== 'pbkdf2') return false;
    const calc = hex(pbkdf2(utf8(senha), deHex(p[2]), parseInt(p[1], 10)));
    let dif = calc.length ^ p[3].length; // comparação em tempo constante (hash_equals)
    for (let i = 0; i < Math.min(calc.length, p[3].length); i++) dif |= calc.charCodeAt(i) ^ p[3].charCodeAt(i);
    return dif === 0;
  }

  /* =====================================================================
     MODO LOCAL: banco no navegador (localStorage), com as mesmas tabelas do database.sql
     ===================================================================== */
  const PRODUTOS_INICIAIS = [
    ['Frango e Bacon', 'Frango, bacon, queijo muzzarella, requeijão cremoso, cheddar e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 'frango-bacon.jpg'],
    ['Lombo', 'Lombo fatiado, queijo muzzarella, requeijão cremoso, barbecue e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 'lombo.jpg'],
    ['Quatro Queijos', 'Queijo muzzarella, requeijão cremoso, cheddar e gorgonzola, com orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 'quatro-queijos.jpg'],
    ['Calabresa', 'Calabresa fatiada, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 'calabresa.jpg'],
    ['Pepperoni', 'Pepperoni, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 'pepperoni.jpg'],
    ['Salaminho', 'Salaminho, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 'salaminho.jpg'],
    ['Presunto e Queijo', 'Presunto, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.', 'presunto-queijo.jpg'],
  ].map(function (p, i) {
    return { id: i + 1, categoria: 'pizza', nome: p[0], descricao: p[1], preco: 30.00, imagem: p[2], ativo: 1 };
  });

  function bancoVazio() {
    return { versao: 1, usuarios: [], produtos: PRODUTOS_INICIAIS.slice(), pedidos: [], pedido_itens: [] };
  }
  function ler() {
    let db = null;
    try { db = JSON.parse(localStorage.getItem(CHAVE_DB)); } catch (x) { db = null; }
    if (!db || typeof db !== 'object') db = bancoVazio();
    // garantir_banco_atualizado: cria o que faltar sem apagar nada
    ['usuarios', 'pedidos', 'pedido_itens'].forEach(function (t) { if (!Array.isArray(db[t])) db[t] = []; });
    if (!Array.isArray(db.produtos) || !db.produtos.length) db.produtos = PRODUTOS_INICIAIS.slice();
    db.pedidos.forEach(function (p) {
      if (p.usuario_id === undefined) p.usuario_id = null;
      if (p.cliente_nome === undefined) p.cliente_nome = null;
      if (p.cliente_telefone === undefined) p.cliente_telefone = null;
      if (!p.origem) p.origem = 'site';
    });
    return db;
  }
  function gravar(db) { localStorage.setItem(CHAVE_DB, JSON.stringify(db)); }
  // ajustar_numeracao_pedidos(): o próximo número continua do maior que existe
  function proximoId(lista) { return lista.reduce(function (m, x) { return Math.max(m, x.id); }, 0) + 1; }

  function usuarioLocal() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(CHAVE_SESSAO)); } catch (x) { s = null; }
    if (!s || !s.id) return null;
    const u = ler().usuarios.find(function (x) { return x.id === s.id; });
    if (!u) return null;
    return { id: u.id, nome: u.nome, admin: !!u.is_admin || ADMIN_TELEFONES.indexOf(u.telefone) !== -1 };
  }
  function entrarLocal(id) { localStorage.setItem(CHAVE_SESSAO, JSON.stringify({ id: id })); }
  function produtosLocal() {
    return ler().produtos.filter(function (p) { return p.ativo; }).sort(function (a, b) { return a.id - b.id; });
  }
  function inserirPedidoLocal(dados, linhas) {
    const db = ler();
    const id = proximoId(db.pedidos);
    let total = 0;
    linhas.forEach(function (l) { total += l[0].preco * l[1]; });
    db.pedidos.push({
      id: id, usuario_id: dados.usuario_id == null ? null : dados.usuario_id,
      cliente_nome: dados.cliente_nome || null, cliente_telefone: dados.cliente_telefone || null,
      origem: dados.origem || 'site', tipo: dados.tipo, endereco: dados.endereco || null,
      pagamento: dados.pagamento, observacoes: dados.observacoes || null,
      total: Math.round(total * 100) / 100, status: 'novo', criado_em: new Date().toISOString(),
    });
    let itId = proximoId(db.pedido_itens);
    linhas.forEach(function (l) {
      db.pedido_itens.push({ id: itId++, pedido_id: id, produto_id: l[0].id, nome: l[0].nome, preco: l[0].preco, quantidade: l[1] });
    });
    gravar(db); // tudo de uma vez: equivale à transação do PHP
    return id;
  }
  // COALESCE / LEFT JOIN: nome e telefone do cliente
  function comCliente(p, db) {
    const u = p.usuario_id != null ? db.usuarios.find(function (x) { return x.id === p.usuario_id; }) : null;
    return Object.assign({}, p, {
      cli_nome: p.cliente_nome ? p.cliente_nome : (u ? u.nome + ' ' + u.sobrenome : ''),
      cli_tel: p.cliente_telefone ? p.cliente_telefone : (u ? u.telefone : ''),
      itens: db.pedido_itens.filter(function (i) { return i.pedido_id === p.id; }).sort(function (a, b) { return a.id - b.id; }),
    });
  }

  const Local = {
    eu: function () { return usuarioLocal(); },
    entrar: function (telefone, senha) {
      const tel = soDigitos(telefone);
      const u = ler().usuarios.find(function (x) { return x.telefone === tel; });
      if (u && senhaConfere(senha, u.senha_hash)) { entrarLocal(u.id); return { usuario: usuarioLocal() }; }
      return { erro: 'Telefone ou senha incorretos. Confira os dados e tente de novo.' };
    },
    cadastrar: function (v) {
      const erros = validarCadastro(v);
      if (Object.keys(erros).length) return { erros: erros };
      const db = ler();
      const tel = soDigitos(v.telefone);
      if (db.usuarios.some(function (u) { return u.telefone === tel; })) {
        return { erros: { telefone: 'Este telefone já tem cadastro. Use "Entrar".' } };
      }
      const u = {
        id: proximoId(db.usuarios), nome: v.nome.trim(), sobrenome: v.sobrenome.trim(), telefone: tel,
        senha_hash: senhaHash(v.senha), is_admin: 0, criado_em: new Date().toISOString(),
      };
      db.usuarios.push(u);
      gravar(db);
      entrarLocal(u.id);
      return { ok: true };
    },
    sair: function () { localStorage.removeItem(CHAVE_SESSAO); return { ok: true }; },
    produtos: function () { return produtosLocal(); },
    pedido: function (d) {
      const u = usuarioLocal();
      if (!u) return { erro: 'Entre na sua conta para enviar o pedido.' };
      const r = validarPedidoSite(d, produtosLocal());
      if (r.erro) return r;
      const tipo = d.tipo, endereco = String(d.endereco || '').trim(), obs = String(d.observacoes || '').trim();
      const id = inserirPedidoLocal({
        usuario_id: u.id, origem: 'site', tipo: tipo,
        endereco: tipo === 'entrega' ? corta(endereco, 255) : null,
        pagamento: d.pagamento, observacoes: corta(obs, 255) || null,
      }, r.linhas);
      return { ok: true, id: id };
    },
    pedidoManual: function (v, qtds) {
      const r = validarManual(v, qtds, produtosLocal());
      if (r.erros.length) return { erros: r.erros };
      // Se o cliente já tem conta no site, o pedido também aparece em "Meus pedidos" dele.
      let usuarioId = null;
      if (r.tel !== '') {
        const achou = ler().usuarios.find(function (u) { return u.telefone === r.tel; });
        if (achou) usuarioId = achou.id;
      }
      const id = inserirPedidoLocal({
        usuario_id: usuarioId, cliente_nome: corta(v.nome, 120), cliente_telefone: r.tel !== '' ? r.tel : null,
        origem: 'manual', tipo: v.tipo, endereco: v.tipo === 'entrega' ? corta(v.endereco, 255) : null,
        pagamento: v.pagamento, observacoes: v.observacoes !== '' ? corta(v.observacoes, 255) : null,
      }, r.linhas);
      return { ok: true, id: id };
    },
    meusPedidos: function () {
      const u = usuarioLocal();
      if (!u) return [];
      const db = ler();
      return db.pedidos.filter(function (p) { return p.usuario_id === u.id; })
        .sort(function (a, b) { return b.id - a.id; }).slice(0, 30)
        .map(function (p) { return comCliente(p, db); });
    },
    painel: function (filtro) {
      const db = ler();
      const contagens = {};
      Object.keys(FILTROS).forEach(function (k) { contagens[k] = db.pedidos.filter(FILTROS[k][1]).length; });
      // Em andamento: os mais ANTIGOS primeiro. Entregues, cancelados e todos: os mais recentes primeiro.
      const dir = filtro === 'ativos' ? 1 : -1;
      const pedidos = db.pedidos.filter(FILTROS[filtro][1]).sort(function (a, b) {
        const t = new Date(a.criado_em) - new Date(b.criado_em);
        return dir * (t !== 0 ? t : a.id - b.id);
      }).slice(0, 100).map(function (p) { return comCliente(p, db); });
      return { contagens: contagens, pedidos: pedidos };
    },
    status: function (id, acao) {
      const db = ler();
      const p = db.pedidos.find(function (x) { return x.id === id; });
      if (!p) return { ok: true };
      let novo = null;
      const n = proximo(p.status, p.tipo);
      if (acao === 'avancar' && n) novo = n[0];
      if (acao === 'cancelar' && ['entregue', 'cancelado'].indexOf(p.status) === -1) novo = 'cancelado';
      if (novo) { p.status = novo; gravar(db); }
      return { ok: true };
    },
    pedidoPorId: function (id) {
      const db = ler();
      const p = db.pedidos.find(function (x) { return x.id === id; });
      return p ? comCliente(p, db) : null;
    },
  };

  /* =====================================================================
     MODO MYSQL: chama a API PHP (api/api.php), que fala com o MySQL
     ===================================================================== */
  let csrf = '';
  const ERRO_CONEXAO = 'Sem conexão com o servidor. Verifique se o XAMPP (Apache e MySQL) está ligado e tente de novo.';

  async function api(acao, dados, metodo) {
    const post = metodo !== 'GET';
    if (post && !csrf) await api('eu', null, 'GET'); // pega o token antes do primeiro envio
    let url = API_URL + '?acao=' + encodeURIComponent(acao);
    if (!post && dados) Object.keys(dados).forEach(function (k) { url += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(dados[k]); });
    let resp, json;
    try {
      resp = await fetch(url, {
        method: post ? 'POST' : 'GET',
        credentials: 'same-origin',
        headers: post ? { 'Content-Type': 'application/json', 'X-CSRF': csrf } : {},
        body: post ? JSON.stringify(dados || {}) : undefined,
      });
      json = await resp.json();
    } catch (x) {
      throw new Error(ERRO_CONEXAO);
    }
    if (json && json.csrf) csrf = json.csrf;
    if (resp.status >= 500 && json && json.erro) throw new Error(json.erro);
    return json;
  }

  const Mysql = {
    eu: async function () { const r = await api('eu', null, 'GET'); return r.usuario || null; },
    entrar: function (telefone, senha) { return api('entrar', { telefone: telefone, senha: senha }); },
    cadastrar: function (v) { return api('cadastrar', v); },
    sair: function () { return api('sair', {}); },
    produtos: async function () { return (await api('produtos', null, 'GET')).produtos || []; },
    pedido: function (d) { return api('pedido', d); },
    pedidoManual: function (v, qtds) { return api('pedido_manual', Object.assign({}, v, { qtd: qtds })); },
    meusPedidos: async function () { return (await api('meus_pedidos', null, 'GET')).pedidos || []; },
    painel: function (filtro) { return api('painel', { filtro: filtro }, 'GET'); },
    status: function (id, acao) { return api('status', { id: id, acao: acao }); },
    pedidoPorId: async function (id) { return (await api('pedido_ver', { id: id }, 'GET')).pedido || null; },
  };


  /* =====================================================================
     MODO SUPABASE: banco online, acessado direto do navegador.
     As regras (preços, quem é admin, etc.) ficam nas funções do supabase.sql.
     ===================================================================== */
  const ERRO_SUPABASE = 'Sem conexão com o banco de dados. Verifique a internet e tente de novo.';
  let clienteSb = null;

  function carregarSupabase() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise(function (ok, falha) {
      const s = document.createElement('script');
      s.src = SUPABASE_JS;
      s.onload = function () { ok(); };
      s.onerror = function () { falha(new Error(ERRO_SUPABASE)); };
      document.head.appendChild(s);
    });
  }
  async function sb() {
    if (!clienteSb) {
      await carregarSupabase();
      clienteSb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE);
    }
    return clienteSb;
  }
  function erroDeRede(err) {
    const m = String((err && (err.message || err.details)) || '');
    return !err || err.status === 0 || /fetch|network|load failed/i.test(m);
  }
  async function rpc(nome, args) {
    const c = await sb();
    let r;
    try { r = await c.rpc(nome, args || {}); } catch (x) { throw new Error(ERRO_SUPABASE); }
    if (r.error) {
      if (erroDeRede(r.error)) throw new Error(ERRO_SUPABASE);
      if (/does not exist|could not find the function/i.test(r.error.message || '')) {
        throw new Error('O banco do Supabase ainda não foi preparado: rode o arquivo supabase.sql no SQL Editor.');
      }
      throw new Error(r.error.message || ERRO_SUPABASE);
    }
    return r.data;
  }
  function emailDoTelefone(tel) { return soDigitos(tel) + '@' + EMAIL_DOMINIO; }

  const Supabase = {
    eu: async function () {
      const c = await sb();
      const s = await c.auth.getSession();
      if (!s.data || !s.data.session) return null;
      return (await rpc('eu')) || null;
    },
    entrar: async function (telefone, senha) {
      const c = await sb();
      const r = await c.auth.signInWithPassword({ email: emailDoTelefone(telefone), password: senha });
      if (r.error) {
        if (erroDeRede(r.error)) throw new Error(ERRO_SUPABASE);
        return { erro: 'Telefone ou senha incorretos. Confira os dados e tente de novo.' };
      }
      return { usuario: await rpc('eu') };
    },
    cadastrar: async function (v) {
      const erros = validarCadastro(v);
      if (Object.keys(erros).length) return { erros: erros };
      const c = await sb();
      const tel = soDigitos(v.telefone);
      const r = await c.auth.signUp({
        email: emailDoTelefone(tel), password: v.senha,
        options: { data: { nome: v.nome.trim(), sobrenome: v.sobrenome.trim(), telefone: tel } },
      });
      if (r.error) {
        const m = (r.error.code || '') + ' ' + (r.error.message || '');
        if (/already|exists|registered/i.test(m)) return { erros: { telefone: 'Este telefone já tem cadastro. Use "Entrar".' } };
        if (/password/i.test(m)) return { erros: { senha: 'A senha precisa ter pelo menos 6 caracteres.' } };
        if (erroDeRede(r.error)) throw new Error(ERRO_SUPABASE);
        return { erro: 'Não foi possível criar a conta: ' + (r.error.message || 'erro desconhecido') };
      }
      if (!r.data || !r.data.session) {
        // O Supabase devolve sem sessão quando a confirmação de e-mail está ligada
        // (e, nesse caso, também para telefone que já tem conta).
        return { erro: 'O Supabase está pedindo confirmação de e-mail. No painel, desligue "Confirm email" em Authentication → Sign In / Providers → Email.' };
      }
      return { ok: true };
    },
    sair: async function () { const c = await sb(); await c.auth.signOut(); return { ok: true }; },
    produtos: async function () {
      const c = await sb();
      let r;
      try {
        r = await c.from('produtos').select('id,categoria,nome,descricao,preco,imagem').eq('ativo', true).order('id');
      } catch (x) { throw new Error(ERRO_SUPABASE); }
      if (r.error) throw new Error(erroDeRede(r.error) ? ERRO_SUPABASE : 'O banco do Supabase ainda não foi preparado: rode o arquivo supabase.sql no SQL Editor.');
      return r.data.map(function (p) { return Object.assign({}, p, { preco: Number(p.preco) }); });
    },
    pedido: function (d) { return rpc('fazer_pedido', { p: d }); },
    pedidoManual: function (v, qtds) { return rpc('pedido_manual', { p: Object.assign({}, v, { qtd: qtds }) }); },
    meusPedidos: async function () { return (await rpc('meus_pedidos')) || []; },
    painel: function (filtro) { return rpc('painel', { filtro: filtro }); },
    status: function (id, acao) { return rpc('mudar_status', { p_id: id, p_acao: acao }); },
    pedidoPorId: function (id) { return rpc('pedido_ver', { p_id: id }); },
  };

  const B = MODO === 'supabase' ? Supabase : MODO === 'mysql' ? Mysql : Local;

  /* ===== Regras do painel ===== */
  function proximo(status, tipo) {
    switch (status) {
      case 'novo': return ['preparo', 'Iniciar preparo'];
      case 'preparo': return ['pronto', 'Marcar como pronto'];
      case 'pronto': return tipo === 'entrega' ? ['saiu', 'Saiu para entrega'] : ['entregue', 'Entregue ao cliente'];
      case 'saiu': return ['entregue', 'Marcar como entregue'];
    }
    return null;
  }

  /* ===== Sessão / acesso (exigir_login, exigir_admin) ===== */
  let cacheUsuario; // undefined = ainda não consultado
  async function usuario() {
    if (cacheUsuario === undefined) cacheUsuario = await B.eu();
    return cacheUsuario;
  }
  function paginaAtual() {
    return (location.pathname.split('/').pop() || 'index.html') + location.search + location.hash;
  }
  function mostrarErroFatal(msg) {
    const mostrar = function () {
      document.body.innerHTML = '<p style="padding:2rem;font:16px sans-serif;color:#fff;background:#14110B">' + e(msg) + ' <a style="color:#D4AF6A" href="index.html">Voltar ao cardápio</a></p>';
      document.documentElement.hidden = false;
    };
    if (document.body) mostrar(); else document.addEventListener('DOMContentLoaded', mostrar);
  }
  // Páginas protegidas começam com <html hidden>; só aparecem depois da verificação.
  async function exigirLogin() {
    let u;
    try { u = await usuario(); } catch (x) { mostrarErroFatal(x.message); return null; }
    if (!u) { location.replace('login.html?voltar=' + encodeURIComponent(paginaAtual())); return null; }
    return u;
  }
  async function exigirAdmin() {
    const u = await exigirLogin();
    if (!u) return null;
    if (!u.admin) {
      document.title = 'Acesso restrito • Costa D\'Oro';
      mostrarErroFatal('Acesso restrito à equipe da Costa D\'Oro.');
      return null;
    }
    return u;
  }
  function liberarPagina() { document.documentElement.hidden = false; }

  // Toda chamada devolve uma Promise (no modo local também), para as páginas funcionarem igual nos dois modos.
  function chamar(nome) {
    return function () {
      const args = arguments;
      return Promise.resolve().then(function () { return B[nome].apply(null, args); });
    };
  }

  window.CD = {
    ENDERECO_RETIRADA: ENDERECO_RETIRADA, CHAVE_PIX: CHAVE_PIX, ENTREGA_ATIVA: ENTREGA_ATIVA,
    MODO: MODO, STATUS_ROTULOS: STATUS_ROTULOS, PAGAMENTO_ROTULOS: PAGAMENTO_ROTULOS, FILTROS: FILTROS, CHAVE_DB: CHAVE_DB,
    e: e, moeda: moeda, soDigitos: soDigitos, formatarTelefone: formatarTelefone, data: data, param: param,
    tamanho: tamanho, corta: corta, destinoSeguro: destinoSeguro, proximo: proximo,
    validarCadastro: validarCadastro, validarManual: validarManual,
    usuario: usuario, exigirLogin: exigirLogin, exigirAdmin: exigirAdmin, liberarPagina: liberarPagina,
    mostrarErroFatal: mostrarErroFatal,
    entrar: chamar('entrar'), cadastrar: chamar('cadastrar'),
    sair: async function () { await B.sair(); cacheUsuario = null; },
    produtos: chamar('produtos'), enviarPedido: chamar('pedido'), cadastrarPedidoManual: chamar('pedidoManual'),
    meusPedidos: chamar('meusPedidos'), painel: chamar('painel'), mudarStatus: chamar('status'),
    pedidoPorId: chamar('pedidoPorId'),
  };
})();
