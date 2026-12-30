# Anwendungsarchitektur

Stand: Version 1.2.0. Die Gestaltung wurde vom Auftraggeber bestätigt und als PHP-/MySQL-Anwendung im Ordner `public/` umgesetzt. Der frühere Ordner `entwurf/` bleibt als unabhängiger Designprototyp erhalten.

## Zielumgebung

PHP 8.x mit PDO und MySQL/MariaDB, HTML, CSS und JavaScript. Betrieb auf klassischem IONOS-Webhosting unter einem konfigurierbaren Unterpfad wie `/eisstock/`. Kein dauerhaft laufender Node-Prozess; keine für den Betrieb notwendigen externen Schriftarten oder Skriptdienste. Die konkrete verfügbare PHP-Version wird vor der Backend-Implementierung geprüft.

## Oberflächen zur Abstimmung

1. Öffentlich: Live-Spiele zuerst, dann Tabelle und nächste Begegnungen.
2. Spielplan: alle Runden mit Bahnen, Status, Ergebnissen und spielfreien Teams.
3. Tabelle: Platz, Team, abgeschlossene Spiele, Siege und Gesamtpunkte. Gleichplatzierte erhalten dieselbe Hervorhebung.
4. Spielleitung: Turnierstatus, Spiele der aktuellen Runde und Freigabe der nächsten Runde.
5. Ergebniseingabe: die konfigurierte Anzahl getrennter Durchgänge, Punkteauswahl 0/3/5/6 für beide Teams und automatische Summen. Positive Auswahl auf einer Seite setzt die andere Seite auf null.

Die PHP-Version enthält zusätzlich Turniererstellung, Anmeldung, Ersteinrichtung und Turnierarchiv. Das Logo wird nicht nachgezeichnet; ein austauschbarer Platzhalter ist vorgesehen.

## Vorgesehene Projektstruktur für die PHP-Version

```text
public/             Öffentliches Verzeichnis, später unter /eisstock/
  index.php         Zuschaueransicht
  admin/            Geschützter Spielleiterbereich
  api/              Öffentliche Lese- und geschützte Schreibzugriffe
  assets/           Lokale CSS-, JavaScript- und Grafikdateien
src/                Turnierlogik, Spielplanung, Tabelle, Datenzugriff
config/             Nicht öffentliche Konfiguration und Beispieldatei
database/           SQL-Schema und versionierte Änderungen
docs/               Regeln, IONOS-Installation und Updates
tests/              Fachliche und Integrationsprüfungen
```

Der jetzt vorhandene Ordner `entwurf/` ist eine unabhängige Vorschau. Er wird nicht als produktiver Adminbereich übernommen.

## Relationales Datenmodell (Vorschlag)

| Tabelle | Wesentliche Daten |
| --- | --- |
| users | Anmeldung, Passwort-Hash, Aktivstatus |
| tournaments | Name, Datum, Status, aktuelle Runde, Datenversion |
| teams | Turnier, Name, feste Kennung |
| lanes | Turnier, Bahnnummer |
| rounds | Turnier, Nummer, Status |
| matches | Turnier, Runde, Bahn, zwei Teams, Status, Änderungsversion |
| match_ends | Begegnung, Durchgangsnummer 1–3, zwei Punktwerte |
| result_changes | Spielleiter, Zeitpunkt, Begegnung, alter und neuer Stand |

Fremdschlüssel und transaktionale Prüfungen sichern Turnierzugehörigkeit, Bahn- und Teambelegung. Eindeutige Schlüssel verhindern doppelte Paarungen und Durchgangsnummern. Fehlende Ergebnisse sind explizit leer; bestätigte Nullergebnisse werden gespeichert. Tabellenwerte werden aus abgeschlossenen Begegnungen abgeleitet.

## Zuverlässigkeit und Sicherheit der späteren Version

- Authentifizierung und Berechtigungsprüfung bei jeder Adminaktion; öffentliche Zuschauerzugriffe lesen ausschließlich.
- Passwort-Hashes, sichere Sessions, CSRF-Schutz, PDO Prepared Statements, Ausgabe-Escaping und serverseitige Punktevalidierung.
- Transaktionen und Änderungsversionen gegen widersprüchliche parallele Eingaben.
- Zugangsdaten außerhalb des öffentlichen Verzeichnisses; keine echten Zugangsdaten in Beispieldateien.
- Live-Abfrage ungefähr alle fünf Sekunden mit Versionsprüfung; Verbindungsprobleme und ungespeicherte Eingaben sind sichtbar.
- Keine Zusage einer Offline-Speicherung: Erst die erfolgreiche Serverbestätigung bedeutet, dass eine Eingabe dauerhaft gespeichert wurde.
- Größere Änderungen an Teams oder Spielplan nach Turnierstart benötigen eine gesondert abgestimmte Regel.

