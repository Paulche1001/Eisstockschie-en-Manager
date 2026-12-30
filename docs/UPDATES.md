# Updates, Backups und Spielleiterkonten

## Auf Version 1.6.0 aktualisieren

Dieses Update benötigt Schema 6. Für eine vorhandene Installation mit Schema 5 liegen die Dateien in `release/IONOS-Update-1.6.0/`.

1. Außerhalb des Spielbetriebs die komplette Eisstock-Datenbank und beide Webspace-Ordner sichern.
2. In phpMyAdmin mit `SELECT schema_version FROM esm_meta WHERE id = 1` prüfen. Bei **5** einmal `006_groups.sql` importieren. Bei **6** ist die Datenbank bereits aktuell. Ältere Installationen zuerst in aufsteigender Reihenfolge mit den jeweils fehlenden Migrationen bis 5 aktualisieren. `schema.sql` ausschließlich für leere Neuinstallationen verwenden.
3. `IONOS-Privat-1.6.0.zip` direkt im bestehenden Ordner `/eisstock-privat` entpacken und Programmdateien überschreiben. `config/local.php` und `.htaccess` behalten.
4. `IONOS-Public-1.6.0.zip` direkt im bestehenden Ordner `/eisstock` entpacken. Dabei auch `api/index.php` aktualisieren. `app-path.php`, Logo und Zugriffsschutz beibehalten.
5. ZIP-Dateien auf dem Webspace entfernen, mit Strg+F5 neu laden und ein vorhandenes Turnier prüfen. In der Spielleitung bei „Neues Turnier“ den Modus „Gruppenphase mit Endrunde“ prüfen.

Während des Updates kann kurz der Hinweis zum Datenbankupdate erscheinen. Bei Problemen die zusammengehörigen Sicherungen von Datenbank und Programmdateien wiederherstellen.

## Auf Version 1.5.0 aktualisieren: TV-Ansicht

Version 1.5.0 enthält auch alle Änderungen aus Version 1.4 und verwendet weiterhin **Schema 5**. Gegenüber Version 1.4 gibt es keine neue Migration.

Die TV-Ansicht verwendet immer ein Querformat-Layout. Bei einem Hochformatfenster wird sie um 90° gedreht und passend eingepasst. Wenn unterstützt, fordert sie nach dem Öffnen zusätzlich eine native Querformat-Sperre an. Beim Schließen wird eine von der Anwendung gesetzte Orientierungssperre wieder freigegeben. Ohne native Unterstützung funktioniert die gedrehte Darstellung ebenfalls; das X bleibt in bedienbarer Größe an der Ecke der TV-Ansicht.

Die Update-Dateien liegen unter `release/IONOS-Update-1.5.0/`:

1. Außerhalb laufender Ergebniseingaben Programmdateien und Datenbank sichern.
2. **Wenn noch Version 1.3 mit Schema 4 installiert ist:** `005_match_colors.sql` genau einmal in die bestehende Eisstock-Datenbank importieren. **Wenn bereits Version 1.4 mit Schema 5 installiert ist:** diesen Schritt überspringen, die Migration nicht erneut ausführen. Die vollständige `schema.sql` bleibt ausschließlich für Neuinstallationen bestimmt.
3. `IONOS-Privat-1.5.0.zip` in `/eisstock-privat` hochladen, dort entpacken und Programmdateien überschreiben. Den bestehenden Ordner samt `config/local.php`, Schlüsseln und `.htaccess` beibehalten.
4. `IONOS-Public-1.5.0.zip` in `/eisstock` entpacken und `index.php`, `assets/app.js` sowie `assets/styles.css` überschreiben. Die bestehende `app-path.php` bleibt erhalten.
5. Hochgeladene ZIP-Dateien löschen und mit Strg+F5 neu laden. Die Assetkennung lautet jetzt `v=17`.
6. In der Live-Ansicht oben rechts neben der Überschrift auf das Vollbild-Symbol klicken. Die aktuellen Spiele einschließlich Teamfarben und Startteam, die nächsten Paarungen und die Tabelle beziehungsweise Platzierungen müssen ohne Scrollen sichtbar sein. In dieser Ansicht ist nur das X zum Schließen bedienbar.

