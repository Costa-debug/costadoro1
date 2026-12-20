/* Costa D'Oro • Cardápio e carrinho */
CD.iniciarCarrinho = function (usuario) {
  'use strict';
  const CHAVE = 'costadoro_carrinho';
  const body = document.body;
  const logado = !!usuario;
  const moeda = CD.moeda;
  const $ = (id) => document.getElementById(id);

  const gaveta = $('carrinho');
  if (!gaveta) return; // páginas sem carrinho

  let itens = [];
  try { itens = JSON.parse(localStorage.getItem(CHAVE)) || []; } catch (e) { itens = []; }
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(itens)); } catch (e) {} };

  const lista = $('lista-carrinho'), vazio = $('vazio'), form = $('form-pedido'),
        rodape = $('rodape-carrinho'), totalEl = $('total-carrinho'), contador = $('contador'),
        aviso = $('aviso-login'), erroEl = $('erro-pedido'), sucesso = $('sucesso'),
        fundo = $('fundo'), btnAbrir = $('abrir-carrinho'), btnFechar = $('fechar-carrinho'),
        btnEnviar = $('enviar-pedido');
  let ultimoFoco = null;

  /* Filtro por categoria */
  document.querySelectorAll('.aba[data-cat]').forEach((aba) => {
    aba.addEventListener('click', () => {
      document.querySelectorAll('.aba[data-cat]').forEach((a) => a.setAttribute('aria-pressed', String(a === aba)));
      document.querySelectorAll('.card').forEach((c) => {
        c.hidden = aba.dataset.cat !== 'todos' && c.dataset.cat !== aba.dataset.cat;
      });
    });
  });

  /* Carrinho */
  function render() {
    const qtdTotal = itens.reduce((s, i) => s + i.qtd, 0);
    const total = itens.reduce((s, i) => s + i.qtd * i.preco, 0);
    contador.textContent = qtdTotal;
    totalEl.textContent = moeda(total);
    lista.innerHTML = '';
    itens.forEach((i) => {
      const li = document.createElement('li');
      li.className = 'item';
      li.innerHTML =
        '<span class="item__nome"></span><span class="item__preco">' + moeda(i.qtd * i.preco) + '</span>' +
        '<div class="qtd" role="group">' +
        '<button type="button" data-acao="menos">−</button><output aria-live="polite">' + i.qtd + '</output><button type="button" data-acao="mais">+</button></div>' +
        '<span></span>';
      li.querySelector('.item__nome').textContent = i.nome;
      li.querySelector('.qtd').setAttribute('aria-label', 'Quantidade de ' + i.nome);
      li.querySelector('[data-acao=menos]').setAttribute('aria-label', 'Diminuir ' + i.nome);
      li.querySelector('[data-acao=mais]').setAttribute('aria-label', 'Aumentar ' + i.nome);
      li.querySelector('[data-acao=menos]').addEventListener('click', () => mudar(i.id, -1));
      li.querySelector('[data-acao=mais]').addEventListener('click', () => mudar(i.id, 1));
      lista.appendChild(li);
    });
    const temItens = itens.length > 0;
    vazio.hidden = temItens || !sucesso.hidden;
    form.hidden = !temItens;
    rodape.hidden = !temItens;
    aviso.hidden = !(temItens && !logado);
    btnEnviar.disabled = !logado;
    salvar();
  }

  function mudar(id, delta) {
    const i = itens.find((x) => x.id === id);
    if (!i) return;
    i.qtd = Math.min(20, i.qtd + delta);
    if (i.qtd <= 0) itens = itens.filter((x) => x.id !== id);
    render();
  }

  document.querySelectorAll('.js-add').forEach((btn) => {
    const rotulo = btn.querySelector('.add-txt');
    let timer = null;
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      const existente = itens.find((x) => x.id === id);
      if (existente) existente.qtd = Math.min(20, existente.qtd + 1);
      else itens.push({ id: id, nome: btn.dataset.nome, preco: Number(btn.dataset.preco), qtd: 1 });
      sucesso.hidden = true;
      render();

      // Aviso visual: o botão confirma o clique e o contador do carrinho dá um pulo
      btn.classList.remove('adicionado'); void btn.offsetWidth; btn.classList.add('adicionado');
      if (rotulo) rotulo.textContent = '✓ Adicionado';
      contador.classList.remove('pulso'); void contador.offsetWidth; contador.classList.add('pulso');
      clearTimeout(timer);
      timer = setTimeout(() => {
        btn.classList.remove('adicionado');
        if (rotulo) rotulo.textContent = 'Adicionar';
      }, 1400);
    });
  });

  /* Abrir e fechar a gaveta */
  function abrir() {
    ultimoFoco = document.activeElement;
    fundo.hidden = false;
    gaveta.hidden = false;
    body.style.overflow = 'hidden';
    btnFechar.focus();
  }
  function fechar() {
    fundo.hidden = true;
    gaveta.hidden = true;
    body.style.overflow = '';
    if (ultimoFoco) ultimoFoco.focus();
  }
  btnAbrir.addEventListener('click', abrir);
  btnFechar.addEventListener('click', fechar);
  fundo.addEventListener('click', fechar);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !gaveta.hidden) fechar();
    if (e.key === 'Tab' && !gaveta.hidden) { // mantém o foco dentro do carrinho
      const foco = gaveta.querySelectorAll('button:not([disabled]), a[href], input, select, textarea');
      const visiveis = Array.from(foco).filter((el) => el.offsetParent !== null);
      if (!visiveis.length) return;
      const primeiro = visiveis[0], ultimo = visiveis[visiveis.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    }
  });

  /* Entrega ou retirada (com a entrega desligada em db.js, só existe a retirada na loja) */
  const campoEndereco = $('campo-endereco');
  const blocoTipo = $('bloco-tipo'), infoRetirada = $('info-retirada');
  if (!CD.ENTREGA_ATIVA) {
    if (blocoTipo) blocoTipo.hidden = true;
    campoEndereco.hidden = true;
    infoRetirada.hidden = false;
    $('endereco-retirada').textContent = CD.ENDERECO_RETIRADA;
    document.querySelectorAll('.endereco-loja').forEach((el) => { el.textContent = CD.ENDERECO_RETIRADA; });
    const opCartao = form.elements.pagamento.querySelector('option[value=cartao]');
    if (opCartao) opCartao.textContent = 'Cartão (na retirada)';
  }
  form.querySelectorAll('input[name=tipo]').forEach((r) =>
    r.addEventListener('change', () => { if (CD.ENTREGA_ATIVA) campoEndereco.hidden = form.elements.tipo.value !== 'entrega'; })
  );

  /* Aviso da chave Pix: aparece só quando o pagamento escolhido é Pix */
  const avisoPix = $('aviso-pix');
  function atualizarPix() { avisoPix.hidden = form.elements.pagamento.value !== 'pix'; }
  form.elements.pagamento.addEventListener('change', atualizarPix);
  atualizarPix();

  /* Envio do pedido (antes: fetch para pedido.php) */
  function mostrarErro(msg) { erroEl.textContent = msg; erroEl.hidden = false; erroEl.focus && erroEl.focus(); }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    erroEl.hidden = true;
    if (!logado) { aviso.hidden = false; return; }
    const tipo = CD.ENTREGA_ATIVA ? form.elements.tipo.value : 'retirada';
    const endereco = tipo === 'entrega' ? form.elements.endereco.value.trim() : '';
    if (tipo === 'entrega' && endereco.length < 8) {
      mostrarErro('Informe o endereço completo para a entrega.');
      form.elements.endereco.focus();
      return;
    }
    btnEnviar.disabled = true;
    btnEnviar.textContent = 'Enviando...';
    try {
      const dados = await CD.enviarPedido({
        tipo: tipo,
        endereco: endereco,
        pagamento: form.elements.pagamento.value,
        observacoes: form.elements.observacoes.value.trim(),
        itens: itens.map((i) => ({ id: i.id, qtd: i.qtd })),
      });
      if (!dados || !dados.ok) { mostrarErro((dados && dados.erro) || 'Não foi possível enviar o pedido.'); return; }
      const pagouComPix = form.elements.pagamento.value === 'pix';
      itens = [];
      form.reset();
      campoEndereco.hidden = !CD.ENTREGA_ATIVA;
      atualizarPix();
      $('num-pedido').textContent = '#' + dados.id;
      $('sucesso-pix').hidden = !pagouComPix;
      $('sucesso-retirada').hidden = tipo !== 'retirada';
      sucesso.hidden = false;
      render();
      sucesso.querySelector('a').focus();
    } catch (e) {
      mostrarErro(e.message || 'Não foi possível enviar o pedido.');
    } finally {
      btnEnviar.disabled = !logado;
      btnEnviar.textContent = 'Enviar pedido';
    }
  });

  render();
};
