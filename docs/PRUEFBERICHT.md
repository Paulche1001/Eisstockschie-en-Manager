# Prüfbericht · Version 1.6.0

## Gruppenphase mit Endrunde · 19. Dezember 2026

- `tests/groups.php` enthält 4.037 erfolgreiche Prüfungen. Die Spielplanung wurde für 1 bis 32 Bahnen geprüft. Für jede Teamzahl wurden Turniere mit 1, 2, 3 und 6 Bahnen in einer separaten lokalen MariaDB gespielt.
- Geprüft wurden Gruppenpaarungen, Rundenzahlen, Bahnbelegung, Qualifikation, mehrfache Gleichstände, gespeicherte Entscheidungen, Stechen, verdeckte Ergebnisse, veraltete und wiederholte Startanfragen sowie die Abschlussplätze. Korrekturen wurden vor und nach dem Start der Folgebegegnungen bis zum erneuten Turnierabschluss getestet.
- `tests/browser-groups.cjs` prüft die drei Vorschauen und einen 12er-Cup in Chrome mit getrennter Spielleitungs- und Zuschaueransicht. Die Tabellen wurden bei 320, 390, 768 und 1440 Pixeln geprüft. Die Gruppenresultate wurden über die angemeldete API eingetragen, die Entscheidungen und alle Endrundenspiele über die Oberfläche.
- Die Migration von den Schemaversionen 1 bis 5 wurde in lokalen Testdatenbanken geprüft. Die IONOS-Installation wurde nicht verändert.

## Version 1.5.0

## TV-Ansicht · 8. Dezember 2026

76 neue Browserprüfungen der tatsächlichen HTML-/CSS-/JavaScript-Dateien mit synthetischen API-Antworten bestanden. Der lokale Testserver führte keine Datenbankschreibaktionen aus und zeichnete ausschließlich öffentliche GET-Lesezugriffe der TV-Ansicht auf.

- Ein Vollbild-Symbol in der Live-Ansicht öffnet eine eigene bildschirmfüllende Darstellung; X führt zurück.
- Beide Symbole verwenden SVG. Die Zentrierung des X wurde bei allen geprüften Auflösungen geometrisch kontrolliert. Normale Tabelle und TV-Tabelle verwenden dezente, abwechselnde weiße und hellblaue Zeilen; die bestehende Hervorhebung führender Teams in der normalen Tabelle bleibt erhalten.
- Bei 1280×720, 1920×1080 und 3840×2160 liegen die gesamten Inhalte innerhalb des Bildschirms, ohne vertikale oder horizontale Scrollstrecke.
- Zusätzlich bei 390×844, 720×1280 und 1080×1920 geprüft: Querformat-Fläche um 90° gedreht, sämtliche Informationen im Bildschirm und weiterhin nur X bedienbar. Wechsel zwischen Hoch- und Querformat, Schließen im Hochformat und erneutes Öffnen geprüft. Native Orientierungssperren sind browserabhängig; die geprüfte CSS-Drehung funktioniert ohne native Sperre.
- Als einziges sichtbares und bedienbares Element verbleibt X. Normale Navigation, Turnierauswahl, Anmeldung und Spielleitungsaktionen sind ausgeblendet.
- Aktuelle Spiele mit Punkten, Teamfarben und Startteam, nächste Paarungen und vollständige Tabelle geprüft. Bei K.-o.-Abschluss werden die Plätze 1–4 angezeigt und die TV-Ansicht bleibt aktiv.
- Änderungen an Punkten und Tabelle erreichen die TV-Ansicht ohne Bedienung. Bei einem Serverfehler bleibt der letzte Stand erhalten, ein Hinweis erscheint und verschwindet nach Wiederverbindung.
- Ausgeblendete Ergebnisse erzeugen weder Punktestände noch Tabelle oder Platzierungen im TV-DOM.
- Skalierung mit 32 aktuellen und 32 nächsten Begegnungen, 64 Tabellenzeilen, langen Teamnamen und fünfstelligen Punkten geprüft. Alle Datensätze bleiben auf einer Seite; Schrift wird bei großer Datenmenge entsprechend kleiner.
- Neuladen, direkte TV-Adresse, leere Turnierliste und erster Aufruf ohne Serververbindung geprüft. X bleibt zum Verlassen der Ansicht verfügbar.
- Keine JavaScriptfehler.

