<?php
declare(strict_types=1);
namespace SSC;

final class Auth
{
    public function __construct(private readonly Database $db, private readonly array $config)
    {
    }

    public function session(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) return;
        $path = str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/api/index.php')));
        $path = '/' . trim($path, '/.');
        if ($path !== '/') $path .= '/';
        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');
        ini_set('session.gc_maxlifetime', (string) ($this->config['app']['session_idle_seconds'] ?? 7200));
        session_name('SSC_EISSTOCK');
        session_set_cookie_params(['lifetime' => 0, 'path' => $path, 'secure' => \esm_https(), 'httponly' => true, 'samesite' => 'Strict']);
        session_start();
        $now = time();
        if (isset($_SESSION['user_id']) && ($now - ($_SESSION['last_seen'] ?? 0) > ($this->config['app']['session_idle_seconds'] ?? 7200) ||
            $now - ($_SESSION['created'] ?? 0) > ($this->config['app']['session_max_seconds'] ?? 43200))) {
            $_SESSION = [];
            session_regenerate_id(true);
        }
        $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    }

    public function user(): ?array
    {
        $this->session();
        if (!isset($_SESSION['user_id'])) return null;
        $user = $this->db->one('SELECT id, username, password_hash FROM esm_users WHERE id = ? AND active = 1', [$_SESSION['user_id']]);
        if (!$user || !hash_equals(hash('sha256', $user['password_hash']), $_SESSION['password_stamp'] ?? '')) {
            unset($_SESSION['user_id'], $_SESSION['password_stamp']); return null;
        }
        $_SESSION['last_seen'] = time();
        return ['id' => (int) $user['id'], 'username' => $user['username']];
    }

    public function requireUser(): array
    {
        return $this->user() ?? throw new AppError('Bitte erneut als Spielleitung anmelden.', 401);
    }

    public function csrf(): void
    {
        $this->session();
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!is_string($provided) || !hash_equals($_SESSION['csrf'], $provided)) {
            throw new AppError('Die Sicherheitskennung ist abgelaufen. Bitte die Seite neu laden.', 403);
        }
    }

    public function info(): array
    {
        $user = $this->user();
        return ['user' => $user, 'csrf' => $_SESSION['csrf'], 'setupRequired' => (int) $this->db->query('SELECT COUNT(*) FROM esm_users')->fetchColumn() === 0, 'registrationEnabled' => strlen($this->config['app']['registration_key'] ?? '') >= 64];
    }

    private function attempt(): string
    {
        // Only the immediate connection address is trusted, not client headers.
        $fingerprint = hash_hmac('sha256', $_SERVER['REMOTE_ADDR'] ?? 'unknown', $this->config['app']['secret']);
        $now = time();
        $this->db->transaction(function () use ($fingerprint, $now): void {
            $this->db->query('DELETE FROM esm_login_attempts WHERE window_start < ?', [$now - 86400]);
            $this->db->query('INSERT INTO esm_login_attempts (fingerprint, attempts, window_start) VALUES (?, 0, ?) ON DUPLICATE KEY UPDATE fingerprint = VALUES(fingerprint)', [$fingerprint, $now]);
            $row = $this->db->one('SELECT * FROM esm_login_attempts WHERE fingerprint = ? FOR UPDATE', [$fingerprint]);
            $expired = (int) $row['window_start'] < $now - 900;
            if (!$expired && (int) $row['attempts'] >= 10) throw new AppError('Zu viele Anmeldeversuche. Bitte nach 15 Minuten erneut versuchen.', 429);
            $this->db->query('UPDATE esm_login_attempts SET attempts = ?, window_start = ? WHERE fingerprint = ?', [$expired ? 1 : (int) $row['attempts'] + 1, $expired ? $now : $row['window_start'], $fingerprint]);
        });
        return $fingerprint;
    }

    public function login(array $input): array
    {
        $fingerprint = $this->attempt();
        $username = is_string($input['username'] ?? null) ? trim($input['username']) : '';
        $password = is_string($input['password'] ?? null) ? $input['password'] : '';
        $user = $this->db->one('SELECT * FROM esm_users WHERE username = ? AND active = 1', [$username]);
        $dummy = '$2y$12$jq.G0h8iNUfHJAYsAbWJZOELoWIr0Is5qwK630gytDt2cRShbebMO';
        $valid = password_verify(substr($password, 0, 72), $user['password_hash'] ?? $dummy);
        if (!$user || !$valid || strlen($password) > 72 || str_contains($password, "\0")) throw new AppError('Benutzername oder Passwort stimmen nicht.', 401);
        if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
            $user['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
            $this->db->query('UPDATE esm_users SET password_hash = ? WHERE id = ?', [$user['password_hash'], $user['id']]);
        }
        $this->db->query('DELETE FROM esm_login_attempts WHERE fingerprint = ?', [$fingerprint]);
        session_regenerate_id(true);
        $_SESSION = ['user_id' => (int) $user['id'], 'password_stamp' => hash('sha256', $user['password_hash']), 'created' => time(), 'last_seen' => time(), 'csrf' => bin2hex(random_bytes(32))];
        return $this->info();
    }

    public function setup(array $input): array
    {
        $this->attempt();
        $token = $this->config['app']['setup_token'] ?? '';
        $provided = $input['setupToken'] ?? '';
        if (!is_string($provided) || strlen($token) < 64 || !hash_equals($token, $provided)) throw new AppError('Der Einrichtungsschlüssel ist ungültig.', 403);
        $username = self::username($input['username'] ?? null);
        $password = self::password($input['password'] ?? null);
        $this->db->transaction(function () use ($username, $password): void {
            $this->db->one('SELECT id FROM esm_meta WHERE id = 1 FOR UPDATE');
            if ((int) $this->db->query('SELECT COUNT(*) FROM esm_users')->fetchColumn() !== 0) throw new AppError('Die Ersteinrichtung wurde bereits abgeschlossen.', 409);
            $this->db->query('INSERT INTO esm_users (username, password_hash) VALUES (?, ?)', [$username, password_hash($password, PASSWORD_DEFAULT)]);
        });
        return $this->login(['username' => $username, 'password' => $password]);
    }

    public function logout(): array
    {
        $_SESSION = [];
        session_regenerate_id(true);
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        return $this->info();
    }

    public function register(array $input): array
    {
        $fingerprint = $this->attempt();
        $username = self::username($input['username'] ?? null);
        $password = self::password($input['password'] ?? null);
        if (($input['passwordRepeat'] ?? null) !== $password) throw new AppError('Die beiden Passwörter stimmen nicht überein.');
        $provided = $input['registrationKey'] ?? '';
        if (!is_string($provided)) throw new AppError('Der Vereinsschlüssel ist ungültig.', 403);
        $this->db->transaction(function () use ($username, $password, $provided): void {
            $this->db->one('SELECT id FROM esm_meta WHERE id = 1 FOR UPDATE');
            $empty = (int) $this->db->query('SELECT COUNT(*) FROM esm_users')->fetchColumn() === 0;
            $key = $this->config['app']['registration_key'] ?? '';
            $setup = $this->config['app']['setup_token'] ?? '';
            $valid = strlen($key) >= 64 && hash_equals($key, $provided);
            $first = $empty && strlen($setup) >= 64 && hash_equals($setup, $provided);
            if (!$valid && !$first) throw new AppError('Der Vereinsschlüssel ist ungültig. Du erhältst ihn von der Vereinsleitung.', 403);
            $this->db->query('INSERT INTO esm_users (username, password_hash) VALUES (?, ?)', [$username, password_hash($password, PASSWORD_DEFAULT)]);
        });
        $this->db->query('DELETE FROM esm_login_attempts WHERE fingerprint = ?', [$fingerprint]);
        return $this->login(['username' => $username, 'password' => $password]);
    }

    public static function username(mixed $value): string
    {
        if (!is_string($value) || !preg_match('/^[a-zA-Z0-9._-]{3,80}$/D', $value)) throw new AppError('Der Benutzername braucht 3 bis 80 Zeichen: Buchstaben, Zahlen, Punkt, Unterstrich oder Bindestrich.');
        return $value;
    }

    public static function password(mixed $value): string
    {
        if (!is_string($value) || preg_match_all('/./us', $value) < 12 || strlen($value) > 72 || str_contains($value, "\0")) throw new AppError('Bitte ein Passwort mit mindestens 12 Zeichen und höchstens 72 UTF-8-Bytes verwenden.');
        return $value;
    }
}
