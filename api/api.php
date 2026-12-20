<?php
// Costa D'Oro • API em JSON para as páginas HTML (modo MySQL).
// Reúne a lógica que antes ficava em login.php, cadastro.php, logout.php, pedido.php,
// meus-pedidos.php, admin/pedidos.php, admin/cadastrar.php e admin/imprimir.php.
require_once __DIR__ . '/config.php';

// Entrega desligada por enquanto: só retirada na loja.
// Para voltar a oferecer entrega, coloque  const ENTREGA_ATIVA = true;  em api/config.php.
if (!defined('ENTREGA_ATIVA')) define('ENTREGA_ATIVA', false);

session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function responder($codigo, $dados) {
    http_response_code($codigo);
    $dados['csrf'] = csrf_token();
    echo json_encode($dados, JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo = conectar();
} catch (PDOException $e) {
    responder(500, ['erro' => 'Não foi possível conectar ao banco. Verifique se o MySQL está ligado no XAMPP e se você importou o database.sql.']);
}

/* ===== Funções (as mesmas de includes/auth.php) ===== */
function so_digitos($s) { return preg_replace('/\D/', '', (string)$s); }
function usuario() { return $_SESSION['usuario'] ?? null; }
function csrf_token() {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
    return $_SESSION['csrf'];
}
function csrf_ok($t) { return is_string($t) && hash_equals($_SESSION['csrf'] ?? '', $t); }
function e_admin($u) { return !empty($u['is_admin']) || in_array($u['telefone'], ADMIN_TELEFONES, true); }

function exigir_login() {
    if (!usuario()) responder(401, ['erro' => 'Entre na sua conta para continuar.']);
}
function exigir_admin() {
    exigir_login();
    if (empty(usuario()['admin'])) responder(403, ['erro' => 'Acesso restrito à equipe da Costa D\'Oro.']);
}

// Faz a numeração dos pedidos acompanhar o que existe no banco: se você apagou pedidos
// (por exemplo os de teste), o próximo pedido continua do maior número que sobrou.
function ajustar_numeracao_pedidos($pdo) {
    try {
        $proximo = (int)$pdo->query('SELECT COALESCE(MAX(id), 0) + 1 FROM pedidos')->fetchColumn();
        $pdo->exec('ALTER TABLE pedidos AUTO_INCREMENT = ' . $proximo);
    } catch (Throwable $e) {
        // se não for possível, o pedido continua sendo salvo normalmente
    }
}

// Garante que a tabela de pedidos tem os campos dos pedidos cadastrados manualmente.
function garantir_banco_atualizado($pdo) {
    $coluna = function ($nome) use ($pdo) {
        return $pdo->query("SHOW COLUMNS FROM pedidos LIKE '" . $nome . "'")->fetch();
    };
    try {
        $uid = $coluna('usuario_id');
        $precisa = !$coluna('cliente_nome') || !$coluna('cliente_telefone') || !$coluna('origem')
                   || ($uid && strtoupper($uid['Null']) === 'NO');
        if (!$precisa) return;
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
        $pdo->exec('ALTER TABLE pedidos MODIFY usuario_id INT NULL');
        if (!$coluna('cliente_nome'))     $pdo->exec('ALTER TABLE pedidos ADD COLUMN cliente_nome VARCHAR(120) NULL AFTER usuario_id');
        if (!$coluna('cliente_telefone')) $pdo->exec('ALTER TABLE pedidos ADD COLUMN cliente_telefone VARCHAR(15) NULL AFTER cliente_nome');
        if (!$coluna('origem'))           $pdo->exec("ALTER TABLE pedidos ADD COLUMN origem ENUM('site','manual') NOT NULL DEFAULT 'site' AFTER cliente_telefone");
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
    } catch (Throwable $e) {
        responder(500, ['erro' => 'O banco de dados precisa de uma atualização e não consegui fazer sozinho. No phpMyAdmin, abra a aba Importar, envie o arquivo atualizar-pedidos.sql e recarregue esta página.']);
    }
}

function proximo($status, $tipo) {
    switch ($status) {
        case 'novo':    return ['preparo', 'Iniciar preparo'];
        case 'preparo': return ['pronto', 'Marcar como pronto'];
        case 'pronto':  return $tipo === 'entrega' ? ['saiu', 'Saiu para entrega'] : ['entregue', 'Entregue ao cliente'];
        case 'saiu':    return ['entregue', 'Marcar como entregue'];
    }
    return null;
}

// Converte números vindos do MySQL (texto) para número no JSON
function pedido_json($p, $itens) {
    $p['id'] = (int)$p['id'];
    $p['usuario_id'] = $p['usuario_id'] !== null ? (int)$p['usuario_id'] : null;
    $p['total'] = (float)$p['total'];
    $p['itens'] = array_map(function ($i) {
        return ['nome' => $i['nome'], 'quantidade' => (int)$i['quantidade'], 'preco' => (float)$i['preco']];
    }, $itens);
    $p['cli_nome'] = $p['cli_nome'] ?? '';
    $p['cli_tel'] = $p['cli_tel'] ?? '';
    return $p;
}

function produtos_ativos($pdo) {
    $lista = $pdo->query('SELECT id, categoria, nome, descricao, preco, imagem FROM produtos WHERE ativo = 1 ORDER BY id')->fetchAll();
    foreach ($lista as &$p) { $p['id'] = (int)$p['id']; $p['preco'] = (float)$p['preco']; }
    return $lista;
}

function inserir_pedido($pdo, $dados, $linhas) {
    $total = 0;
    foreach ($linhas as $l) $total += $l[0]['preco'] * $l[1];
    ajustar_numeracao_pedidos($pdo);
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('INSERT INTO pedidos (usuario_id, cliente_nome, cliente_telefone, origem, tipo, endereco, pagamento, observacoes, total) VALUES (?,?,?,?,?,?,?,?,?)');
        $st->execute([
            $dados['usuario_id'], $dados['cliente_nome'], $dados['cliente_telefone'], $dados['origem'],
            $dados['tipo'], $dados['endereco'], $dados['pagamento'], $dados['observacoes'], $total,
        ]);
        $pedidoId = (int)$pdo->lastInsertId();
        $it = $pdo->prepare('INSERT INTO pedido_itens (pedido_id, produto_id, nome, preco, quantidade) VALUES (?,?,?,?,?)');
        foreach ($linhas as $l) $it->execute([$pedidoId, $l[0]['id'], $l[0]['nome'], $l[0]['preco'], $l[1]]);
        $pdo->commit();
        return $pedidoId;
    } catch (Throwable $ex) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $ex;
    }
}