Zusätzlich wurden die 75 vorhandenen Prüfungen für Durchgänge/Farben/Rundenvorschau sowie die 42 Archivprüfungen gegen die tatsächliche PHP-/MySQL-Anwendung erneut erfolgreich ausgeführt. Die Freigabe des nativen Vollbildmodus und das Verhalten echter TV-Hardware sind browserabhängig; die geprüfte Fensterdarstellung funktioniert auch ohne Vollbildfreigabe. Screenshots: `.qa/v15-tv-desktop.png`, `.qa/v15-tv-hidden.png`, `.qa/v15-tv-dense.png`.

## Durchgangsschritte, Teamfarben und Rundenvorschau · 8. Dezember 2026

Die Erweiterungen wurden gegen eine neue separate lokale Testdatenbank und die tatsächliche PHP-/MySQL-Anwendung in Chrome geprüft. IONOS wurde nicht verändert.

- 243.298 Fachprüfungen, 125 Datenbankprüfungen, 593 K.-o.-Prüfungen, 95 Prüfungen variabler Durchgangszahlen sowie 2.094 Prüfungen des Startrechts bestanden.
- Schema-Upgrades von 1, 2, 3 und 4 auf 5 geprüft: bestehende Reihenfolge, Punkte und K.-o.-Entscheidungen erhalten; Farben zunächst neutral; Wiederholung und Fortsetzung abgesichert.
- 47 zusätzliche Datenbankprüfungen für Farben: erlaubte Werte, Persistenz, kanonische Punkteseiten bei umgekehrter Erstnennung, Versionen, aktuelle Runde, Rücksetzung in neuen Begegnungen und Veröffentlichung bei ausgeblendeten Punkten.
- 37 allgemeine und 14 zusätzliche HTTP-Prüfungen bestanden.
- 32 allgemeine, 45 Funktions-, 17 Durchgangs- und 14 Autosave-Browserprüfungen mit der schrittweisen Eingabe bestanden. Ergebniskorrekturen und K.-o.-Entscheidungsdurchgänge bleiben möglich.
- 75 neue Browserprüfungen bestanden, darunter 47 Vergleiche der Rundenvorschau mit erzeugten Spielplänen beider Modi. Teamzahlen 2/3/4/5/6/9/16/64 und unterschiedliche Bahnzahlen einschließlich Überkapazität wurden berücksichtigt.
- 222 zusätzliche Datenbankprüfungen für den Startwechsel bestanden: beide Modi mit 1/2/3/4/5/30 Durchgängen, Wechsel auch nach 0:0, Entscheidungsdurchgänge, Leeren früherer Eingaben und öffentliche Startinformation bei verborgenen Punkten. Der Browser prüft A/B/A in Eingabe und Spielkarte sowie das Zurückgehen für Korrekturen.
- Vereinfachte Spielleitung geprüft: kein Pausieren-Button, Statuszeile nur mit Rundenzahl und Ergebnis-Sichtbarkeit direkt über dem Spielplan.
- 42 zusätzliche Browserprüfungen für Archivdetails bestanden: beide Modi, vollständige Ergebnisse, gesperrte Ergebnisse, Archiv-Reiter aktiv, Zurück-Button oben links, Neuladen, alte Direktlinks, bewusste Rückkehr zu aktuellen Turnieren und Navigation während einer laufenden Hintergrundabfrage. Vier Gerätebreiten ohne Überlauf. Die Tabelle wurde zusätzlich mit einem überlangen Teamnamen und fünfstelligen Punkten bei 320, 390, 768 und 1440 Pixeln geprüft: keine horizontale Scrollstrecke im Tabellenbereich und alle fünf Spaltenköpfe im Bildschirm. Die 17 Prüfungen zu variablen Durchgängen und abgeschlossenen Cups wurden nach der Archivumstellung erneut erfolgreich ausgeführt.
- Durchgang 1 zuerst, „Durchgang abschließen“ speichert und schließt das Popup, erneutes Öffnen zeigt Durchgang 2. Zurückgehen mit erhaltenen Werten, Wiederöffnung beim ersten fehlenden Durchgang und Abschluss nach allen Eingaben geprüft.
- Vier Farbauswahlen per Icon, Anzeige in einem getrennten Zuschauerfenster, Erhalt nach Neuladen und neutrale Kreise in der nächsten Runde geprüft. Öffentlicher API-Schreibzugriff wird mit 401 abgewiesen.
- Keine JavaScriptfehler; Einzel-Durchgangsansicht bei 320, 390, 768 und 1440 Pixeln ohne seitlichen Überlauf.