Die TV-Ansicht fordert den Browser-Vollbildmodus an, soweit der Browser dies erlaubt, und funktioniert auch ohne diese Freigabe innerhalb des Browserfensters. Sie ist zusätzlich über `?ansicht=tv&turnier=ID` direkt aufrufbar. Beim Neuladen und beim Abschluss des angezeigten Turniers bleibt die TV-Darstellung bestehen. Das X führt zurück in die normale Ansicht.

Ergebnisse aktualisieren sich wie in der Live-Ansicht. Bei einem Verbindungsfehler bleibt der letzte Stand stehen und ein Hinweis erscheint; nach Wiederverbindung verschwindet er wieder. Ausgeblendete Ergebnisse werden weder als Punkte noch als Wertung dargestellt. Die TV-Ansicht verwendet ausschließlich die öffentliche Leseschnittstelle und führt keine Schreibaktionen aus.

Die Darstellung passt Spalten, Schriftgröße und Skalierung automatisch an, sodass alle Daten auf einer Seite bleiben. Bei großen Team- und Bahnzahlen sowie langen Teamnamen wird die Schrift kleiner. Eine echte TV-Hardware wurde nicht getestet; die Browseransicht wurde bei 720p, 1080p und 4K überprüft.

## Von Version 1.3.0 auf 1.4.0: Durchgangsschritte, Farben und Rundenvorschau

Version 1.4.0 benötigt Schema 5. Vorhandene Turniere, Ergebnisse, Konten und Startreihenfolgen bleiben erhalten. Die neuen Farbwerte sind zunächst neutral.

Das erstgenannte Team beginnt den ersten Durchgang. Danach wechselt der Beginn nach jedem erfassten Durchgang, einschließlich 0:0 und K.-o.-Entscheidungsdurchgängen. Die Eingabe nennt das Startteam des angezeigten Durchgangs; die laufenden Spielkarten zeigen den Beginn des nächsten fehlenden Durchgangs. Wenn kein weiterer Durchgang vorgesehen ist, erscheint „Alle Durchgänge erfasst“. Das Startteam bleibt auch bei ausgeblendeten Punkten als Spielinformation sichtbar. Für den Wechsel ist keine weitere Datenbankmigration nötig.

Die Spielleitung zeigt keinen Pausieren-Button mehr. Die laufende Statuszeile enthält nur „Runde X von Y“. Die Ergebnis-Sichtbarkeit steht direkt über „Spielplan & Ergebniskorrekturen“. Für bereits pausierte Bestandsturniere bleibt „Turnier fortsetzen“ erreichbar.

Archivkarten öffnen jetzt eine eigene Turnierdetailseite. Der Reiter „Abgeschlossene Turniere“ bleibt aktiv, oben links führt „Zurück zur Übersicht“ wieder zu allen abgeschlossenen Turnieren. Tabelle beziehungsweise Platzierungen, Turnierbaum und sämtliche Begegnungen stehen gemeinsam auf dieser Seite. Neuladen und direkte Links erhalten die Detailansicht; verborgene Ergebnisse bleiben gesperrt.

Die Tabelle passt sich auf dem Handy so an, dass Platz, Team, Spiele, Siege und Punkte ohne seitliches Scrollen sichtbar bleiben. Lange Teamnamen werden umgebrochen. Das gilt für die Live-Tabelle, die Tabellenansicht und die Abschlusstabelle im Archiv.

Die Update-Dateien für eure Subdomain liegen in `release/IONOS-Update-1.4.0/`:

