# M.A.R.S. 0.2 — architektura systemowa Deep Space Probe

**Status:** proponowana architektura, wszystkie liczby i interfejsy są hipotezami/kontraktami do wdrożenia i pomiaru. Nie zakłada się faktycznej eksploatacji kosmicznej ani gwarantowanej niezawodności.

## 1. Kontekst, granice i zasady
Misja zaczyna się po fizycznym provisioningu. Dostęp wyłącznie przez kanały radiowe, które mogą być asymetryczne, bardzo wolne, okresowo niedostępne lub długotrwale utracone. System przechodzi w zaplanowane tryby bez operatora; praca i odzyskanie kontroli są ważniejsze niż wszystkie dane użytkowe. Nie wykonuje się zdalnych operacji nieodwracalnych bez zabezpieczeń. Nie ma gwarancji po całkowitej utracie energii, wszystkich torów, uszkodzeniu CPU/Flash i uszkodzeniach wspólnych; każda redundancja ma opisane fault domain.

## 2. Logiczna mapa komponentów

```mermaid
flowchart TB
 MC[Mission Control / digital twin] <-->|TM / TC / OTA| GW[Radio gateway]
 GW <-->|primary radio| P[Poseidon]
 GW <-->|independent rescue radio| S[Athena Sentinel]
 subgraph A[ARTEMIS — mission computer]
 P <-->|frames| H[Hermes TM/TC]
 H <-->|events| B[Apollo message bus]
 H <-->|journal| D[Demeter storage]
 B <--> R[ArtemisCore / VM manager]
 R <--> M[User modules / TinyML]
 B <--> X[Ares executor]
 X <--> F[Hephaistos hardware / power]
 F --> L[Sensors / payload]
 end
 S -->|fenced reset / power / interlock| F
 S <-->|health heartbeat / progress| R
 S <--> J[Athena independent journal]
 S --> E[Rescue power domain + radio]
```

| Nazwa historyczna | Odpowiedzialność 0.2 | Właściciel nominalny | Fallback / granica |
|---|---|---|---|
| ArtemisCore | stan misji, lokalne reguły, planowanie, nadzór runtime, decyzje aplikacji | Artemis | Athena przejmuje wyłącznie certyfikowane podstawowe funkcje, nie arbitralne zadania |
| AthenaSentinel | FDIR sprzętowy, własny heartbeat, kanał odzyskiwania, reset/power-gate, rescue telemetry | Athena | oddzielny supervisor / WDT, własne źródło danych i minimalny firmware |
| AresExecutor | wykonanie poleceń, interlock, jawna kompetencja nad zasobem, potwierdzenie skutku | Artemis | bezpieczny stan lub fizycznie odseparowany kanał Athena; nie samodzielna logika misji |
| ApolloLink | transport lokalnych komunikatów i kontrakty IPC / event bus (nie RF) | Artemis | mały niezależny heartbeat/control IPC Athena ↔ Artemis |
| HephaistosForge | HAL, pomiary energii, per-domain power gating, diagnostyka i reset | Artemis + niezależny Athena rail control | sprzętowy bezpiecznik, odłączenie domeny, własny pomiar awaryjny |
| HermesLogger | TM/TC, katalog sygnałów, priorytety, zdarzenia, command journal | Artemis | minimalny protokół ratunkowy i journal Athena, zgodny z wąskim kontraktem TM |
| DemeterStorage | nieulotna konfiguracja, logi, spool, pakiety modułów, wersje | Artemis | prywatny dziennik Athena; bez współdzielonego zapisu Flash w tym samym czasie |
| PoseidonNetwork | adaptery RF/IP, link selection, zegar UTC + monotonic, stan sesji | Artemis | Athena ma własny adapter rescue i czas monotoniczny; brak GNSS/NTP nie zatrzymuje systemu |

Nie wszystkie moduły są procesami fizycznymi. Moduły o znaczeniu krytycznym są natywne; dynamiczne moduły misji nie mają bezpośredniego prawa do resetu, RF, zasilania ani rejestrów MCU. Apollo powinien mieć ograniczone kolejki per odbiorca, timeouts, jawne odrzucanie i liczniki; nadawca nie blokuje się na niedziałającym odbiorcy.

## 3. Profile sprzętowe i rozdzielenie domen

| Profil | Artemis | Athena | Cel / ograniczenia |
|---|---|---|---|
| DEV-01 (pierwszy PoC) | ESP32-S3 N16R8 (16 MiB Flash, 8 MiB PSRAM dla tej konfiguracji) | ESP32-C3 na osobnej płytce | native ESP-IDF, radio SX1262 P2P (lub SX127x jeśli taki dostępny), baseline do eksperymentu VM i testów OTA |
| LOWPOWER-01 (historyczny kandydat) | SparkFun Artemis / Apollo3 Blue | ESP32-C3 lub kwalifikowany supervisor | 1 MB Flash i 384 KB SRAM max, BLE; natywny runtime, osobne wymagania boot/OTA i pomiary energii; nie założenie wsparcia WAMR |
| SINGLE-01 (minimalny DEV) | ESP32-S3, tylko WDT + rollback | brak oddzielnego MCU | nie spełnia odporności na utratę komputera głównego; nie oznaczać jako odporny profil misji |

