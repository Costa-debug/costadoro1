/* Costa D'Oro • Cabeçalho e rodapé (antes includes/header.php e includes/footer.php)
 *
 * Cada página chama:
 *   CD.iniciar({ titulo, pagina, carrinho, acesso }).then(function (usuario) { ... });
 *   pagina:  'cardapio' | 'pedidos' | 'admin' | 'cadastrar' | 'login' | 'cadastro'
 *   acesso:  'login' (exigir_login) | 'admin' (exigir_admin) | 'visitante' (só para quem não entrou) | omitido
 */
(function () {
  'use strict';
  const e = CD.e;

  function iconeOlho() {
    const svg = 'viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
    return '<svg class="olho-aberto" ' + svg + '><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>' +
      '<svg class="olho-fechado" ' + svg + '><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  }

  // Botão de mostrar/ocultar senha: coloque <button type="button" class="ver-senha" aria-controls="ID"></button>
  function ligarVerSenha() {
    document.querySelectorAll('.ver-senha').forEach(function (btn) {
      if (!btn.innerHTML.trim()) btn.innerHTML = iconeOlho();
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', 'Mostrar senha');
      btn.addEventListener('click', function () {
        const campo = document.getElementById(btn.getAttribute('aria-controls'));
        if (!campo) return;
        const mostrar = campo.type === 'password';
        campo.type = mostrar ? 'text' : 'password';
        btn.setAttribute('aria-pressed', String(mostrar));
        btn.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
      });
    });
  }

  // Chave Pix: preenche o texto e liga os botões "Copiar chave" (a chave fica em db.js, CHAVE_PIX)
  function ligarPix() {
    document.querySelectorAll('.pix__chave').forEach(function (el) { el.textContent = CD.CHAVE_PIX; });
    document.querySelectorAll('[data-copiar]').forEach(function (btn) {
      const original = btn.textContent;
      let timer = null;
      btn.addEventListener('click', async function () {
        const texto = CD.CHAVE_PIX;
        try {
          await navigator.clipboard.writeText(texto);
        } catch (x) {
          const t = document.createElement('textarea');
          t.value = texto; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
          document.body.appendChild(t); t.select();
          try { document.execCommand('copy'); } catch (y) {}
          document.body.removeChild(t);
        }
        btn.textContent = 'Copiado!';
        clearTimeout(timer);
        timer = setTimeout(function () { btn.textContent = original; }, 1800);
      });
    });
  }

  function cabecalho(u, pagina, carrinho) {
    const atual = function (p) { return pagina === p ? ' aria-current="page"' : ''; };
    let nav = '<a href="index.html#cardapio"' + atual('cardapio') + '>Cardápio</a>';
    if (u) {
      nav += '<a href="meus-pedidos.html"' + atual('pedidos') + '>Meus pedidos</a>';
      if (u.admin) {
        nav += '<a href="admin-pedidos.html"' + atual('admin') + '>Painel da cozinha</a>' +
               '<a href="admin-cadastrar.html"' + atual('cadastrar') + '>Cadastrar</a>';
      }
    }
    let acoes = u
      ? '<span class="ola">Olá, ' + e(u.nome) + '</span><a class="btn btn--fantasma" href="logout.html">Sair</a>'
      : '<a class="btn btn--fantasma" href="login.html">Entrar</a><a class="btn btn--ouro" href="cadastro.html">Criar conta</a>';
    if (carrinho) {
      acoes += '<button class="btn btn--carrinho" id="abrir-carrinho" type="button" aria-controls="carrinho">' +
               'Carrinho <span class="contador" id="contador" aria-live="polite">0</span></button>';
    }
    return '<a class="pular" href="#conteudo">Pular para o conteúdo</a>' +
      '<header class="topo"><div class="wrap topo__in">' +
      '<a class="marca" href="index.html" aria-label="Costa D\'Oro, página inicial">' +
      '<svg class="marca__icone" viewBox="0 0 40 40" aria-hidden="true">' +
      '<circle cx="20" cy="20" r="19" fill="#E3A72F"/><circle cx="20" cy="20" r="14" fill="#C23B22"/><circle cx="20" cy="20" r="12" fill="#F7D27A"/>' +
      '<circle cx="15" cy="16" r="2.6" fill="#A52A18"/><circle cx="25" cy="18" r="2.6" fill="#A52A18"/><circle cx="19" cy="26" r="2.6" fill="#A52A18"/>' +
      '</svg><span>Costa D\'Oro</span></a>' +
      '<nav class="nav" aria-label="Principal">' + nav + '</nav>' +
      '<div class="topo__acoes">' + acoes + '</div>' +
      '</div></header>';
  }

  const RODAPE =
    '<footer class="rodape"><div class="wrap rodape__in">' +
    '<div><strong class="rodape__nome">Costa D\'Oro</strong><p>Pizzaria • O sabor tem seu valor.</p></div>' +
    '<div><p><strong>Horário</strong><br>Seg a Sex, das 13:30 às 21:30<br>Sáb, das 8:00 às 13:00</p></div>' +
    '<div><p><strong>Contato</strong><br>(54) 99987-2017<br>' + e(CD.ENDERECO_RETIRADA) + '</p></div>' +
    '</div></footer>';

  CD.iniciar = async function (op) {
    op = op || {};
    if (op.titulo) document.title = op.titulo + ' • Costa D\'Oro';
    let u = null;
    if (op.acesso === 'admin') { u = await CD.exigirAdmin(); if (!u) return new Promise(function () {}); }
    else if (op.acesso === 'login') { u = await CD.exigirLogin(); if (!u) return new Promise(function () {}); }
    else {
      try { u = await CD.usuario(); } catch (x) { u = null; } // sem servidor: o cardápio aparece mesmo assim
      // login e cadastro: quem já entrou vai para o cardápio
      if (op.acesso === 'visitante' && u) { location.replace('index.html'); return new Promise(function () {}); }
    }
    const topo = document.getElementById('layout-topo');
    if (topo) topo.outerHTML = cabecalho(u, op.pagina || '', !!op.carrinho);
    const rodape = document.getElementById('layout-rodape');
    if (rodape) rodape.outerHTML = RODAPE;
    ligarVerSenha();
    ligarPix();
    CD.liberarPagina();
    return u;
  };
})();
