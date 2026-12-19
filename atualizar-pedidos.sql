-- Costa D'Oro • Pedidos cadastrados manualmente pelo administrador
-- Importe este arquivo no phpMyAdmin (aba "Importar"). Seus usuários, pedidos e produtos NÃO são apagados.
-- Pode importar mais de uma vez sem problema.
SET NAMES utf8mb4;
USE costadoro;

SET FOREIGN_KEY_CHECKS = 0;
ALTER TABLE pedidos MODIFY usuario_id INT NULL;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cliente_nome VARCHAR(120) NULL AFTER usuario_id;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cliente_telefone VARCHAR(15) NULL AFTER cliente_nome;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS origem ENUM('site','manual') NOT NULL DEFAULT 'site' AFTER cliente_telefone;
SET FOREIGN_KEY_CHECKS = 1;
