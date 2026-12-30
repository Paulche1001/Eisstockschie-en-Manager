<?php
declare(strict_types=1);

// Nach config/local.php kopieren. Echte Zugangsdaten niemals veröffentlichen.
return [
    'database' => [
        'host' => 'DATENBANKHOST_AUS_IONOS',
        'port' => 3306,
        'name' => 'DATENBANKNAME',
        'user' => 'DATENBANKBENUTZER',
        'password' => 'DATENBANKPASSWORT',
    ],
    'app' => [
        'require_https' => true,
        'timezone' => 'Europe/Berlin',
        // Drei unterschiedliche Zufallswerte erzeugen: php bin/generate-secrets.php
        'secret' => 'HIER_EINEN_ZUFAELLIGEN_WERT_MIT_MINDESTENS_64_ZEICHEN_EINTRAGEN',
        // Für die erste Kontoanlage. Danach auf einen leeren String setzen.
        'setup_token' => 'HIER_DEN_ZWEITEN_ZUFALLSWERT_EINTRAGEN',
        // Dauerhafter Vereinsschlüssel zur Registrierung weiterer Spielleiter.
        'registration_key' => 'HIER_DEN_DRITTEN_ZUFALLSWERT_EINTRAGEN',
        'session_idle_seconds' => 7200,
        'session_max_seconds' => 43200,
    ],
];