## Abnahme auf dem Zielhosting

Die PHP-/MySQL-Version wurde lokal mit geraden und ungeraden Teamzahlen, verschiedenen Bahnzahlen, Korrekturen, Neuladen und unberechtigten Schreibzugriffen geprüft. Die Installation auf dem IONOS-Vertrag wird nach `IONOS.md` separat verifiziert. Ein Upload wurde nicht durchgeführt.

## Spielplangenerator

Der Generator beginnt mit dem Kreisverfahren. Bei begrenzten Bahnen verteilt er Begegnungen über alternierende Pfade zwischen konfliktfreien Runden um. Dadurch erreicht er die durch Paarungszahl, Teamzahl und Bahnen vorgegebene minimale Rundenzahl. Anschließend ordnet eine Heuristik die Runden anhand der Wartezeiten und verteilt die Bahnnutzung. Für Wartezeiten oder gleichmäßige Bahnnutzung wird kein globales Optimum zugesagt.

## API und Zugriff

Alle Endpunkte liegen unter `api/index.php?action=...`; es sind keine Rewrite-Regeln nötig. `state` liefert öffentlich ausschließlich Turnierdaten, `session` gibt die eigene Anmeldesitzung und Sicherheitskennung zurück. Schreibaktionen erfordern POST, JSON, eine passende CSRF-Kennung und mit Ausnahme von Anmeldung/Registrierung/Ersteinrichtung eine gültige Spielleitersitzung. Sämtliche Spielleiter dürfen sämtliche Turniere dieser Installation verwalten.

Öffentliche Antworten werden aus einem konsistenten Datenbank-Snapshot erstellt. ETags basieren auf einer gemeinsamen Datenrevision; unveränderte Abfragen laden weder Durchgangsdaten noch Tabelle erneut. Schreibtransaktionen sichern die Beziehungen mit einer kurzen Anwendungssperre. Zusätzlich besitzen Turniere und Begegnungen eigene Änderungsversionen. Unterschiedliche Begegnungen können unabhängig voneinander gespeichert werden; veraltete Eingaben für dieselbe Begegnung werden mit HTTP 409 abgewiesen.

## Deployment

Die TV-Anpassung berechnet stets eine logische Querformatfläche. Bei einem Hochformatfenster werden Breite und Höhe vertauscht und die Fläche um 90° gedreht. Schriftgrößen beziehen sich auf die logische Breite; die Schließen-Schaltfläche bleibt unskaliert. Unterstützte Browser erhalten nach der Vollbildanforderung eine optionale Screen-Orientation-Sperre auf Querformat, die beim Schließen wieder aufgehoben wird. Die CSS-Drehung bildet den Rückfall für Browser ohne diese Unterstützung.

Version 1.5 ergänzt die öffentliche Ansicht `tv`. Die Live-Ansicht startet sie über einen Vollbild-Symbol. Das Layout enthält ausschließlich lesende Informationen und ein X zum Schließen. Spielleitungs- und Navigationsbereiche werden ausgeblendet. TV liest dieselbe öffentliche Schnittstelle wie Zuschauer; `scores_hidden` gilt unverändert. Auch nach Turnierabschluss wird die TV-Ansicht beibehalten, statt automatisch in Archivdetails zu wechseln.

Die TV-Darstellung nutzt ein Bildschirmraster für aktuelle Begegnungen, nächste Paarungen und Wertung. Bei steigender Datenmenge werden Raster und Tabellen in mehrere Spalten aufgeteilt. Eine automatische Größenanpassung ermittelt eine passende logische Breite und Skalierung, sodass keine Scrollfläche entsteht. Die Schließen-Schaltfläche bleibt außerhalb dieser Skalierung in bedienbarer Größe. Datenänderungen und Fenstergrößenänderungen passen die Darstellung erneut an.

Schema 5 ergänzt je Begegnung `color_a` und `color_b`. Sie gehören zu den kanonisch gespeicherten Teams; die API ordnet sie wie die Punkte bei umgekehrter Erstnennung zu. Farbänderungen erfordern Anmeldung, CSRF, die passende Begegnungsversion und die aktuelle Turnierrunde. Neue Begegnungen haben keine Farben. Die Vorschau im Turnierformular zählt gemeinsame Turnierrunden entsprechend der tatsächlich verwendeten Bahnkapazität; beim K.-o.-Modus berücksichtigt sie Freilose und das zusätzliche Spiel um Platz 3.