Wybór DEV-01 jest uzasadniony zasobami i dostępną implementacją ESP-IDF/WAMR, nie zmienia jeszcze docelowego wyboru Apollo3. Jeśli pomiary potwierdzą, że pobór S3 jest nieakceptowalny, profil LOWPOWER może pełnić właściwą rolę Artemis, a S3 być aktywowany tylko jako compute/payload. W obu wariantach protokół i model danych pozostają jednakowe.

Wysoka odporność wymaga: dwóch domen zasilania i resetu, niezależnego radio-path/anteny (w wersji minimalnej wspólne radio = SPOF, jawnie oznaczone), osobnych magazynów kluczy i journal, sprzętowo ograniczonych uprawnień Athena. Zasilanie Athena nie może zależeć od regulatora kontrolowanego przez Artemis. Zaprojektować open-drain reset, odcięcie per-segment z load switch o odpowiednim zachowaniu i izolatory magistrali/back-powering. Stan awaryjny aktuatorów musi wynikać z fizycznych interlocków. Osobny watchdog nadzoruje postęp Atheny. PV, DC, bateria/ładowanie z właściwą ochroną chemii to profile zasilania — wymagają testów i ew. dodatkowych źródeł; redundancja z jedną baterią nie oznacza niezależności energetycznej. Piny, programator, napięcia, termika i RF do zaprojektowania w osobnym schemacie; brak gotowej płytki.

### Arbiter kontroli (korekta split-brain)
Oba MCU mogą pracować równolegle; **tylko jeden** może sterować daną domeną w tym samym czasie. Athena monitoruje Artemis z osobnym zegarem monotonicznym i challenge/postępem; heartbeat generowany przez timer, gdy reszta programu zawisła, jest niewystarczający. Zmiana właściciela: revoke/power-gate → potwierdzenie odłączenia/bezpiecznego stanu → inkrementacja własnego epoch → nadanie nowej dzierżawy/czasu ważności → aktywacja. Jeśli nie potwierdzono izolacji: SAFE, bez podjęcia działań wykonawczych. Ares weryfikuje aktywny epoch i właściciela; stare komendy odrzuca. Przekazanie z powrotem po autotestach i oknie stabilności; brak samoczynnego przełączenia przy krótkiej utracie heartbeat. Nie współdzielić magistrali elektrycznie bez arbitrażu; dla współdzielonego zasobu zasilenie dwóch masterów jest błędem konstrukcyjnym. Athena może zresetować Artemis, nie odwrotnie.

## 4. Warstwy firmware
1. ROM + stage-2 bootloader — podpisy, wybór obrazu, rollback; nie aktualizować w pierwszym PoC po deploy.
2. Recovery/supervisor — mały, niezależny od VM, ograniczony protokół i radio, sprzętowy watchdog, lokalna konfiguracja/klucze, możliwość pobrania zweryfikowanego obrazu do Artemis. Musi działać przy uszkodzonym application store. Test konkretnego sposobu bootstrap przed odcięciem UART; C3 USB Serial/JTAG nie jest hostem/programatorem innego układu.
3. Native flight core (ESP-IDF C/C++ dla DEV-01) — Hephaistos, Ares interlock, Hermes/Poseidon rescue, Apollo, Demeter, FDIR. Bez dynamicznego modułu komunikacja i recovery pozostają możliwe.
4. Runtime manager — manifesty, unikalne ID, start/stop/restart, limit zasobów, sloty A/B per moduł, trace, ABI; początkowo statyczne moduły natywne + symulacja, potem pomiar WAMR.
5. Payload — sensor fusion, GNSS/INS/RTK, TinyML, logika misji; niekrytyczne moduły w WAMR, dostęp do host API, brak bezpośredniego adresowania MMIO i dowolnych natywnych wskaźników. TinyML nie zatwierdza samodzielnie krytycznych akcji (deterministyczne reguły/interlock).