Screenshots liegen lokal unter `.qa/v14-color-picker-mobile.png`, `.qa/v14-color-picker-desktop.png`, `.qa/v14-live-colors-desktop.png` und `.qa/v14-score-step-mobile.png`. Die lokale Entwicklungsdatenbank wurde anschließend durch den vorhandenen Upgradehelfer nach einer Sicherung auf Schema 5 aktualisiert; die bestehende Vorschau auf Port 8080 antwortet mit HTTP 200.

## Startrecht und automatisches Speichern · 22. November 2026

Die folgenden Prüfungen liefen gegen eine neue separate lokale Testdatenbank. Die bestehende lokale Entwicklungslaufzeit wurde weiterverwendet und nicht beendet. IONOS-Dateien und die IONOS-Datenbank wurden nicht verändert.

| Prüfung | Ergebnis |
| --- | --- |
| PHP-Fachtests | 243.298 Prüfungen in 160 Spielplankonfigurationen bestanden, einschließlich ausgeglichener Anfänge |
| Startrecht | 2.094 zusätzliche Prüfungen: alle Teamzahlen 2–64, nicht fortlaufende und unsortierte IDs, Persistenz, umgekehrte Punkteseiten, Siege, Versionsbestätigung und Ergebnissperre |
| Datenbankintegration | 125 Prüfungen, fünf vollständige Jeder-gegen-jeden-Turniere bestanden |
| K.-o. | 593 Prüfungen in 13 Turnieren bestanden, einschließlich Startrecht nach bisheriger Bilanz, Freilosen, Platz 3 und Korrektursperre |
| Variable Durchgänge | 95 Prüfungen beider Modi mit 1/2/4/5/6/30 regulären Durchgängen bestanden |
| Schema 1/2/3 → 4 | Bestehende Reihenfolge, Punkte und K.-o.-Entscheidungen erhalten; Wiederholung und Fortsetzung nach bereits angelegter Spalte geprüft |
| HTTP | 37 bestehende und 14 zusätzliche API-Prüfungen bestanden |
| Browser | 32 allgemeine, 45 Funktions- und 17 Durchgangsprüfungen bestanden |
| Automatisches Speichern | 14 zusätzliche Browserprüfungen bestanden: Dialog bleibt offen, mehrere Änderungen zusammengefasst, Schließen speichert ausstehende Auswahl, Neuladen erhält Punkte, Offlinefehler und Wiederholung, Konfliktschutz, ausdrücklicher Abschluss und bestätigte Ergebniskorrektur |

Browserprüfungen verwendeten die tatsächliche PHP-/MySQL-Anwendung. Screenshots der neuen Ergebniseingabe liegen lokal unter `.qa/v13-autosave-desktop.png` und `.qa/v13-autosave-mobile.png`. Die lokale Entwicklungsdatenbank wurde anschließend über den vorhandenen Upgradehelfer nach einer SQL-Sicherung auf Schema 4 aktualisiert; die Vorschau auf Port 8080 antwortet erfolgreich.

## Ergänzung vom 22. November 2026: Oberfläche

Die bereinigten Ansichten wurden mit dem tatsächlichen HTML, CSS und JavaScript lokal in Chrome geprüft. Die API-Antworten für diese Sichtprüfung verwendeten synthetische Beispieldaten; es wurden keine Datenbanken oder IONOS-Dateien verändert.

- Live-Spiele, Spielplan, Tabelle, Archiv und Anmeldung bei 320, 390, 768 und 1440 Pixeln ohne seitlichen Überlauf.
- Keine Uhrzeit, Slogans oder leeren Untertitel im Normalbetrieb; Archiv ohne doppelte Überschrift.
- Zwei laufende und zwei nächste Begegnungen mit Teamnamen, Bahnen und Ergebnisanzeige dargestellt.
- Verbindungsfehler angezeigt; nach erfolgreicher Wiederverbindung verschwindet der Hinweis.
- Verborgene Ergebnisse ohne Punktestände oder leere Fortschrittsbeschriftung.
- Wechsel zwischen Anmeldung und Registrierung, Spielleitungsansicht und drei Eingabefelder im Ergebnisdialog geprüft.
- Keine JavaScriptfehler. PHP- und JavaScript-Syntaxprüfung erfolgreich.

