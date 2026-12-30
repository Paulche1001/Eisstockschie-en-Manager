# Eisstockturnier-Manager · SSC Trappenberg

Version **1.6.0**: PHP-/MySQL-Webanwendung im abgestimmten Vereinsdesign, vorbereitet für die Subdomain `https://eisstock.trappenberg.com/` oder einen Unterpfad.

## Neu in Version 1.6

„Gruppenphase mit Endrunde“ unterstützt 8, 10 und 12 Teams. Mit „Gruppen auslosen“ wird der Spielplan gespeichert. Vor dem Start kann neu ausgelost werden.

| Teams | Gruppen | Endrunde | Spiele | Runden auf zwei Bahnen |
|---|---|---|---|---|
| 8 | 2 × 4 | Halbfinale über Kreuz und alle Platzierungsspiele | 18 | 9 |
| 10 | 2 × 5 | Gleiche Gruppenplätze spielen gegeneinander | 25 | 13 |
| 12 | 3 × 4 | Gruppensieger und bester Zweiter im Halbfinale, alle Plätze werden ausgespielt | 26 | 13 |

In jeder Gruppe zählen Siege und dann Punkte aus abgeschlossenen Spielen. Bei zwölf Teams zählt für die Vorrundenrangliste zuerst der Gruppenplatz. Vollständige Gleichstände löst die Spielleitung nach der Gruppenphase über „Gleichstand entscheiden“ auf. Die Endrunde startet nach Prüfung der Paarungen. Bei Gleichstand in einem Endrundenspiel den Sieger des Stechens auswählen. Der Punktestand bleibt erhalten.

Bei einer Korrektur werden abhängige Spiele neu besetzt. Hat ein betroffenes Spiel schon begonnen, zeigt die Anwendung die betroffenen Ergebnisse vor dem Zurücksetzen. Nach Bestätigung geht es bei der frühesten betroffenen Runde weiter. Ein bereits archiviertes Turnier wird dafür wieder geöffnet.

## Neu in Version 1.5

- Die TV-Ansicht bleibt im Querformat. Bei Hochformatfenstern wird die gesamte Darstellung passend um 90° gedreht; der Schließen-Button bleibt erreichbar.
- In der Live-Ansicht öffnet ein Vollbild-Symbol eine TV-Ansicht mit aktuellen Spielen, nächsten Paarungen und Tabelle beziehungsweise Platzierungen.
- Die Darstellung füllt eine Bildschirmseite ohne Scrollen. Schrift und Anordnung passen sich Auflösung und Datenmenge an; bei sehr großen Turnieren werden die Informationen entsprechend kleiner dargestellt.
- In der TV-Ansicht ist nur das X zum Schließen bedienbar. Der Browser-Vollbildmodus wird angefordert, sofern er verfügbar ist; andernfalls füllt die Anzeige das Browserfenster.
- Live-Daten aktualisieren sich automatisch, auch nach Wiederverbindung. Ausgeblendete Ergebnisse bleiben verborgen. Die TV-Ansicht bleibt beim Neuladen und beim Turnierabschluss geöffnet.
- Keine neue Datenbankmigration gegenüber Version 1.4: Schema 5 bleibt bestehen.

## Neu in Version 1.4

