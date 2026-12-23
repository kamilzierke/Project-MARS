# 🛰️ Project M.A.R.S.
**Modular Autonomous Resilient System**

> _Będę działać tak długo, jak pozostanie choć jedna linia kodu i choć jeden zasilony pin._

M.A.R.S. jest otwartą platformą badawczo-rozwojową autonomicznych urządzeń terenowych: ma kontynuować misję podczas awarii, utraty łączności i ograniczenia dostępnej energii, a po odzyskaniu kanału umożliwić diagnostykę i naprawę bez fizycznego dostępu. Sondy Mars Odyssey (misja 2001–2026) i Voyager stanowią inspirację dla architektury utrzymania, nie deklarację odporności sprzętu na środowisko kosmiczne.

## Rewizja 0.2 — Deep Space Probe
**Status: propozycja architektury i PoC; nie zweryfikowane firmware ani gotowy system terenowy.**

Priorytety: przetrwanie → odzyskanie kontroli → autonomia → telemetria → wykonanie misji. Stacja naziemna nie jest warunkiem działania. Utrata wszystkich dostępnych kanałów zewnętrznych nie powinna zatrzymać lokalnych zadań, dopóki pozwalają na to warunki energetyczne i bezpieczeństwo.

- **Artemis** — główna logika misji i środowisko aplikacyjne; proponowany ESP32-S3 N16R8 na potrzeby PoC, Apollo3 Blue pozostaje kandydatem energooszczędnym.
- **Athena** — niezależny ESP32-C3, nadzór sprzętowy i minimalny kanał ratunkowy.
- **Ares / Apollo / Hephaistos / Hermes / Demeter / Poseidon** — warstwa wykonawcza, magistrala komunikatów, sprzęt i zasilanie, telemetria/telekomendy, pamięć, transport i czas.
- **Mission Control** — cyfrowy model sondy, schemat synoptyczny, historia, telekomendy i zarządzanie aktualizacjami. Nie uczestniczy w lokalnej pętli bezpieczeństwa.

## Dokumentacja obowiązująca dla proponowanej rewizji

| Dokument | Zawartość |
|---|---|
| [Audyt stanu bazowego](docs/REVISION-02-AUDIT.md) | rozbieżności, ryzyka, zmiany względem 2025 r. |
| [Architektura systemowa](docs/ARCHITECTURE.md) | role, profile sprzętowe, granice awarii i kontrakty |
| [Operacje, FDIR, radio i OTA](docs/OPERATIONS-PROTOCOL.md) | protokoły, stany, budżety, ratowanie, bezpieczeństwo |
| [Mission Control — specyfikacja](docs/MISSION-CONTROL.md) | model danych, schemat synoptyczny, UX i semantyka statusów |
| [Mimic — demonstrator HTML](mission-control/index.html) | lokalny, interaktywny symulator koncepcji; bez fizycznej transmisji |
| [Roadmapa i testy](docs/VALIDATION.md) | etapy, eksperymenty, kryteria akceptacji |

**Jak uruchomić demonstrator:** pobierz repozytorium lub plik `mission-control/index.html` i otwórz go w przeglądarce. Nie potrzebuje sieci ani bibliotek zewnętrznych. Wszystkie dane i polecenia są symulowane.

## Dokumenty historyczne (2025)
Zachowane bez ingerencji w źródłowy tekst. Nie traktować ich wyborów sprzętowych ani deklaracji „potwierdzone” jako wyników testów rewizji 0.2. W przypadku rozbieżności obowiązuje proponowana rewizja powyżej, dopiero po jej akceptacji.

- [00 — założenia pierwotne](00.%20M.A.R.S.%20-%20Modular%20Autonomous%20Resilient%20System.md)
- [01 — mitologia i komponenty](01.%20MARS%20mythology%20-%20a%20guide%20through%20system%20components.md)
- [02 — Artemis](02.%20MARS%20System%20Core%20-%20Artemis.md)
- [02 — Athena](02.%20MARS%20System%20Core%20-%20Athena.md)
- [Pomiary energii](Project%20Mars/Czujniki%20precyzyjnego%20pomiaru%20zu%C5%BCycia%20energii%20%28DC%29.md)
- [Datasheets](Datasheets/) — materiały referencyjne; wersje i licencje należy sprawdzać przed dystrybucją.
- [Oryginalny README w stanie audytowanym](https://github.com/kamilzierke/Project-MARS/blob/4205bb843982ba0d8f9966e3bc54423b8981ffd2/README.md)

Projekt zachowuje profil eksperymentalny i edukacyjny, modułowość, otwarty kod i lokalny toolchain, efektywność kosztową, GNSS/INS/RTK jako payload opcjonalny, akwizycję sensorów oraz możliwość LTE/NB-IoT/SMS/LoRa/Wi-Fi/BLE. Zasada otwartości nie oznacza, że każdy sterownik radiowy danego SoC jest w pełni open source — zależności należy ewidencjonować. Licencje kodu i sprzętu muszą zostać formalnie wybrane przez właściciela przed deklaracją licencyjną.