Die folgende Tabelle dokumentiert die Basisversion 1.2.0 vom 20. November 2026. Die für Version 1.3.0 erneut ausgeführten Prüfungen und aktuellen Zahlen stehen oben.

## Umgebung

- PHP 8.4.28, PDO-MySQL-Treiber.
- MariaDB 11.4.14, separate Datenbank mit Präfix `esm_test_`.
- Node.js 24 und lokal vorhandener Chrome für die automatisierte Browserprüfung.
- Tests ohne Änderung vorhandener Browserprofile und ohne Zugriff auf einen IONOS-Vertrag.

## Ergebnisse

| Bereich | Ergebnis |
| --- | --- |
| PHP-Fachtests | 202.735 Einzelprüfungen bestanden; 160 Spielplankonfigurationen mit 2–24 und 64 Teams sowie unterschiedlichen Bahnzahlen |
| Spielpläne | Jede Paarung genau einmal, jedes Team gegen alle anderen, eindeutige Bahnen und keine gleichzeitigen Teameinsätze; minimale Rundenzahl entsprechend Team- und Bahnkapazität |
| Wertung | Nur erlaubte Punktepaare; fehlende Ergebnisse von 0:0 unterschieden; alle konfigurierten Durchgänge zum Abschluss erforderlich; Summe entscheidet |
| Tabelle | Unentschieden ohne Sieg, Punkte für beide Teams, geteilte Plätze und Neuberechnung nach Korrekturen |
| Datenbankintegration | 125 Prüfungen bestanden, fünf vollständige Turniere durchgespielt: 6/2, 5/2, 4/1, 3/8 und 2/1 (Teams/Bahnen) |
| Persistenz | Gespeicherte Zwischenstände über neue Datenbankverbindungen und vollständiges Neuladen erhalten |
| Konfliktschutz | Veraltete Ergebnis- und Turnierversionen abgewiesen, ungültige Eingaben zurückgerollt |
| API und Anmeldung | 37 HTTP-Prüfungen bestanden, unter anderem Einrichtung, gesperrte Zweiteinrichtung, Sessionwechsel, Anmelderate, Passwortwechsel, CSRF und verweigerte Zuschauer-Schreibzugriffe |
| Öffentliche Daten | Keine Passwort-Hashes, Datenbankzugänge oder CSRF-Kennungen in Turnierantworten |
| Live-Aktualisierung | HTTP 304 bei unveränderten Daten; geänderte Ergebnisse erreichen einen getrennten Zuschauer ohne manuelles Neuladen |
| Browser | 31 Prüfungen bestanden; vier Ansichten bei 320, 390, 768 und 1440 Pixeln Breite; Ergebniseingabe, Pausieren, Rundensperre, Rundenstart und Korrektur |
| Ausgabe-Escaping | Teamname mit HTML-/JavaScript-Inhalt wird als Text dargestellt; kein eingeschleustes Element oder Alert ausgeführt |
| Getrennte Hostingstruktur | Privater Code mit privater Konfiguration außerhalb des öffentlichen Verzeichnisses; öffentliche Dateien unter `/eisstock/`; HTML, Assets, API und Cookiepfad geprüft |
| Syntax | Alle PHP-Dateien, produktives JavaScript und PowerShell-Werkzeuge erfolgreich geprüft |
| Bestehender Prototyp | Sieben vorhandene Node-Tests weiterhin bestanden |
| Upload-Paket | Beide Verzeichnissperren enthalten, Linux-kompatible ZIP-Pfade; lokale Konfiguration, Testkennungen, Browserprofile und Laufzeiten ausgeschlossen |
| K.-o.-Integration | 448 Prüfungen in 13 Turnieren mit 2–64 Teams: zufällige Auslosung, Freilose, mehrere Entscheidungsdurchgänge, Platz 3, Korrektursperre und Ergebnisveröffentlichung |
| Neue HTTP-Funktionen | 14 zusätzliche Prüfungen zu Registrierung mit Vereinsschlüssel, Passwortbestätigung, geschützter Ergebnisansicht und getrenntem Archiv |
| Neue Browserfunktionen | 45 zusätzliche Prüfungen: Original-Logo, Moduswechsel mit Spielplanrücksetzung, kompletter K.-o.-Cup, Ergebnissperre in separatem Zuschauerfenster, Archivdetails und Wechsel zwischen Anmeldung/Registrierung |
| Schema 1/2 → 3 | Bestehende Cups behalten drei reguläre Durchgänge; Tabellen, Ergebnisse und K.-o.-Entscheidungen erhalten; Sicherung und erneuter Updateaufruf geprüft |