- Handytabellen zeigen alle fünf Spalten ohne seitliches Scrollen. Lange Teamnamen werden vollständig umgebrochen; Spaltenbreiten und Abstände passen sich schmalen Bildschirmen an.
- Das erstgenannte Team beginnt den ersten Durchgang; danach wechseln sich die Teams nach jedem Durchgang ab, auch in K.-o.-Entscheidungsdurchgängen. Eingabe und Spielkarten zeigen das aktuelle Startteam.
- Abgeschlossene Turniere öffnen eine eigene Detailseite mit Abschlusstabelle beziehungsweise Platzierungen und allen Ergebnissen. Der Archiv-Reiter bleibt aktiv; „Zurück zur Übersicht“ führt zu allen abgeschlossenen Turnieren.
- Vereinfachte Spielleitung ohne Pausieren-Button und ohne freie Bahnanzahl in der Statuszeile. Die Ergebnis-Sichtbarkeit steht direkt über dem Spielplan.
- Die Ergebniseingabe zeigt jeweils nur einen Durchgang. Nach der Punktauswahl mit „Durchgang abschließen“ speichern und das Fenster schließen. Beim nächsten Öffnen folgt der erste fehlende Durchgang. Zurückgehen für Korrekturen bleibt möglich.
- Die Spielleitung kann über das Farbicon am Teamkreis Grün, Pink, Gelb oder Blau wählen. Farben werden pro Begegnung gespeichert, sind für Zuschauer sichtbar und werden nicht in die nächste Runde übernommen. Neue Begegnungen beginnen neutral.
- Unter den Teams erscheint beim Erstellen und Bearbeiten eine laufende Vorschau der Turnierrunden. Sie berücksichtigt Teamzahl, Bahnen und Modus einschließlich Freilosen und Spiel um Platz 3.
- Schema 5 ergänzt zwei optionale Teamfarben. Bestehende Spielpläne und Ergebnisse bleiben erhalten.

## Neu in Version 1.3

- Die erstgenannte Mannschaft beginnt; unter den Spielkarten steht „Teamname beginnt“.
- Neue Jeder-gegen-jeden-Spielpläne verteilen die Anfänge pro Team exakt gleich oder mit höchstens einem Unterschied. Im K.-o.-Modus beginnt bei unterschiedlicher Bilanz das Team mit weniger Anfängen im Verhältnis zu seinen Spielen; bei Gleichstand entscheidet das Los. Wegen unterschiedlicher Spielzahlen ist dort keine exakt gleiche Gesamtzahl garantiert.
- Punkte einer laufenden Begegnung werden nach der Auswahl automatisch gespeichert. Der Dialog bleibt offen und zeigt den Speicherstatus. Bei einem Fehler bleibt die Auswahl erhalten; ein erneuter Speicherversuch ist möglich.
- Der Abschluss einer Begegnung und spätere Korrekturen abgeschlossener Ergebnisse werden weiterhin ausdrücklich bestätigt.
- Schema 4 speichert die Startreihenfolge unabhängig von der internen Punktezuordnung. Bestehende Spielpläne und Ergebnisse bleiben erhalten. Vorbereitete alte Spielpläne vor dem Start neu erstellen, um die ausgeglichene Verteilung zu übernehmen.

## Neu in Version 1.2.1

- Aufgeräumte Ansichten mit kurzen Überschriften; Slogans und doppelte Hinweise entfallen.
- Keine laufende Uhrzeit oder Verbindungsanzeige im Normalbetrieb. Bei Verbindungsfehlern bleibt ein sichtbarer Hinweis erhalten.
- Die nächste Runde wird im Vorschaukasten nur einmal genannt. Das Archiv beginnt direkt mit den Turnierkarten.
- Für das Update von 1.2.0 werden nur `public/index.php` und `public/assets/app.js` ausgetauscht; die Datenbank bleibt auf Schema 3.

## Neu in Version 1.2

- Kompakter Header mit Original-Logo und gelber Hauptüberschrift; die zusätzlichen Vereins-, Datums- und Sloganzeilen entfallen.
- Beim Erstellen und vor dem Start unter „Turnier bearbeiten“ zwischen 1 und 30 regulären Wertungsdurchgängen pro Begegnung wählen. Standard sind drei Durchgänge; die Einstellung gilt für alle Begegnungen des Cups.
- Ergebniseingabe, Gesamtpunkte und Tabellenwertung berücksichtigen die gewählte Anzahl. Im K.-o.-Modus beginnen Entscheidungsdurchgänge erst nach dieser Anzahl und nur bei Gleichstand.
- Bestehende Cups behalten drei reguläre Durchgänge und ihre gespeicherten Ergebnisse. Für ältere Installationen liegt eine Migration auf Schema 3 bei.