### Kandydaci runtime (ADR-01, decyzja po eksperymentach)
| Opcja | Atut | Ryzyko dla M.A.R.S. | Decyzja robocza |
|---|---|---|---|
| Native ESP-IDF | dojrzałe sterowniki, WDT, OTA | zadania RTOS dzielą pamięć, monolityczna aktualizacja | obowiązkowy core i baseline |
| WAMR | przenośny bytecode, jawne importy, niezależne pakiety | koszt heap/CPU, host-call i VM mogą blokować lub mieć błąd; sam WAMR nie daje gwarancji hard-RT ani automatycznej preempcji | preferowany eksperyment payload z limitami i testem ubicia pętli |
| Toit | zarządzane kontenery i live deploy | trzeba napisać lub zweryfikować raw radio, recovery i zużycie; współdzielona VM | alternatywa po pomiarach |
| AtomVM | model aktorowy, procesy logiczne | ograniczony OTP, wspólny runtime i dostęp do driverów | alternatywa do usług zdarzeniowych |
| MicroPython | REPL i szybkość prototypowania | GC, brak izolacji gwarantowanej, otwarte REPL i współdzielone zasoby | stół laboratoryjny/payload, nie kanał ratunkowy |
| LuatOS | event bus, Lua | oficjalny port ESP-IDF5 zakończył utrzymanie w 2024 r. | nie baseline ESP32 |

WAMR: per-instancja linear memory, maks. rozmiar stack/heap, whitelist API i capabilities; każda operacja I/O ma timeout i kwotę, żadna nie blokuje bezterminowo. Oddzielny worker per instancja lub wywłaszczalny scheduler z przetestowanym termination API, watchdog na core; w razie braku skutecznego zatrzymania — reset runtime/MCU oraz kwarantanna pakietu po restarcie. To izolacja logiczna, a nie fizyczna; natywne błędy w host/FreeRTOS lub wspólna pula RAM nadal mogą zepsuć całość. Zależności i rozmiary modułów sprawdzić przed instalacją; aktualizacja API kompatybilna z ostatnią działającą wersją.

### Kontrakt modułu (przykład manifestu, nie wire format)
```json
{
  "id": "payload.env", "version": "0.1.0", "abi": 1,
  "platform": "wasm32", "requires": ["sensors.env@1"],
  "capabilities": ["sensor.read", "event.publish", "store.append"],
  "limits": {"linear_memory_bytes": 65536, "step_deadline_ms": 50, "queue_max": 16},
  "telemetry_schema": "env.v1", "criticality": "payload",
  "image_sha256": "<64 hex>", "signature_ref": "manifest.sig"
}
```
Zaproponowane liczby wyłącznie do rozpoczęcia eksperymentu; w szczególności jeden min. page WASM = 64 KiB, host/stack wymagają dodatkowej pamięci. API `init(config)`, `step(now)`, `on_event(...)`, `health()`, `stop()`; host kontroluje wersję, rozmiar i deskryptory. Stan: UNINSTALLED/INSTALLED/STARTING/RUNNING/DEGRADED/FAULT/QUARANTINED/STOPPED/UPDATING. Przejścia odzwierciedlane w Hermes. Hostowa telemetria jest niezależna od raportu własnego modułu. Manifest podpisany kanonicznymi bajtami, walidowany przed uruchomieniem; kompatybilność rollback z danymi/konfiguracją musi zostać sprawdzona.

## 5. Pamięć i pomiar energii
Logiczne obszary: bootloader, znana dobra kopia systemu A, system B, rescue (wariant i ograniczenia w [OPERATIONS](OPERATIONS-PROTOCOL.md)), store modułów A/B, config A/B z generacją, trwały command journal, kolejki TM, crash dump, opcjonalne SD bulk. Układ partycji ustalić po zmierzeniu obrazu i zapasu, nie zakładać że 4 MiB wystarczy. Zewnętrzny Flash/FRAM nie jest automatycznie zamiennikiem bootowalnego Flash. NVS config, append-only journal z rekordem długość/CRC/commit, przerwanie zapisu zachowuje ostatnią prawidłową generację, proces recovery skanuje wyłącznie ograniczony zakres. Zarezerwować przestrzeń dla P0 i ostatniego snapshotu; P3/P4 rotują z jawnym licznikiem strat, nie blokują P0. Oprogramowanie integruje prąd/moc z czasem monotonicznym, opisuje jakość pomiaru i kalibrację. INA260/226/238/3221 kandydaci od telemetrycznej szyny; do µA i stanów deep sleep kwalifikować oddzielny tor pomiaru. Pomiar całej płytki z regulatorami, modemem i czujnikami, nie tylko SoC. Deep-sleep i okna RX powinny wynikać z budżetu energii oraz kontraktu dostępności telekomend.

## 6. Granice otwartości
ESP-IDF i WAMR zapewniają lokalny workflow, jednak biblioteki radiowe mogą być binarne. W katalogu zależności dokumentujemy wersję, źródło, licencję, build i sposób odtworzenia. Nie deklarować całkowitej otwartości lub certyfikacji bez przeglądu. Dokumenty architektury mogą być niezależne od dostawców. Źródła i decyzje audytowe: [REVISION-02-AUDIT](REVISION-02-AUDIT.md).