Zusätzlich in Version 1.2 geprüft:

- **95 Datenbankprüfungen** mit 1, 2, 4, 5, 6 und 30 regulären Durchgängen in beiden Modi: Eingabegrenzen, Summen, Sieger, Persistenz, Entscheidung und nachträgliche Korrekturen.
- **17 Browserprüfungen**: Anzahl beim Erstellen und Bearbeiten, fünf erforderliche Durchgänge und deren Punktewertung, Neuladen, K.-o.-Entscheidung nach einem Durchgang sowie kompakter gelber Header bei 320–1440 Pixeln.
- Beim Neuladen wartet der Test auf den tatsächlichen Seitenaufbau. Das Erstellen eines Cups aus der Tabellenansicht wechselt unmittelbar in die geschützte Spielleitung.

## Prüfungen wiederholen

Die reinen Fachtests benötigen nur PHP:

```text
php tests/domain.php
```

Die Integrationstests benötigen die isolierte lokale Testdatenbank und einen passenden PDO-Treiber. Im vorliegenden Windows-Arbeitsordner liegen portable, anhand der offiziellen SHA256-Werte überprüfte PHP- und MariaDB-Laufzeiten unter `.qa/runtime/`. Sie sind nicht Teil des Upload-Pakets.

1. Die separate Test-MariaDB ausschließlich an `127.0.0.1:33079` starten. Ihre Dateien liegen unter `.qa/database/`.
2. `tests/prepare-database.php` mit der portablen PHP-Laufzeit ausführen. Das erzeugt eine neue `esm_test_…`-Datenbank und `.qa/test-config.php`.
3. `tests/integration.php` ausführen. Es verweigert Datenbanknamen ohne Testpräfix und andere Datenbankhosts.
4. Den lokalen Test-Webserver mit `EISSTOCK_CONFIG` auf `.qa/test-config.php` starten, Port 8765, Dokumentwurzel `public`, Router `tests/router.php`.
5. `node tests/http.cjs` ausführen. Voraussetzung ist eine neue Testdatenbank ohne Spielleiterkonto. Der Test erzeugt sein eigenes Konto und die Fixture für die Browserprüfung.
6. `node tests/browser-app.cjs` ausführen. Es öffnet separate lokale Chrome-Profile und schreibt Screenshots nach `.qa/`.
7. `node tests/deployment-layout.cjs` prüft zusätzlich die getrennte Dateistruktur mit einem eigenen kurzlebigen Test-Webserver an Port 8766.
8. Test-Webserver und Test-MariaDB anschließend beenden.

Falls die Ausführungsumgebung Browser-Unterprozesse sperrt, benötigt die Browserprüfung eine entsprechende Laufzeitfreigabe. Die Kontodaten der lokalen Fixtures sind ausschließlich Testdaten und gehören nicht in das Upload-Paket.

## Grenzen

Der konkrete IONOS-Vertrag wurde nicht eingerichtet oder verändert. Insbesondere Apache-`.htaccess`-Sperren, dessen PHP-Konfiguration und der Zugang zur echten Vereinsdatenbank werden nach der Installation gemäß `IONOS.md` geprüft. Die Tests verwendeten MariaDB; MySQL 8 wurde nicht separat ausgeführt.

Eine Offline-Warteschlange und nachträgliche Änderungen der Teamzahl bei einem laufenden Turnier sind nicht Bestandteil dieser Version. Bestätigte Eingaben werden dauerhaft gespeichert; ungespeicherte Auswahlfelder überleben kein vollständiges Neuladen.

K.-o.-Siegerwechsel sind nach Beginn einer folgenden K.-o.-Stufe gesperrt. Punktkorrekturen mit unverändertem Sieger bleiben möglich. Die Browserprüfung umfasst auch das Entfernen überflüssiger Entscheidungsdurchgänge bei einer solchen Korrektur.