## Neu in Version 1.1

- Originales SSC-Trappenberg-Logo eingebunden.
- Vor Turnierstart zwischen „Jeder gegen jeden“ und K.-o. mit zufälliger Auslosung, Freilosen und Spiel um Platz 3 wählen.
- Im K.-o.-Modus zusätzliche Entscheidungsdurchgänge bis zum Sieger. Siegerwechsel sind gesperrt, sobald die nächste K.-o.-Stufe läuft; Punktkorrekturen mit gleichem Sieger bleiben möglich.
- Öffentliche Ergebnisse samt Tabelle und Turnierbaum ausblenden und später gezielt veröffentlichen. Die Spielleitung sieht weiterhin alles; die öffentliche API liefert keine verborgenen Punktestände.
- Eigener Reiter „Abgeschlossene Turniere“ mit Vorschaukarten und Detailansichten. Der obere Auswahlbereich enthält nur aktuelle Cups.
- Jederzeit zwischen Anmelden und Registrieren wechseln. Weitere Spielleiter registrieren sich mit dem Vereinsschlüssel.

## Funktionsumfang

- Öffentliche Live-Spiele, Tabelle, vollständiger Spielplan, spielfreie Teams und Turnierarchiv.
- Geschützte Spielleitung mit sicherer Ersteinrichtung und Anmeldung.
- Turniere mit Datum, 2–64 Teams und 1–32 Bahnen anlegen und vor dem Start bearbeiten.
- Automatischer Jeder-gegen-jeden-Spielplan ohne doppelte Paarungen oder gleichzeitige Teameinsätze. Er berücksichtigt die Bahnkapazität und verteilt Wartezeiten und Bahnnutzung möglichst gleichmäßig.
- Gemeinsame Runden starten und abschließen. Die nächste Runde bleibt bis zum Abschluss aller aktuellen Begegnungen gesperrt.
- Wählbare Anzahl regulärer Wertungsdurchgänge je Begegnung (im K.-o.-Modus bei Gleichstand zusätzliche Entscheidungsdurchgänge): nur `0:0`, `3:0`, `5:0`, `6:0` und umgekehrt.
- Zwischenstände speichern, Begegnungen abschließen und frühere Ergebnisse korrigieren.
- Im Modus „Jeder gegen jeden“ Tabelle nach Siegen und Gesamtpunkten, mit geteilten Plätzen bei vollständigem Gleichstand. Im K.-o.-Modus entscheiden Finale und Spiel um Platz 3.
- Teamnamen ändern und Bahnen vor der ersten Ergebniseingabe einer Begegnung zuordnen beziehungsweise tauschen.
- Dauerhafte MySQL-/MariaDB-Speicherung, Korrekturvermerke und Schutz vor überschriebenen parallelen Eingaben.
- Live-Abfrage ungefähr alle fünf Sekunden mit HTTP 304 für unveränderte Stände. Ausgeblendete Browserseiten pausieren ihre Abfragen.

## Installation

**[Schritt-für-Schritt-Anleitung für IONOS](docs/IONOS.md)**

Das Skript `bin/package.ps1` erstellt das Installationspaket unter `release/EisstockManager-1.6.0.zip`. Die [Updateanleitung](docs/UPDATES.md) beschreibt die getrennten IONOS-Updatepakete. Lokale Installationskopien und ältere ZIP-Dateien in `release/` können echte Zugangsdaten enthalten. Halte `release/`, `.qa/` und `config/local.php` privat.

Voraussetzungen: unterstütztes PHP ab 8.2, empfohlen PHP 8.4 mit aktuellen Sicherheitsupdates; PDO mit `pdo_mysql`, JSON und Sessions; MySQL 8 oder MariaDB ab 10.6; HTTPS. Der produktive Betrieb benötigt weder Node.js noch Composer noch einen dauerhaft laufenden Prozess. Lokal geprüft mit PHP 8.4.28 und MariaDB 11.4.14; MySQL 8 wurde nicht separat ausgeführt.