Seit Version 1.4 zeigt der Ergebnisdialog nur den aktuellen Wertungs- oder Entscheidungsdurchgang. Bei laufenden Begegnungen speichert „Durchgang abschließen“ die Eingabe und schließt das Fenster. Beim erneuten Öffnen wird der erste fehlende Durchgang ausgewählt. Eine Navigation zurück erlaubt Korrekturen. Bereits abgeschlossene Begegnungen bleiben bis zur ausdrücklichen Korrekturbestätigung unverändert.

Seit Version 1.3 speichert Schema 4 je Begegnung `starts_with_b`. Interne Paarungen und Punktespalten bleiben kanonisch nach Team-ID geordnet. Die API ordnet Teamnamen und Punkte beim Lesen und Schreiben entsprechend der gespeicherten Startreihenfolge zu. Damit bleiben alte Daten unverändert und die erstgenannte Mannschaft beginnt. Neue Jeder-gegen-jeden-Pläne verwenden eine ausgeglichene Orientierung des vollständigen Paarungsgraphen; K.-o.-Spiele berücksichtigen die bisherige Startbilanz.

Der Ergebnisdialog speichert Änderungen laufender Begegnungen nach einer kurzen Eingabepause und bleibt offen. Die Schreibantwort bestätigt die neue Begegnungsversion. Ein weiterer Speichervorgang verwendet diese bestätigte Version, auch wenn das anschließende Neuladen fehlschlägt. Während der Übertragung sind Eingaben gesperrt; Konflikte werden nicht durch automatisches Überschreiben aufgelöst. Abgeschlossene Begegnungen verlangen weiterhin eine ausdrückliche Korrekturbestätigung.

`public/` enthält die öffentlich erreichbaren Dateien. Der private Code und die Konfiguration werden bei IONOS getrennt abgelegt und über `public/app-path.php` verbunden. Die Anleitung beschreibt auch eine durch Apache gesperrte Alternative, wenn kein Ordner außerhalb des Domainverzeichnisses möglich ist.

## Erweiterungen in Version 1.1

Schema 2 ergänzt `mode` und `scores_hidden` bei Turnieren sowie K.-o.-Stufen und Beschriftungen bei Spielrunden. `esm_bracket_nodes` hält Auslosung, Freilose, Gewinner, Verlierer und die Verknüpfung zu tatsächlichen Begegnungen. `esm_decision_ends` speichert zusätzliche Durchgänge, ohne die bereits gespeicherten drei regulären Durchgänge bestehender Cups umzubauen.

Die öffentliche Aktion `state` entfernt bei ausgeblendeten Ergebnissen sämtliche Durchgänge, Wertungen und Baumdaten und liefert nur die aktuellen und nächsten Paarungen. `admin_state` erfordert eine gültige Spielleitersitzung und bleibt vollständig. Beide Antworten verwenden unterschiedliche ETags und `Cache-Control: no-store`.

Archivmetadaten werden getrennt unter `archives` geliefert. Der Standardaufruf wählt ausschließlich ein aktuelles Turnier; archivierte Detailansichten benötigen eine konkrete Turnierkennung. Vorschaukarten enthalten keine Ergebnisdaten.

`register` erfordert CSRF-Schutz, starke Passwörter und den dauerhaft konfigurierten Vereinsschlüssel. Der Schlüssel selbst wird niemals über die API ausgeliefert. Der bisherige Ersteinrichtungsschlüssel wird nur für die allererste Registrierung akzeptiert. Registrierte Spielleiter haben die bereits bestehenden Verwaltungsrechte für alle Cups.

## Erweiterung in Version 1.2

Schema 3 ergänzt `ends_per_match` je Turnier (1–30, Standard 3). API, Ergebniseingabe, Gewinnerberechnung und Tabellenwertung verwenden ausschließlich die gespeicherte Anzahl. Sie ist nach Turnierstart nicht veränderbar.

Die bisherigen Speichertabellen bleiben bestehen: Ergebnisse mit Nummer 1–3 liegen in `esm_match_ends`, Nummern ab 4 in der historisch benannten Tabelle `esm_decision_ends`. Ob ein Durchgang regulär oder eine K.-o.-Entscheidung ist, ergibt sich nun aus `ends_per_match`, nicht aus dem Tabellennamen. Dadurch bleiben bestehende Ergebnissätze ohne Umbau erhalten; auch ein K.-o.-Entscheidungsdurchgang mit Nummer 2 nach einem regulären Durchgang wird korrekt verarbeitet.

Die Migration fügt nur das Konfigurationsfeld hinzu. Alte Cups behalten den Wert 3. Die Schema-Aktualisierung unterstützt sowohl den direkten Weg 2 → 3 als auch 1 → 2 → 3 und sichert die Daten vor lokalen beziehungsweise CLI-Updates.
