-- Costa D'Oro • Banco de dados
-- Importe este arquivo no phpMyAdmin (aba "Importar") ou rode no MySQL.
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS costadoro CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE costadoro;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(60) NOT NULL,
  sobrenome VARCHAR(80) NOT NULL,
  telefone VARCHAR(15) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  is_admin TINYINT(1) NOT NULL DEFAULT 0,
  criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS produtos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  categoria ENUM('pizza') NOT NULL DEFAULT 'pizza',
  nome VARCHAR(80) NOT NULL,
  descricao VARCHAR(255) NOT NULL,
  preco DECIMAL(8,2) NOT NULL,
  imagem VARCHAR(120) NOT NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS pedidos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NULL,
  cliente_nome VARCHAR(120) NULL,
  cliente_telefone VARCHAR(15) NULL,
  origem ENUM('site','manual') NOT NULL DEFAULT 'site',
  tipo ENUM('entrega','retirada') NOT NULL,
  endereco VARCHAR(255) NULL,
  pagamento ENUM('pix','cartao','dinheiro') NOT NULL,
  observacoes VARCHAR(255) NULL,
  total DECIMAL(9,2) NOT NULL,
  status ENUM('novo','preparo','pronto','saiu','entregue','cancelado') NOT NULL DEFAULT 'novo',
  criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

CREATE TABLE IF NOT EXISTS pedido_itens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pedido_id INT NOT NULL,
  produto_id INT NOT NULL,
  nome VARCHAR(80) NOT NULL,
  preco DECIMAL(8,2) NOT NULL,
  quantidade INT NOT NULL,
  FOREIGN KEY (pedido_id) REFERENCES pedidos(id) ON DELETE CASCADE
);

INSERT INTO produtos (categoria, nome, descricao, preco, imagem) VALUES
('pizza','Frango e Bacon','Frango, bacon, queijo muzzarella, requeijão cremoso, cheddar e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'frango-bacon.jpg'),
('pizza','Lombo','Lombo fatiado, queijo muzzarella, requeijão cremoso, barbecue e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'lombo.jpg'),
('pizza','Quatro Queijos','Queijo muzzarella, requeijão cremoso, cheddar e gorgonzola, com orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'quatro-queijos.jpg'),
('pizza','Calabresa','Calabresa fatiada, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'calabresa.jpg'),
('pizza','Pepperoni','Pepperoni, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'pepperoni.jpg'),
('pizza','Salaminho','Salaminho, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'salaminho.jpg'),
('pizza','Presunto e Queijo','Presunto, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'presunto-queijo.jpg');
