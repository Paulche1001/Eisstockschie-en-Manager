<?php
declare(strict_types=1);
namespace SSC;

final class Schema
{
    public const VERSION = 6;

    public static function upgrade(Database $db): void
    {
        $version = (int) ($db->one('SELECT schema_version FROM esm_meta WHERE id = 1')['schema_version'] ?? 0);
        if ($version === self::VERSION) return;
        if ($version < 1 || $version > self::VERSION) throw new AppError('Unbekannte Datenbankversion. Bitte die Updateanleitung prüfen.', 503);
        while ($version < self::VERSION) {
        $migration = match ($version) {
            1 => '002_modes_visibility_bracket.sql',
            2 => '003_configurable_ends.sql',
            3 => '004_starting_order.sql',
            4 => '005_match_colors.sql',
            5 => '006_groups.sql',
        };
        $sql = file_get_contents(dirname(__DIR__) . '/database/migrations/' . $migration);
        foreach (explode(';', preg_replace('/^--.*$/m', '', $sql)) as $statement) {
            $statement = trim($statement);
            if ($statement === '') continue;
            if (preg_match('/^ALTER TABLE (esm_\w+) ADD COLUMN (\w+)/', $statement, $match)) {
                if ($db->one('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [$match[1], $match[2]])) continue;
            }
            $db->pdo->exec($statement);
        }
        $version = (int) $db->one('SELECT schema_version FROM esm_meta WHERE id = 1')['schema_version'];
        }
    }

    public static function backup(Database $db, string $file): void
    {
        $sql = $db->transaction(static function () use ($db): string {
        $sql = "-- Eisstockmanager: Sicherung vor Schema-Update\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n";
        foreach ($db->all('SHOW TABLES') as $entry) {
            $table = (string) array_values($entry)[0];
            if (!preg_match('/^esm_[a-z_]+$/D', $table)) continue;
            $create = array_values($db->one("SHOW CREATE TABLE `{$table}`"))[1];
            $sql .= "DROP TABLE IF EXISTS `{$table}`;\n{$create};\n";
            foreach ($db->all("SELECT * FROM `{$table}`") as $row) {
                $values = array_map(static fn($v) => $v === null ? 'NULL' : $db->pdo->quote((string) $v), array_values($row));
                $columns = implode(',', array_map(static fn($v) => '`' . $v . '`', array_keys($row)));
                $sql .= "INSERT INTO `{$table}` ({$columns}) VALUES (" . implode(',', $values) . ");\n";
            }
        }
        $sql .= "SET FOREIGN_KEY_CHECKS=1;\n";
        return $sql;
        });
        if (file_put_contents($file, $sql, LOCK_EX) === false) throw new AppError('Die Sicherung konnte nicht gespeichert werden. Das Update wurde nicht ausgeführt.', 503);
    }
}