1. Außerhalb laufender Ergebniseingaben Programmdateien und Datenbank sichern.
2. In der vorhandenen Eisstock-Datenbank mit **Schema 4** die Datei `005_match_colors.sql` genau einmal importieren. Sie ergänzt zwei optionale Farbspalten und setzt die Schemaversion auf 5. Bei älteren Versionen zuerst die noch fehlenden Migrationen 002, 003 und 004 übernehmen. **Die vollständige `schema.sql` nicht erneut importieren.**
3. `IONOS-Privat-1.4.0.zip` in `/eisstock-privat` hochladen, dort entpacken und Programmdateien überschreiben. Den bestehenden Ordner beibehalten: Das Update-ZIP enthält keine eigene Datenbankkonfiguration. `config/local.php`, vorhandene Schlüssel und die private `.htaccess` bleiben erhalten.
4. `IONOS-Public-1.4.0.zip` in `/eisstock` entpacken und `index.php`, `assets/app.js` sowie `assets/styles.css` überschreiben. Die bestehende `app-path.php` bleibt erhalten.
5. ZIP-Dateien anschließend vom Webspace löschen, Seite mit Strg+F5 neu laden. Die Assetkennung lautet jetzt `v=13`. Während Schema- und Dateiaustausch ist die Anwendung kurz nicht verfügbar.
6. Einen laufenden Testcup öffnen: Über das kleine Farbicon am Teamkreis eine Farbe wählen und die Anzeige im Zuschauerfenster prüfen. Eine Begegnung öffnen, Durchgang 1 erfassen und mit „Durchgang abschließen“ speichern und schließen. Beim nächsten Öffnen muss Durchgang 2 erscheinen. Nach Abschluss der aktuellen Turnierrunde müssen die neuen Paarungen wieder neutrale Kreise haben.

Alternativ mit SSH die neuen Programmdateien übertragen und `php bin/upgrade.php` im privaten Ordner ausführen. Das Werkzeug erzeugt vor dem Upgrade eine SQL-Sicherung und kann unterbrochene Spaltenergänzungen fortsetzen. Lokal übernimmt `node tools/local-dev.cjs` das Upgrade nach einer Sicherung unter `.qa/backups/before-v5-…sql`.

Farben gelten für eine Begegnung, nicht dauerhaft für ein Team. Frühere Farbzuordnungen bleiben bei den früheren Begegnungen gespeichert. Änderungen sind auf die aktuelle laufende oder pausierte Turnierrunde und die angemeldete Spielleitung begrenzt. Die Farben sind auch bei ausgeblendeten Punkten sichtbar. Beim Erzeugen einer neuen Runde übernimmt die Anwendung keine Farben aus früheren Begegnungen.

Die Ergebniseingabe zeigt nur einen Durchgang gleichzeitig. Nach der Punktauswahl speichert „Durchgang abschließen“ den laufenden Durchgang und schließt das Fenster. Für den nächsten Durchgang wird „Ergebnis eintragen“ erneut geöffnet; die Anwendung zeigt dann den ersten fehlenden Durchgang. Zurückgehen für Korrekturen bleibt möglich. Am letzten Durchgang wird die Begegnung ausdrücklich abgeschlossen. Bei K.-o.-Gleichstand folgt ein eigener Entscheidungsdurchgang. Bereits abgeschlossene Ergebnisse werden weiterhin erst mit „Korrektur speichern“ geändert.

## Von Version 1.2.x auf 1.3.0: Startrecht und automatisches Speichern

Version 1.3.0 benötigt Schema 4. Bestehende Turniere, Konten, Ergebnisse und bereits festgelegte Teamreihenfolgen bleiben erhalten. Nur neu erzeugte Spielpläne erhalten die ausgeglichene Startverteilung. Bei vorbereiteten alten Cups vor dem Start „Spielplan neu erstellen“ wählen; laufende Turniere werden nicht umgeordnet.

Für eure Subdomain `eisstock.trappenberg.com` liegen die Dateien in `release/IONOS-Update-1.3.0/` bereit:

1. Außerhalb laufender Ergebniseingaben zunächst die Datenbank in phpMyAdmin exportieren und die bisherigen Anwendungsdateien sichern.
2. In der bestehenden Eisstock-Datenbank mit **Schema 3** die Datei `004_starting_order.sql` aus diesem Updateordner genau einmal importieren. Sie ergänzt die Startreihenfolge; sie löscht keine Ergebnisse. Bei Schema 1 oder 2 zuerst die fehlenden Migrationen 002 und 003 ausführen. **Die vollständige `schema.sql` niemals in die bestehende Datenbank importieren.**
3. `IONOS-Privat-1.3.0.zip` in `/eisstock-privat` hochladen und direkt dort entpacken. Das Überschreiben der Programmdateien bestätigen. Die ZIP enthält keine `config/local.php` und ersetzt weder Datenbankpasswort noch Anwendungsschlüssel.
4. `IONOS-Public-1.3.0.zip` in `/eisstock` hochladen und direkt dort entpacken. `index.php`, `assets/app.js` und `assets/styles.css` überschreiben. Es wird kein zusätzliches `public`-Unterverzeichnis angelegt. `app-path.php` bleibt erhalten.
5. Beide ZIP-Dateien nach dem Entpacken vom Webspace löschen. Anwendung neu laden; die Assetkennung ist jetzt `v=5`. Während Schema- und Dateiaustausch kann die Anwendung kurz einen Updatehinweis zeigen.
6. Bei einem neuen Testcup den Spielplan erzeugen. Das erstgenannte Team und die Zeile „… beginnt“ müssen übereinstimmen. Einen Durchgang auswählen und auf „Gespeichert“ warten; der Dialog bleibt offen. Nach dem Schließen und erneuten Öffnen muss der Wert erhalten sein. Erst mit „Begegnung abschließen“ wird das Spiel beendet.