## Lokal starten

### Mit der portablen Windows-Laufzeit in VS Code

Der Starthelfer setzt Node.js und eine lokal eingerichtete PHP-/MariaDB-Laufzeit unter `.qa/runtime/` voraus. Für einen frischen GitHub-Download verwende die Anleitung für eine eigene PHP-/MySQL-Installation weiter unten.

Mit der portablen Laufzeit im VS-Code-Menü **Terminal → Aufgabe ausführen → Eisstockmanager lokal starten** wählen. Alternativ im integrierten Terminal `node tools/local-dev.cjs` ausführen. Anschließend `http://127.0.0.1:8080/` im Browser öffnen.

Beim Start zeigt das Terminal den lokalen Vereinsschlüssel. Unter „Spielleitung → Registrieren“ damit ein eigenes Konto anlegen; beim ersten Konto funktioniert auch der Einrichtungsschlüssel. Danach mit dem gewählten Benutzernamen und Passwort anmelden. Der Starthelfer verwendet eine eigene lokale Entwicklungsdatenbank, getrennt von den automatisierten Prüfdaten und einer IONOS-Konfiguration. Gespeicherte Turniere bleiben beim Neustart erhalten. **Strg+C** im Startterminal beendet die selbst gestarteten Server.

Die lokalen Werkzeuge und Dateien unter `.qa/` sind nicht im Upload-Paket enthalten. `entwurf/index.html` bleibt die ursprüngliche Designvorschau; die PHP-Anwendung wird über die lokale HTTP-Adresse geöffnet.

