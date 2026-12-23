# M.A.R.S. — audyt rewizji bazowej i integracja Deep Space Probe

**Data:** 2026-12-23 | **Status:** audyt dokumentacyjny, propozycja 0.2 | **Punkt odniesienia:** `main` commit [`4205bb8`](https://github.com/kamilzierke/Project-MARS/commit/4205bb843982ba0d8f9966e3bc54423b8981ffd2), 2025-04-14.

## 1. Zakres i rzetelność
Odczytano wszystkie 6 plików Markdown oraz pełne drzewo repozytorium (bez obcięcia listy). Repozytorium zawiera 10 binarnych datasheetów: SX1276/7/8/9 (1), Apollo3 (4), ESP32-C3 (1), INA (4); nie zawiera kodu produkcyjnego, schematów PCB, BOM, CI, formalnych testów ani pliku licencji. Materiał PDF zinwentaryzowano, nie wykonano pełnego odczytu wszystkich stron; najważniejsze korekty techniczne zweryfikowano w dokumentacji producentów dostępnej online. To audyt koncepcji, nie audyt jakości kodu, bezpieczeństwa gotowego produktu, pomiarów, hardware’u lub certyfikacji. Nie ma podstaw do oceny MTBF ani do potwierdzenia działania.

### Mocne strony
- Zasada niezależności, praca bez infrastruktury, degradacja zamiast bezwarunkowej utraty funkcji, możliwość odratowania.
- Athena jako niezależna jednostka z prawem ingerencji w Artemis, rozdział odpowiedzialności w mitologii, świadomość potrzeby zasilania i kanałów zapasowych.
- Przewidziane różne technologie komunikacji, pomiar energii per-segment, nieulotne logi, GNSS, TinyML jako eksperyment, otwarty charakter R&D.
- Dobry fundament dla wspólnego cyfrowego modelu systemu zamiast oddzielnych, niespójnych wizualizacji.

## 2. Ustalenia i decyzje integracyjne

P0 = blocker utraty kontroli / bezpieczeństwa; P1 = wysokie ryzyko degradacji lub błędnej diagnozy; P2 = spójność i jakość dokumentacji. Wszystkie pozycje są otwarte na poziomie implementacji, nawet jeżeli propozycja 0.2 je adresuje.

| ID | Waga | Stan w repozytorium bazowym | Konsekwencja | Proponowana zmiana i weryfikacja |
|---|---|---|---|---|
| A01 | P1 | README i dokument 00 są duplikatami, różnią się jednym wymaganiem MCU (README: SparkFun Artemis/Apollo3; 00: ESP32-C3 lub STM32L476RG); 02 Artemis wybiera Apollo3 Blue. | Brak jednoznacznego baseline. | Profile sprzętowe; ESP32-S3 + C3 jako pierwszy laboratoryjny PoC, nie decyzja o docelowym sprzęcie. [ARCHITECTURE](ARCHITECTURE.md) / T01. |
| A02 | P0 | Artemis ma 1 MB wewnętrznego Flash max, dokument 00/README wymaga min. 4 MB i opcjonalnego storage. | Pamięć zewnętrzna nie musi być bootowalna; dwa obrazy i recovery nie mieszczą się automatycznie. | Budżet obrazu, RAM i rzeczywista kwalifikacja bootloadera per profil. Nie obiecywać tej samej OTA na Apollo3. T02. |
| A03 | P0 | OTA oznaczono jako opcjonalne, mimo zdalnej naprawy. | Brak dostępu fizycznego = brak możliwości naprawy po pierwszym programowaniu. | OTA systemu i modułów obowiązkowe dla profilu misji bez dostępu; niezależny kanał ratunkowy, rollback, test energii i zaniku zasilania. T09–T13. |
| A04 | P0 | 01 mówi, że Athena i Artemis nie działają równolegle; jednocześnie Athena monitoruje Artemis i może przejąć dowolny moduł. | Sprzeczność życia supervisorów oraz ryzyko split-brain. | Obie mogą działać w zakresie monitorowania; tylko jeden właściciel domeny wykonawczej. Sprzętowe odłączenie lub arbitraż, potwierdzenie, epoch/fencing automatycznie odrzucające stare polecenia. T05–T07. |
| A05 | P0 | Athena „może zastąpić” wszystkie sześć modułów i przejąć wspólne zasoby, bez opisanych torów zasilania, magistrali, flash i radia. | Wspólny regulator, reset, antena, SPI/I²C i back-powering mogą unieważnić redundancję. | Minimalny niezależny zestaw SAFE/RECOVERY, izolowane domeny, oddzielny radio-path jako warunek wysokiej odporności; przejęcie tylko zweryfikowanych zasobów. T04–T07. |
| A06 | P0 | Watchdog, fallback i „rageProtocol” nie mają limitów, formalnych warunków ani interlocków. | Reset storm, niebezpieczne działanie, utrata energii. | FDIR: retry budget, backoff, klasy awarii, bezpieczne stany per peryferium, eskalacja i lokalny veto. T06–T08. |
| A07 | P1 | Moduły są klasami C++ bez kontraktu cyklu życia, ABI ani zasobów. | Awaria jednego komponentu może zatrzymać wszystko. | Natywny rdzeń + wymienne moduły; WAMR jako hipoteza do testów, nie gwarant izolacji; limity, host API, niezależne wersje i kwarantanna. T02–T03, T08. |
| A08 | P0 | „Reprogramowanie przez UART/JTAG” lub USB-JTAG z samego C3. | USB Serial/JTAG C3 jest urządzeniem fixed-function, nie hostem/programatorem innego MCU. | Oddzielne GPIO reset/strapping i uzgodniony protokół bootstrap; weryfikować funkcje recovery z Secure Boot oraz eFuse dla konkretnego targetu. T05, T13. |
| A09 | P1 | Lista LTE/SMS/LoRa/Wi-Fi/BLE i MQTT/HTTP, brak warstwy przenośnej, priorytetów, TTL, retry, potwierdzeń. | Nieokreślona semantyka przy niestabilnym i asymetrycznym kanale. | ApolloLink bus + Poseidon adaptery transportowe; Hermes TM/TC; store-and-forward z ograniczonymi kolejkami, deduplikacja, delta i snapshoty, niezależny P0. T14–T17. |
| A10 | P0 | Brak uwierzytelnienia telekomend, antyreplay, kluczy i polityki rollbacku. | Nieautoryzowana zmiana stanu lub trwałe zablokowanie recovery. | Podpisany manifest i firmware; uwierzytelnienie ramek, nonce/epoch, replay window, idempotencja, role i rotacja kluczy. Bez nieodwracalnego eFuse przed testami. T11–T13, T16. |
| A11 | P1 | Monitoring opisowy; brak statusu jakości, aktualności, źródła, liczników i identyfikatorów błędów. | „Zielony” stan po utracie łącza albo błędna korelacja. | Jednolity rejestr sygnałów i zdarzeń, cyfrowy bliźniak desired/reported/observed, dane stale/unknown, czas zdarzenia vs odbioru. T15, T18. |
| A12 | P1 | Pamięć lokalna i wear leveling jako cele, ale brak limitów/retencji/dziennika commit. | Pełna pamięć lub nagły power loss może zatrzymać diagnostykę. | Rezerwa P0/journal, osobne config A/B, CRC + atomowy commit z potwierdzeniem; SD jako bulk. T12, T17. |
| A13 | P1 | Brak bilansu prądu, budżetu radiowego i testów degradacji. | Tryby deep-sleep teoretyczne; regulator, transceiver RX i sensory mogą dominować pobór. | Pomiar całego systemu w trybach, budżet energii i czasu antenowego, progi z histerezą, kryteria misji. T04, T14. |
| A14 | P1 | Plik o INA: INA260 podano 15 mΩ, INA3221 12–16 bitów, INA238 16+ bitów i arbitralny prąd maks. | Błędne oszacowanie spadku i mocy, precyzji oraz obciążenia. | INA260: 2 mΩ / 15 A ciągłe w warunkach datasheet; INA3221: 13 bitów wg TI; INA238: 16 bitów, prąd zależny od shunta, zakresu i termiki. Nie używać 15 mΩ do obliczeń. T04. |
| A15 | P2 | Athena ma „TinyLLM po wytrenowaniu”, Artemis „w pełni zgodny” i Athena „potwierdzona”; brak kodu i pomiarów. | Deklaracje mylone z walidacją. | TinyML wyłącznie eksperyment payloadu, bez uprawnień do krytycznego sterowania; test pamięci, czasu, energii i skuteczności przed uznaniem za wspierane. T20. |
| A16 | P2 | Brak formalnego LICENSE, schematów, BOM, narzędzi build/CI, kodu i testów. | Nie można odtworzyć projektu, deklaracja MIT/GPL nie jest licencją repo. | Nie wybierać licencji za właściciela; ADR do decyzji, SPDX, schematy, BOM, build lock i CI w roadmapie. T01, T21. |
| A17 | P1 | Brak Mission Control i modelu topologii. | Trudność utrzymania zdalnego; schemat może rozchodzić się z rzeczywistością. | Dwupoziomowy mimic, model z wersjonowanej topologii i prawdziwych stanów; dane nieznane są jawne. T18–T19; symulator w `mission-control/`. |

## 3. Zgodność z wymaganiami historycznymi
Zachowujemy nazwę, dewizę, wszystkie osiem komponentów i założenia projektowe 00/README (1–12), sensory i pamięć, redundancję energetyczną/komunikacyjną, elastyczne profile urządzeń, otwarte i lokalne narzędzia, R&D oraz kosztowość. Różnice: profil SoC nie jest wymaganiem całego systemu; OTA jest wymaganiem misji; GNSS/INS/RTK, AI, LTE i USB-C/PoE to opcje, nie warunki uruchomienia core; MQTT/HTTP/REST działa przede wszystkim po stronie gateway lub odpowiedniego adaptera, nie w SAFE na surowym radiu. Zasilanie bateryjne wymaga bezpiecznego, właściwego dla chemii układu, nie jednego uniwersalnego PMIC. Domena energii nie musi aktywować wszystkich torów równolegle.

## 4. Źródła techniczne i korekty
- [Ambiq Apollo3 Blue](https://ambiq.com/product/apollo3-blue/) — max 1 MB Flash i 384 KB SRAM, BLE. Dane prądu układu nie są pomiarem płytki.
- [ESP32-S3 datasheet](https://documentation.espressif.com/esp32_s3_datasheet_en.pdf) i [C3 USB Serial/JTAG](https://docs.espressif.com/projects/esp-idf/en/v4.4.4/esp32c3/api-guides/usb-serial-jtag-console.html) — targety, wymagania dla programowania i peryferiów.
- TI: [INA260](https://www.ti.com/lit/ds/symlink/ina260.pdf), [INA3221](https://www.ti.com/product/INA3221), [INA238](https://www.ti.com/product/INA238). Wpływ offsetu: przy Rshunt=2 mΩ, 5 µV odpowiada 2,5 mA; sama rozdzielczość ADC nie zapewnia pomiaru µA.
- [ESP-IDF OTA](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/ota.html) — rollback i wykluczenia anti-rollback; [WAMR komponent](https://components.espressif.com/components/espressif/wasm-micro-runtime) — port możliwy na ESP32, nie gotowy framework misji.
- [NASA Onboard Systems](https://science.nasa.gov/learn/basics-of-space-flight/chapter11-1/) — autonomia/fault protection. [NASA DTN](https://www.nasa.gov/reference/delay-disruption-tolerant-networking-overview/) — store-and-forward; [CCSDS 133.0-B-2](https://ccsds.org/Pubs/133x0b2e2.pdf) — inspiracja TM/TC i sekwencje (bez deklaracji zgodności).
- [NASA Mars Odyssey](https://science.nasa.gov/mission/odyssey/) — aktualizacja informacji historycznej: koniec misji 7.12.2026; inspiracja pozostaje aktualna.

Nie zweryfikowano wszystkich pinów, trybów, pomiarów prądu ani cen z dokumentów historycznych. Ostateczny wybór MCU, transceivera, pamięci i kluczy licencyjnych pozostaje decyzją R&D, nie wynikiem tego audytu.