**Mit SSH:** Alternativ nach Sicherung die neuen Dateien übernehmen und aus `/eisstock-privat` `php bin/upgrade.php` ausführen. Dieses Werkzeug erzeugt eine private SQL-Sicherung und führt die fehlenden Schritte bis Schema 4 aus. Ein erneuter Aufruf und das Fortsetzen nach einer bereits hinzugefügten Spalte sind abgesichert. Der SQL-Import über phpMyAdmin ist dagegen für einmalige Ausführung gedacht.

Die neue Startreihenfolge ändert nur die Anzeige: Die erstgenannte Mannschaft beginnt, ihre Punkte stehen links. Intern bleiben Paarungen kanonisch gespeichert, und die Punkte werden beim Lesen und Speichern entsprechend zugeordnet. Im K.-o.-Modus werden frühere Anfänge berücksichtigt; bei gleicher Bilanz wird gelost. Wegen Ausscheiden und Freilosen kann dort nicht jedes Team gleich viele Anfänge haben.

Das automatische Speichern gilt für laufende Begegnungen. Abgeschlossene Ergebnisse werden erst mit „Korrektur speichern“ geändert. Bei einem Übertragungsfehler bleiben die ausgewählten Punkte im offenen Dialog und können erneut gesendet werden. Bei konkurrierenden Änderungen wird nichts überschrieben: Eingabe schließen, aktuellen Stand öffnen und Korrektur prüfen.

## Von Version 1.2.0 auf 1.2.1: Oberfläche aufräumen

Die Ansichten verwenden kurze Überschriften und weniger Begleittext. Die Uhrzeit und der erfolgreiche Verbindungsstatus entfallen; bei Verbindungsproblemen erscheint weiterhin ein Hinweis. Doppelte Rundenangaben in der Vorschau und die wiederholte Archivüberschrift entfallen.

Für die bereits eingerichtete Subdomain `eisstock.trappenberg.com`:

1. Die bisherigen Dateien `/eisstock/index.php` und `/eisstock/assets/app.js` lokal sichern.
2. `release/IONOS-Oberflaeche-1.2.1.zip` in den IONOS-Ordner `/eisstock` hochladen und dort entpacken. Das Überschreiben von `index.php` und `assets/app.js` bestätigen. Das Paket enthält genau diese beiden Dateien, ohne zusätzliches `public`-Verzeichnis.
3. Das ZIP nach dem Entpacken vom Webspace löschen und die Anwendung neu laden. Die Assetkennung ist jetzt `v=4`.
4. Live-Spiele, Spielplan, Tabelle, Archiv und Anmeldung ansehen.

Private Dateien in `/eisstock-privat`, Datenbankzugang, Vereinsschlüssel und `app-path.php` benötigen keine Änderung. Es gibt keine Datenbankmigration für dieses Update. **Keine SQL-Datei erneut importieren.** Das vollständige Paket `EisstockManager-1.2.1.zip` ist zusätzlich für Neuinstallationen verfügbar.

## Von Version 1.1 auf 1.2: Schema 2 → 3

