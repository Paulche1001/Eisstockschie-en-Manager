<?php
declare(strict_types=1);
namespace SSC;

use PDO;

final class Database
{
    public readonly PDO $pdo;

    public function __construct(array $config)
    {
        $db = $config['database'];
        $host = (string) ($db['host'] ?? '');
        $name = (string) ($db['name'] ?? '');
        if (!preg_match('/^[a-zA-Z0-9._:-]+$/', $host) || !preg_match('/^[a-zA-Z0-9_-]+$/', $name)) {
            throw new AppError('Datenbankhost oder Datenbankname sind ungültig konfiguriert.', 503);
        }
        $port = (int) ($db['port'] ?? 3306);
        $this->pdo = new PDO("mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4", $db['user'], $db['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
        $this->pdo->exec("SET time_zone = '+00:00'");
        $this->pdo->exec('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    }

    public function query(string $sql, array $params = []): \PDOStatement
    {
        $statement = $this->pdo->prepare($sql);
        $statement->execute($params);
        return $statement;
    }

    public function one(string $sql, array $params = []): ?array
    {
        return $this->query($sql, $params)->fetch() ?: null;
    }

    public function all(string $sql, array $params = []): array
    {
        return $this->query($sql, $params)->fetchAll();
    }

    public function transaction(callable $work): mixed
    {
        $this->pdo->beginTransaction();
        try {
            $result = $work();
            $this->pdo->commit();
            return $result;
        } catch (\Throwable $error) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            throw $error;
        }
    }
}
