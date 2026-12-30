# Installation auf IONOS

Diese Anleitung betrifft klassisches **IONOS-Linux-Webhosting mit PHP und MySQL/MariaDB**. Es wird keine andere Hostingplattform benötigt.

## 1. Voraussetzungen prüfen

- Unterstütztes PHP ab 8.2; empfohlen PHP 8.4 mit aktuellen Sicherheitsupdates des Hosters.
- PDO mit `pdo_mysql`, Sessions und JSON.
- MySQL 8 oder MariaDB ab 10.6 sowie die eigenen Datenbankzugangsdaten.
- HTTPS für die Domain und ein SFTP-Zugang oder der IONOS-Dateimanager.

IONOS ordnet die PHP-Version der Domain zu. Vor einer Änderung prüfen, ob die bestehende Vereinswebsite diese Version unterstützt. Die Anwendung funktioniert unter `/eisstock/` ohne URL-Rewrite-Regeln.

Offizielle Hilfen: [PHP-Version anzeigen oder ändern](https://www.ionos.de/hilfe/hosting/php-version-im-control-center-verwalten/aktive-php-version-anzeigen-oder-aendern), [MariaDB-Datenbank anlegen](https://www.ionos.de/hilfe/hosting/mysql-datenbank-einrichten/mysql-oder-mariadb-datenbank-im-ionos-konto-erstellen/), [unterstützte PHP-Versionen](https://www.php.net/supported-versions.php).

## 2. Dateien vorbereiten

`release/EisstockManager-1.6.0.zip` lokal entpacken. Es enthält `public`, `src`, `config`, `database`, `bin`, `docs`, `README.md`, `VERSION` und eine schützende `.htaccess`. Für eine vorhandene Installation stattdessen die [Updateanleitung für Version 1.6](UPDATES.md) verwenden.

Keine Dateien aus `.qa/`, `tests/` oder `entwurf/` hochladen. Diese enthalten ausschließlich lokale Prüfungen und den alten Designprototyp. Die bestehenden Dateien der Vereinswebsite bleiben an ihrem Platz. Vor Änderungen an einer vorhandenen Installation Dateien und Datenbank sichern.

## 3. Öffentliche und private Verzeichnisse anlegen

Empfohlene Aufteilung; der Name des bestehenden Websiteordners kann abweichen:

```text
Webspace-Basis/
  eisstock-private/          NICHT öffentlich über die Domain erreichbar
    .htaccess
    src/
    config/
    bin/
    database/
    docs/
    VERSION
  website/                  Bisheriges Zielverzeichnis von trappenberg.com
    ...bestehende Vereinswebsite...
    eisstock/               Inhalt des gelieferten public/-Ordners
      index.php
      boot.php
      .htaccess
      app-path.example.php
      api/
      assets/
```

1. `eisstock-private` möglichst außerhalb des Zielverzeichnisses der Domain anlegen.
2. `src`, `config`, `bin`, `database`, `docs`, `VERSION` und die **oberste** gelieferte `.htaccess` dorthin hochladen.
3. Im bestehenden Websiteordner `eisstock` anlegen.
4. Den **Inhalt** des gelieferten Ordners `public` einschließlich seiner eigenen `.htaccess` nach `website/eisstock` hochladen. `public` selbst wird nicht als zusätzlicher Unterordner eingefügt.

Die beiden `.htaccess`-Dateien haben unterschiedliche Aufgaben: Die oberste sperrt private Dateien; die Datei aus `public/` erlaubt die Anwendung und sperrt interne Pfad-Dateien.

### Falls kein Ordner außerhalb des Domainverzeichnisses möglich ist

Den privaten Ordner beispielsweise als `website/eisstock-private` anlegen und die oberste `.htaccess` darin unverändert verwenden. **Vor dem Eintragen echter Zugangsdaten** prüfen, dass `/eisstock-private/config/config.example.php` mit 403 abgewiesen wird. Ist der Zugriff erfolgreich, die Verzeichnissperre mit dem Hoster klären. Die Datenbankkonfiguration muss über HTTP unerreichbar bleiben.

## 4. Anwendungspfad verbinden

Im öffentlichen `website/eisstock` die Datei `app-path.example.php` nach `app-path.php` kopieren.

Für die empfohlene Struktur aus Schritt 3:

```php
<?php
return dirname(__DIR__, 2) . '/eisstock-private';
```

Für den geschützten privaten Ordner **innerhalb** des Websiteordners:

```php
<?php
return dirname(__DIR__) . '/eisstock-private';
```

Alternativ ist ein absoluter Dateisystempfad möglich. Hier gehört ein Serverpfad hinein, keine Webadresse. PHP-Dateien als UTF-8 ohne BOM speichern.

## 5. Datenbank und SQL-Import

1. Im IONOS-Konto „Hosting“ und den passenden Vertrag öffnen.
2. Unter „Datenbanken“ eine neue Datenbank anlegen oder eine dafür vorgesehene leere Datenbank auswählen.
3. Host, Datenbankname, Benutzer und Passwort aus dem IONOS-Konto übernehmen. Der Host ist häufig ein separater Datenbankserver.
4. Bei dieser Datenbank phpMyAdmin öffnen.
5. Die richtige Datenbank auswählen, „Importieren“ wählen und `database/schema.sql` importieren.
6. Prüfen, dass Tabellen wie `esm_tournaments`, `esm_matches` und `esm_users` vorhanden sind.

Das SQL legt keine Datenbank und keine Datenbankbenutzer an und löscht keine vorhandenen Tabellen. Bei einer Kollision mit vorhandenen `esm_`-Tabellen nicht erneut importieren, sondern prüfen, ob dort schon eine Installation liegt.

Offizielle Hilfe: [phpMyAdmin bei IONOS öffnen](https://www.ionos.de/hilfe/hosting/mysql-datenbank-fuer-web-projekt-verwenden/phpmyadmin-oeffnen-fuer-die-datenbankadministration/).

## 6. Private Konfiguration

Im privaten Ordner `config/config.example.php` nach `config/local.php` kopieren und die Datenbankwerte ersetzen. Die gelieferte Datei vollständig beibehalten; nur ihre Platzhalter ersetzen. Sonderzeichen in PHP-Strings korrekt maskieren, insbesondere enthaltene einfache Anführungszeichen und Backslashes.

Drei unterschiedliche zufällige Schlüssel erzeugen, lokal oder über SSH:

```text
php bin/generate-secrets.php
```

Im aktuellen Windows-Arbeitsordner ist auch eine portable Testlaufzeit vorhanden:

```powershell
& '.\.qa\runtime\php\php.exe' bin/generate-secrets.php
```

Die drei Werte als `app.secret`, `app.setup_token` und `app.registration_key` eintragen. Jeder besteht aus 64 zufälligen Hexadezimalzeichen. `registration_key` ist der dauerhafte Vereinsschlüssel für neue Spielleiter; nur an berechtigte Vereinsmitglieder weitergeben. Keine Werte aus Beispielen oder fremden Installationen übernehmen.

`require_https` auf IONOS auf **true** lassen. `secret` später beibehalten; nach der Kontoanlage wird nur `setup_token` entfernt.

Die private Konfiguration muss für PHP lesbar sein. Keine pauschalen Schreibrechte wie 777 vergeben. Turnierdaten liegen in der Datenbank; dafür benötigt die Anwendung keine beschreibbaren Projektdateien. PHP verwendet seinen vom Hoster vorgesehenen Sessionbereich.

## 7. Erstes Spielleiterkonto

1. `https://www.trappenberg.com/eisstock/` öffnen und „Spielleitung → Registrieren“ wählen.
2. Den Vereinsschlüssel aus `registration_key` eingeben. Nur für das erste Konto funktioniert zusätzlich der Einrichtungsschlüssel aus `setup_token`.
3. Einen Benutzernamen mit 3–80 Zeichen aus Buchstaben, Zahlen, Punkt, Unterstrich oder Bindestrich wählen.
4. Ein einzigartiges Passwort mit mindestens zwölf Zeichen vergeben und wiederholen. Sehr lange Passwörter sind auf 72 UTF-8-Bytes begrenzt.
5. „Registrieren“ wählen.
6. Danach in der privaten Konfiguration `setup_token` auf `''` setzen und diese Datei erneut hochladen.

Der einmalige Einrichtungsschlüssel ist ab dem ersten gespeicherten Konto automatisch gesperrt. Weitere Konten lassen sich jederzeit mit dem Vereinsschlüssel unter „Registrieren“ anlegen; „Anmelden“ bleibt daneben verfügbar. Es gibt kein Standardkonto und kein Standardpasswort. Gespeichert werden Passwort-Hashes.

Alle Spielleiterkonten dürfen die Turniere dieser Installation verwalten. Zusätzliche Konten sind mit dem Vereinsschlüssel oder dem privaten CLI-Werkzeug möglich. Passwortzurücksetzungen sind ebenfalls per CLI möglich; siehe [Kontoverwaltung und Updates](UPDATES.md).

## 8. Vereinslogo

Das bereitgestellte weiße Original-Logo ist bereits als `website/eisstock/assets/club-logo.svg` enthalten. Es wird unverändert verwendet. Bei fehlendem SVG wird alternativ `club-logo.png`, anschließend der Platzhalter angezeigt.

## 9. Vor dem ersten Turnier prüfen

1. Ein Testturnier mit vier Teams, zwei Bahnen und der gewünschten Durchgangszahl anlegen. Der Spielplan muss sechs Begegnungen in drei Runden enthalten.
2. Turnier starten und die Zuschaueradresse in einem privaten Browserfenster öffnen.
3. Einen Durchgang mit `3:0` auswählen, auf die Anzeige „Gespeichert“ warten und die automatische Anzeige im Zuschauerfenster abwarten. Ein eigener Klick zum Zwischenspeichern ist nicht mehr nötig.
4. Seite neu laden und prüfen, dass das Ergebnis erhalten bleibt.
5. Fehlende Durchgänge ausdrücklich mit `0:0` oder dem richtigen Ergebnis erfassen und die Begegnung abschließen.
6. Prüfen, dass die nächste Runde bis zum Abschluss beider Bahnen gesperrt bleibt.
7. Ein Ergebnis korrigieren und Tabelle sowie Zuschaueransicht prüfen.
8. Abmelden. Die Spielleitung muss wieder die Anmeldung zeigen.
9. Prüfen, dass private Konfiguration und `app-path.php` über HTTP nicht abrufbar sind.
10. Das Testturnier löschen; dafür ist der vollständige Turniername erforderlich.

Die Anwendung wurde lokal geprüft. PHP-Einstellungen, Pfade, Apache-Verzeichnissperren und Datenbankverbindung des eigenen IONOS-Vertrags werden mit diesen Schritten verifiziert.

## Fehler finden

- **Anwendungspfad nicht eingerichtet:** `app-path.php` und private Verzeichnisstruktur prüfen.
- **Anwendung noch nicht eingerichtet:** private `config/local.php` fehlt.
- **Konfiguration unvollständig:** `secret` fehlt, ist zu kurz oder enthält noch den Platzhalter.
- **Datenbank nicht erreichbar oder nicht eingerichtet:** Host, Name, Benutzer, Passwort, Import und PDO-Treiber prüfen. Die Referenz hilft bei der Suche im PHP-Fehlerprotokoll des Hosters; interne Fehler werden Besuchern nicht angezeigt.
- **HTTPS-Verbindung erforderlich:** mit `https://` aufrufen und Zertifikat prüfen.
- **403 auf der gesamten Anwendung:** Die `.htaccess` aus `public/` muss im öffentlichen Ordner liegen und `Require all granted` enthalten. Die oberste Sperrdatei gehört in den privaten Bereich.
- **500 unmittelbar nach Upload:** Dateipfade, PHP-Version, Fehlerprotokoll und erlaubte `.htaccess`-Direktiven des Tarifs prüfen.
- **Wiederholte Abmeldung:** Cookiepfad, HTTPS und Sessionbereich prüfen. Nach zwei Stunden ohne geschützten Zugriff oder spätestens nach zwölf Stunden ist eine erneute Anmeldung vorgesehen.
- **Konflikthinweis:** Jemand hat denselben Stand verändert. Dialog schließen und die aktuelle Begegnung erneut öffnen.

Für spätere Änderungen die [Updateanleitung](UPDATES.md) verwenden.

Für eine bestehende Installation mit Schema 1 bis 5 die [Migration auf Schema 6](UPDATES.md) durchführen; die vollständige schema.sql nicht erneut importieren.
