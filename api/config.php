<?php
// Costa D'Oro • Configuração do banco MySQL (usada só quando MODO = 'mysql' em assets/js/db.js)

const DB_HOST = 'localhost';
const DB_NOME = 'costadoro';
const DB_USUARIO = 'root';   // usuário padrão do XAMPP
const DB_SENHA = '';         // senha padrão do XAMPP (vazia)

// Telefones (só dígitos, com DDD) que entram como administrador (equipe da cozinha).
// Também continua valendo marcar is_admin = 1 na tabela usuarios pelo phpMyAdmin.
const ADMIN_TELEFONES = ['54999872017'];

function conectar() {
    return new PDO(
        'mysql:host=' . DB_HOST . ';dbname=' . DB_NOME . ';charset=utf8mb4',
        DB_USUARIO,
        DB_SENHA,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]
    );
}