Die Startaufgabe ist in `.vscode/tasks.json` definiert; Hintergrund zur Bedienung: [VS-Code-Aufgaben](https://code.visualstudio.com/docs/debugtest/tasks).

### Mit einer eigenen PHP-/MySQL-Installation

1. Eine eigene leere MySQL-/MariaDB-Datenbank anlegen und `database/schema.sql` importieren.
2. `config/config.example.php` nach `config/local.php` kopieren und die eigenen Datenbankzugangsdaten eintragen.
3. Mit `php bin/generate-secrets.php` drei zufällige Schlüssel erzeugen und als `secret`, `setup_token` und `registration_key` eintragen.
4. Ausschließlich für lokale HTTP-Aufrufe `require_https` auf `false` setzen.
5. Im Projektordner starten: `php -S 127.0.0.1:8080 -t public`.
6. `http://127.0.0.1:8080/` öffnen und unter „Spielleitung → Registrieren“ das erste Konto einrichten. Danach den Einrichtungsschlüssel aus der Konfiguration entfernen.

PHPs eingebauter Webserver ist für die Entwicklung bestimmt. Auf IONOS übernimmt der vorhandene Webserver den Betrieb.

## Bedienung am Turniertag

1. Als Spielleitung anmelden und „Neues Turnier“ wählen.
2. Name, Datum, Bahnen, Turniermodus, Durchgänge pro Begegnung und einen Teamnamen pro Zeile eintragen.
3. „Spielplan erstellen“ wählen, Runden prüfen und bei Bedarf Bahnen zuordnen.
4. Turnier starten. Die Begegnungen der ersten Runde laufen gleichzeitig an.
5. Ergebnisse auswählen; laufende Begegnungen speichern automatisch. Auf „Gespeichert“ achten. Nach allen eingestellten Durchgängen die Begegnung abschließen; bei K.-o.-Gleichstand zunächst die Entscheidung erfassen.
6. Sobald alle Bahnen fertig sind, die nächste Runde starten. Am Ende das Turnier abschließen.

Über den eigenen Reiter „Abgeschlossene Turniere“ lassen sich ältere Cups öffnen; das obere Menü zeigt ausschließlich aktuelle Turniere. Direkter Zuschauerlink beispielsweise: `index.php?turnier=12`.

Teamanzahl, Bahnanzahl, Turniermodus und Durchgangszahl werden nach dem Start festgeschrieben; Umbenennungen bleiben möglich. Diese Version unterstützt keinen Teamrückzug oder Neuaufbau eines bereits begonnenen Turniers. Dafür müssten Regeln für schon gespielte Begegnungen abgestimmt werden.

## Verbindungsprobleme und gleichzeitige Eingaben

Eine Eingabe ist erst nach der Speicherbestätigung dauerhaft übertragen. Bei Verbindungsproblemen bleiben offene Dialoge erhalten; Schreibaktionen werden nicht automatisch erneut gesendet. Zuerst den aktuellen Stand prüfen. Nach einem vollständigen Neuladen sind nur bereits bestätigte Eingaben wiederherstellbar; es gibt keine Offline-Speicherwarteschlange.

Gleichzeitige Änderungen derselben Begegnung führen zu einem Konflikthinweis. Dialog schließen, den aktuellen Stand öffnen und die gewünschte Korrektur erneut prüfen. Unterschiedliche Begegnungen können unabhängig gespeichert werden.

## Projektstruktur

```text
public/           Öffentlicher Bereich: Oberfläche, API, Assets
src/              Authentifizierung, Datenbankzugriff, Spielplanung, Wertung
config/           Beispielkonfiguration; local.php bleibt privat
database/         Importierbares SQL-Schema
bin/              Schlüssel- und Kontowerkzeuge, Paketierung
docs/             Regeln, Architektur, IONOS, Updates und Prüfbericht
tests/            Fachliche, Datenbank-, HTTP- und Browserprüfungen
entwurf/          Ursprünglicher Designprototyp
.qa/              Ignorierte lokale Testwerkzeuge und Testdaten
```

## Design und Logo

Die Vereinsfarben sind zentral in `public/assets/styles.css` definiert. Das originale weiße Vereinslogo liegt unter `public/assets/club-logo.svg` und ist im Paket enthalten. Alternativ wird bei fehlendem SVG ein vorhandenes `club-logo.png` verwendet. Es werden keine externen Schriftarten oder Skripte geladen.

## Tests

- `php tests/domain.php`: bestätigte Regeln und 160 Spielplankonfigurationen.
- `node --test tests/rules.test.cjs`: bestehende Tests des Designprototyps.
- `php tests/integration.php`: fünf vollständig durchgespielte Turniere in einer separaten lokalen MariaDB, einschließlich Korrekturen und Persistenz.
- `node tests/http.cjs`: Einrichtung, Sessions, CSRF, Zuschauerrechte, Live-Abfrage und API-Validierung.
- `node tests/browser-app.cjs`: vier Gerätebreiten, Anmeldung, Speichern und Neuladen, separater Zuschauer mit automatischer Aktualisierung und Rundensteuerung.

Die Tests gehören zum Entwicklungsprojekt und werden nicht auf den Webspace hochgeladen. Die Datenbank-, HTTP- und Browserprüfungen benötigen die isolierte Testumgebung unter `.qa/`; sie dürfen nicht gegen die echte Vereinsdatenbank laufen. Einzelheiten: [Prüfbericht](docs/PRUEFBERICHT.md).

Bestehende Installationen mit Schema 1 bis 5 benötigen das [Update auf Schema 6](docs/UPDATES.md). Beim lokalen Start erfolgt dies nach automatischer Sicherung; auf IONOS wird die passende Migration ausdrücklich eingespielt.

Zusätzlich geprüft: `php tests/variable-ends.php` für unterschiedliche Durchgangszahlen und `node tests/browser-variable-ends.cjs` für den vollständigen Ablauf mit fünf Durchgängen sowie K.-o.-Entscheidung nach einem Durchgang.

Weitere Dokumentation: [Spielregeln](docs/REGELN.md), [Architektur](docs/KONZEPT.md), [Updates und Wiederherstellung](docs/UPDATES.md).