1. Programmdateien und Datenbank sichern und laufende Ergebniseingaben beenden.
2. Neue Dateien der Version 1.2 übernehmen, insbesondere `src`, `public` und `database/migrations`. Bestehende Konfiguration und Anwendungspfad beibehalten.
3. **Mit SSH:** Im privaten Verzeichnis `php bin/upgrade.php` ausführen. Es sichert die Datenbank und führt alle noch fehlenden Migrationen bis Schema 3 aus.
4. **Ohne SSH:** Bei Schema 2 die Datei `database/migrations/003_configurable_ends.sql` genau einmal über phpMyAdmin importieren. Bei Schema 1 zunächst Migration 002, danach 003 ausführen. Die vollständige `schema.sql` bleibt ausschließlich für neue Installationen bestimmt.
5. Browser neu laden. Einen neuen Cup mit beispielsweise fünf Durchgängen anlegen und prüfen, dass fünf Eingaben erforderlich sind und alle Punkte zählen.

Die Aktualisierung ergänzt `ends_per_match` mit Standardwert 3. Bestehende Cups einschließlich K.-o.-Entscheidungsdurchgängen bleiben erhalten. Es werden keine Ergebnisse gelöscht. Die Durchgangszahl lässt sich nach Turnierstart nicht ändern.

Beim lokalen Start über `node tools/local-dev.cjs` werden Schema 1 und 2 automatisch nach einer Sicherung auf Schema 3 aktualisiert. Die private Sicherung liegt unter `.qa/backups/before-v3-…sql`. Die IONOS-Datenbank wird dabei nicht berührt.

## Von Version 1.0 auf 1.1: Schema 1 → 2

Bestehende Turniere und Spielleiter bleiben erhalten. Die neuen Felder verwenden standardmäßig „Jeder gegen jeden“ und sichtbare Ergebnisse.

1. Dateien und Datenbank sichern und laufende Eingaben beenden.
2. Neue Dateien aus Version 1.1 übernehmen, insbesondere `src`, `database/migrations` und `public`; eigene Konfiguration und Anwendungspfad beibehalten.
3. **Mit SSH:** Im privaten Anwendungsverzeichnis `php bin/upgrade.php` ausführen. Das Werkzeug erzeugt vorab eine private SQL-Sicherung unter `backups/` und aktualisiert das Schema. Ein erneuter Aufruf ist sicher.
4. **Ohne SSH:** Nach vollständiger phpMyAdmin-Sicherung die Datei `database/migrations/002_modes_visibility_bracket.sql` genau einmal in die vorhandene Datenbank importieren. Bei einem abgebrochenen Import nicht blind erneut beginnen, sondern das idempotente CLI-Werkzeug verwenden oder die Sicherung wiederherstellen.
5. Mit `php bin/generate-secrets.php` einen neuen Zufallswert erzeugen und nur dessen `registration_key` in `config/local.php` ergänzen. Bestehenden `secret` und Datenbankzugang beibehalten. Den Vereinsschlüssel an berechtigte Spielleiter weitergeben.
6. Anmeldung, Turnierarchiv und einen neuen Testcup in beiden Modi prüfen. Der Original-Logo-SVG ist enthalten.

Beim Start über `node tools/local-dev.cjs` wird die eigene lokale Entwicklungsdatenbank automatisch gesichert und aktualisiert. Die Sicherung liegt unter `.qa/backups/`; der lokale Vereinsschlüssel steht im Startterminal. Gespeicherte lokale Turniere werden nicht zurückgesetzt. Die IONOS-Datenbank wird dadurch nicht verändert.

## Sicherung

Vor jedem Update private Konfiguration, `public/app-path.php`, originales Logo, eingesetzte Programmdateien und einen vollständigen SQL-Export der `esm_`-Tabellen sichern. Den Datenbankexport in phpMyAdmin ausführen. Sicherungen geschützt und nicht in einem öffentlichen Websiteordner ablegen.

## Update einspielen