const SQL_PEDIDO_CLIENTE = "SELECT p.*,
        COALESCE(NULLIF(p.cliente_nome, ''), CONCAT(u.nome, ' ', u.sobrenome)) AS cli_nome,
        COALESCE(NULLIF(p.cliente_telefone, ''), u.telefone) AS cli_tel
   FROM pedidos p
   LEFT JOIN usuarios u ON u.id = p.usuario_id";

/* ===== Rotas ===== */
$acao = $_GET['acao'] ?? '';
$metodo = $_SERVER['REQUEST_METHOD'];
$d = [];
if ($metodo === 'POST') {
    $d = json_decode(file_get_contents('php://input'), true);
    if (!is_array($d)) responder(400, ['erro' => 'Requisição inválida.']);
    if (!csrf_ok($_SERVER['HTTP_X_CSRF'] ?? '')) responder(403, ['erro' => 'Sessão expirada. Recarregue a página e tente de novo.']);
}

switch ("$metodo $acao") {

    case 'GET eu':
        responder(200, ['usuario' => usuario()]);

    case 'POST entrar':
        $telefone = so_digitos($d['telefone'] ?? '');
        $senha = (string)($d['senha'] ?? '');
        $st = $pdo->prepare('SELECT * FROM usuarios WHERE telefone = ?');
        $st->execute([$telefone]);
        $u = $st->fetch();
        if ($u && password_verify($senha, $u['senha_hash'])) {
            session_regenerate_id(true);
            unset($_SESSION['csrf']);
            $_SESSION['usuario'] = ['id' => (int)$u['id'], 'nome' => $u['nome'], 'admin' => e_admin($u)];
            responder(200, ['usuario' => $_SESSION['usuario']]);
        }
        responder(200, ['erro' => 'Telefone ou senha incorretos. Confira os dados e tente de novo.']);

    case 'POST cadastrar':
        $nome = trim((string)($d['nome'] ?? ''));
        $sobrenome = trim((string)($d['sobrenome'] ?? ''));
        $tel = so_digitos($d['telefone'] ?? '');
        $senha = (string)($d['senha'] ?? '');
        $conf = (string)($d['confirmar'] ?? '');
        $erros = [];
        if (mb_strlen($nome) < 2) $erros['nome'] = 'Informe seu nome.';
        if (mb_strlen($sobrenome) < 2) $erros['sobrenome'] = 'Informe seu sobrenome.';
        if (!preg_match('/^\d{10,11}$/', $tel)) $erros['telefone'] = 'Informe o telefone com DDD, por exemplo (51) 99999-9999.';
        if (strlen($senha) < 6) $erros['senha'] = 'A senha precisa ter pelo menos 6 caracteres.';
        elseif ($senha !== $conf) $erros['confirmar'] = 'As senhas não são iguais.';
        if (!$erros) {
            $st = $pdo->prepare('SELECT id FROM usuarios WHERE telefone = ?');
            $st->execute([$tel]);
            if ($st->fetch()) $erros['telefone'] = 'Este telefone já tem cadastro. Use "Entrar".';
        }
        if ($erros) responder(200, ['erros' => $erros]);
        $st = $pdo->prepare('INSERT INTO usuarios (nome, sobrenome, telefone, senha_hash) VALUES (?,?,?,?)');
        $st->execute([$nome, $sobrenome, $tel, password_hash($senha, PASSWORD_DEFAULT)]);
        session_regenerate_id(true);
        unset($_SESSION['csrf']);
        $_SESSION['usuario'] = ['id' => (int)$pdo->lastInsertId(), 'nome' => $nome, 'admin' => e_admin(['telefone' => $tel])];
        responder(200, ['ok' => true, 'usuario' => $_SESSION['usuario']]);

    case 'POST sair':
        $_SESSION = [];
        session_destroy();
        session_start();
        responder(200, ['ok' => true]);

    case 'GET produtos':
        responder(200, ['produtos' => produtos_ativos($pdo)]);

    case 'POST pedido':
        // Recebe o pedido enviado pelo carrinho
        if (!usuario()) responder(401, ['erro' => 'Entre na sua conta para enviar o pedido.']);
        garantir_banco_atualizado($pdo);
        $tipo = $d['tipo'] ?? '';
        $pagamento = $d['pagamento'] ?? '';
        $endereco = trim((string)($d['endereco'] ?? ''));
        $obs = trim((string)($d['observacoes'] ?? ''));
        $itens = $d['itens'] ?? [];
        if (!in_array($tipo, ['entrega', 'retirada'], true)) responder(422, ['erro' => 'Escolha entrega ou retirada.']);
        if ($tipo === 'entrega' && !ENTREGA_ATIVA) responder(422, ['erro' => 'No momento só temos retirada na loja.']);
        if (!in_array($pagamento, ['pix', 'cartao', 'dinheiro'], true)) responder(422, ['erro' => 'Escolha a forma de pagamento.']);
        if ($tipo === 'entrega' && mb_strlen($endereco) < 8) responder(422, ['erro' => 'Informe o endereço completo para a entrega.']);
        if (!is_array($itens) || !$itens) responder(422, ['erro' => 'Seu carrinho está vazio.']);
        // Os preços vêm do banco, nunca do navegador.
        $linhas = [];
        $busca = $pdo->prepare('SELECT id, nome, preco FROM produtos WHERE id = ? AND ativo = 1');
        foreach ($itens as $i) {
            $id = (int)($i['id'] ?? 0);
            $qtd = (int)($i['qtd'] ?? 0);
            if ($qtd < 1 || $qtd > 20) responder(422, ['erro' => 'Quantidade inválida.']);
            $busca->execute([$id]);
            $p = $busca->fetch();
            if (!$p) responder(422, ['erro' => 'Um dos itens não está mais disponível. Atualize o carrinho.']);
            $linhas[] = [$p, $qtd];
        }
        try {
            $id = inserir_pedido($pdo, [
                'usuario_id' => usuario()['id'], 'cliente_nome' => null, 'cliente_telefone' => null, 'origem' => 'site',
                'tipo' => $tipo, 'endereco' => $tipo === 'entrega' ? mb_substr($endereco, 0, 255) : null,
                'pagamento' => $pagamento, 'observacoes' => mb_substr($obs, 0, 255) ?: null,
            ], $linhas);
        } catch (Throwable $ex) {
            responder(500, ['erro' => 'Não foi possível salvar o pedido. Tente novamente.']);
        }
        responder(200, ['ok' => true, 'id' => $id]);

    case 'POST pedido_manual':
        exigir_admin();
        garantir_banco_atualizado($pdo);
        $v = [];
        foreach (['nome', 'telefone', 'tipo', 'endereco', 'pagamento', 'observacoes'] as $c) $v[$c] = trim((string)($d[$c] ?? ''));
        $qtds = (isset($d['qtd']) && is_array($d['qtd'])) ? $d['qtd'] : [];
        $tel = so_digitos($v['telefone']);
        $erros = [];
        if (mb_strlen($v['nome']) < 2) $erros[] = 'Informe o nome do cliente.';
        if ($tel !== '' && !preg_match('/^\d{10,11}$/', $tel)) $erros[] = 'O telefone precisa ter DDD, por exemplo (54) 99999-9999. Se o cliente não tiver, deixe em branco.';
        if (!in_array($v['tipo'], ['entrega', 'retirada'], true)) $erros[] = 'Escolha entrega ou retirada.';
        if ($v['tipo'] === 'entrega' && !ENTREGA_ATIVA) $erros[] = 'No momento só temos retirada na loja.';
        if (!in_array($v['pagamento'], ['pix', 'cartao', 'dinheiro'], true)) $erros[] = 'Escolha a forma de pagamento.';
        if ($v['tipo'] === 'entrega' && mb_strlen($v['endereco']) < 8) $erros[] = 'Informe o endereço completo para a entrega.';
        // Os preços vêm do banco, nunca do formulário.
        $linhas = [];
        foreach (produtos_ativos($pdo) as $p) {
            $q = (int)($qtds[$p['id']] ?? 0);
            if ($q > 20) $q = 20;
            if ($q > 0) $linhas[] = [$p, $q];
        }
        if (!$linhas) $erros[] = 'Escolha pelo menos uma pizza.';
        if ($erros) responder(200, ['erros' => $erros]);
        try {
            // Se o cliente já tem conta no site, o pedido também aparece em "Meus pedidos" dele.
            $usuarioId = null;
            if ($tel !== '') {
                $st = $pdo->prepare('SELECT id FROM usuarios WHERE telefone = ?');
                $st->execute([$tel]);
                $achou = $st->fetchColumn();
                if ($achou) $usuarioId = (int)$achou;
            }
            $id = inserir_pedido($pdo, [
                'usuario_id' => $usuarioId, 'cliente_nome' => mb_substr($v['nome'], 0, 120),
                'cliente_telefone' => $tel !== '' ? $tel : null, 'origem' => 'manual', 'tipo' => $v['tipo'],
                'endereco' => $v['tipo'] === 'entrega' ? mb_substr($v['endereco'], 0, 255) : null,
                'pagamento' => $v['pagamento'],
                'observacoes' => $v['observacoes'] !== '' ? mb_substr($v['observacoes'], 0, 255) : null,
            ], $linhas);
        } catch (Throwable $ex) {
            responder(200, ['erros' => ['Não foi possível salvar o pedido. Confira se importou o arquivo atualizar-pedidos.sql no phpMyAdmin.']]);
        }
        responder(200, ['ok' => true, 'id' => $id]);

    case 'GET meus_pedidos':
        exigir_login();
        $st = $pdo->prepare('SELECT * FROM pedidos WHERE usuario_id = ? ORDER BY id DESC LIMIT 30');
        $st->execute([usuario()['id']]);
        $itensSt = $pdo->prepare('SELECT nome, quantidade, preco FROM pedido_itens WHERE pedido_id = ? ORDER BY id');
        $lista = [];
        foreach ($st->fetchAll() as $p) {
            $itensSt->execute([$p['id']]);
            $lista[] = pedido_json($p, $itensSt->fetchAll());
        }
        responder(200, ['pedidos' => $lista]);

    case 'GET painel':
        exigir_admin();
        garantir_banco_atualizado($pdo);
        $filtros = [
            'ativos' => "p.status IN ('novo','preparo','pronto','saiu')",
            'entregue' => "p.status = 'entregue'",
            'cancelado' => "p.status = 'cancelado'",
            'todos' => '1=1',
        ];
        $filtro = $_GET['filtro'] ?? 'ativos';
        if (!isset($filtros[$filtro])) $filtro = 'ativos';
        $contagens = [];
        foreach ($filtros as $k => $w) $contagens[$k] = (int)$pdo->query("SELECT COUNT(*) FROM pedidos p WHERE $w")->fetchColumn();
        // Em andamento: os mais ANTIGOS primeiro. Entregues, cancelados e todos: os mais recentes primeiro.
        $ordem = $filtro === 'ativos' ? 'ASC' : 'DESC';
        $rows = $pdo->query(SQL_PEDIDO_CLIENTE . " WHERE {$filtros[$filtro]} ORDER BY p.criado_em $ordem, p.id $ordem LIMIT 100")->fetchAll();
        $itensSt = $pdo->prepare('SELECT nome, quantidade, preco FROM pedido_itens WHERE pedido_id = ? ORDER BY id');
        $lista = [];
        foreach ($rows as $p) {
            $itensSt->execute([$p['id']]);
            $lista[] = pedido_json($p, $itensSt->fetchAll());
        }
        responder(200, ['contagens' => $contagens, 'pedidos' => $lista]);

    case 'POST status':
        exigir_admin();
        $id = (int)($d['id'] ?? 0);
        $acao = $d['acao'] ?? '';
        $st = $pdo->prepare('SELECT status, tipo FROM pedidos WHERE id = ?');
        $st->execute([$id]);
        if ($p = $st->fetch()) {
            $novo = null;
            if ($acao === 'avancar' && ($n = proximo($p['status'], $p['tipo']))) $novo = $n[0];
            if ($acao === 'cancelar' && !in_array($p['status'], ['entregue', 'cancelado'], true)) $novo = 'cancelado';
            if ($novo) $pdo->prepare('UPDATE pedidos SET status = ? WHERE id = ?')->execute([$novo, $id]);
        }
        responder(200, ['ok' => true]);

    case 'GET pedido_ver':
        // Comanda para impressão
        exigir_admin();
        garantir_banco_atualizado($pdo);
        $id = (int)($_GET['id'] ?? 0);
        $st = $pdo->prepare(SQL_PEDIDO_CLIENTE . ' WHERE p.id = ?');
        $st->execute([$id]);
        $p = $st->fetch();
        if (!$p) responder(200, ['pedido' => null]);
        $it = $pdo->prepare('SELECT nome, quantidade, preco FROM pedido_itens WHERE pedido_id = ? ORDER BY id');
        $it->execute([$id]);
        responder(200, ['pedido' => pedido_json($p, $it->fetchAll())]);
}

responder(404, ['erro' => 'Ação desconhecida.']);
