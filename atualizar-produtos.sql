-- Costa D'Oro • Cardápio (somente pizzas de 35 cm)
-- Importe este arquivo no phpMyAdmin (aba "Importar"). Seus usuários e pedidos NÃO são apagados.
SET NAMES utf8mb4;
CREATE DATABASE IF NOT EXISTS costadoro CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE costadoro;

DROP TABLE IF EXISTS produtos;
CREATE TABLE produtos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  categoria ENUM('pizza') NOT NULL DEFAULT 'pizza',
  nome VARCHAR(80) NOT NULL,
  descricao VARCHAR(255) NOT NULL,
  preco DECIMAL(8,2) NOT NULL,
  imagem VARCHAR(120) NOT NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1
);

INSERT INTO produtos (categoria, nome, descricao, preco, imagem) VALUES
('pizza','Frango e Bacon','Frango, bacon, queijo muzzarella, requeijão cremoso, cheddar e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'frango-bacon.jpg'),
('pizza','Lombo','Lombo fatiado, queijo muzzarella, requeijão cremoso, barbecue e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'lombo.jpg'),
('pizza','Quatro Queijos','Queijo muzzarella, requeijão cremoso, cheddar e gorgonzola, com orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'quatro-queijos.jpg'),
('pizza','Calabresa','Calabresa fatiada, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'calabresa.jpg'),
('pizza','Pepperoni','Pepperoni, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'pepperoni.jpg'),
('pizza','Salaminho','Salaminho, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'salaminho.jpg'),
('pizza','Presunto e Queijo','Presunto, queijo muzzarella, requeijão cremoso e orégano. Borda recheada de chocolate preto. Tamanho 35 cm.',30.00,'presunto-queijo.jpg');