1. Eine Zeit außerhalb eines laufenden Turniers wählen. Während des Austauschs keine Ergebnisse eingeben.
2. Sicherungen erstellen und die Hinweise der neuen Version lesen.
3. Das neue Paket lokal entpacken. Privaten Anwendungscode nach `eisstock-private/src` und öffentliche Dateien in den bestehenden `/eisstock/`-Ordner übertragen. Neue private Werkzeuge und Dokumentation ebenfalls übernehmen.
4. `config/local.php`, `app-path.php` und `assets/club-logo.png` beibehalten. Der Paketierungsprozess liefert diese lokalen Dateien nicht mit.
5. Neue Konfigurationsoptionen anhand der Beispieldatei ergänzen, ohne eigene Werte zu ersetzen.
6. Nur ausdrücklich mitgelieferte Migrationen für den jeweiligen Versionssprung ausführen. **`schema.sql` ist ausschließlich für die Erstinstallation und wird bei Updates nicht erneut importiert.** Version 1.5.0 verwendet Schema 5. Die Migrationen 002, 003, 004 und 005 sind im Paket enthalten.
7. Beide `.htaccess`-Dateien an ihren vorgesehenen Orten aktualisieren, falls sich deren Inhalt geändert hat.
8. Zuschaueransicht, Anmeldung, Spielplan und Tabelle kontrollieren. Bei CSS-/JavaScript-Änderungen den Browser neu laden; neue Veröffentlichungen müssen ihre Assetversionskennung erhöhen.
9. Erst nach erfolgreicher Prüfung die Nutzung wieder aufnehmen.

Bei einem Fehler vorherige Programmdateien zurückspielen. Nach einer Datenbankmigration zusätzlich die passende Datenbanksicherung wiederherstellen. Dateien und Datenbankschema müssen zusammenpassen.

## Zusätzliche Konten und Passwortzurücksetzung

Die Oberfläche bietet immer „Anmelden“ und „Registrieren“. Mit dem dauerhaften Vereinsschlüssel lassen sich weitere Konten registrieren. Der einmalige Einrichtungsschlüssel funktioniert nur für das erste Konto. Mit dem privaten CLI-Werkzeug lassen sich zusätzliche Konten anlegen oder Passwörter zurücksetzen. Der Benutzername darf als Argument übergeben werden, das Passwort nur über die Standardeingabe.

Unter Windows mit PowerShell und konfigurierter PHP-Laufzeit:

```powershell
.\bin\user.ps1 -Action create -Username zweite.spielleitung -PhpPath 'C:\Pfad\zu\php.exe'
.\bin\user.ps1 -Action reset -Username spielleitung -PhpPath 'C:\Pfad\zu\php.exe'
```

Das Werkzeug fragt das Passwort verdeckt und zweimal ab. Es wird nicht als Prozessargument übergeben. `config/local.php` muss für die gewählte Datenbank eingerichtet sein.

Unter Linux/SSH mit Bash, aus dem privaten Anwendungsverzeichnis:

```bash
read -r -s -p 'Neues Passwort: ' esm_password
printf '\n'
printf '%s\n' "$esm_password" | php bin/user.php reset spielleitung
unset esm_password
```

Für ein zusätzliches Konto `reset` durch `create` ersetzen. Auf IONOS gegebenenfalls den zum Vertrag passenden PHP-CLI-Befehl statt `php` verwenden. Keine Passwörter direkt in Shellbefehle oder die Shellhistorie schreiben. Alle Spielleiterkonten haben dieselben Verwaltungsrechte.

Ohne SSH kann eine mit PHP/SQL vertraute Person einen neuen Hash lokal mit `password_hash()` erzeugen und in phpMyAdmin ausschließlich `password_hash` des betroffenen Kontos aktualisieren. Niemals ein Klartextpasswort in dieses Feld schreiben.

## Bestehende Sitzungen

Beim Abmelden wird die Session-ID erneuert. Sitzungen laufen nach dem konfigurierten Leerlauf und spätestens nach zwölf Stunden ab. Ein Passwortwechsel entzieht bestehenden Sitzungen die Berechtigung beim nächsten geschützten Zugriff. Zum Sperren eines Kontos in `esm_users` dessen `active` auf `0` setzen; auch das wird bei geschützten Zugriffen geprüft.

## Neues Paket erstellen

Im Windows-Projektordner `bin/package.ps1` ausführen. Das Ergebnis liegt unter `release/EisstockManager-VERSION.zip`. Der Prozess nimmt Anwendungscode und Dokumentation auf und schließt Testdaten, echte Konfiguration, lokale Pfad-Datei, eigene PNG-Logodateien, Browserprofile und Testlaufzeiten aus. Das bereitgestellte Original-SVG gehört zum Anwendungscode und wird mitgeliefert. Das ZIP enthält keinen vorinstallierten Spielleiter und keine Standardzugangsdaten.
