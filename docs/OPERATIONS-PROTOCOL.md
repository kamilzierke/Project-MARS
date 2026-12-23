# M.A.R.S. — autonomia, telemetria, telekomendy i OTA

**Status:** proponowany kontrakt 0.2; nie jest to gotowa implementacja ani profil CCSDS/LoRaWAN.

## 1. Stan misji i FDIR

Tryb misji jest odrębny od stanu poszczególnych modułów i od aktualności telemetrii.

| Tryb | Wejście | Funkcje | Wyjście |
|---|---|---|---|
| BOOT | zasilanie/reset | weryfikacja obrazu, konfiguracji, RAM/Flash, interlocków, powód restartu | NOMINAL, DEGRADED lub SAFE |
| NOMINAL | testy i właściciel domen potwierdzone | plan autonomiczny, TM/TC, payload | błąd lub komenda |
| DEGRADED | utrata funkcji niekrytycznej, budżet energii/łącza | priorytety, izolacja uszkodzonej funkcji | stabilne testy / SAFE |
| SAFE | niepewny stan aktuatorów, brak zasobów, seria resetów | bezpieczne wyjścia, watchdog, minimum RF/TM, mały pobór | autoryzowany powrót po testach i histerezie |
| RECOVERY | awaria obrazu lub komenda serwisowa | Athena, niezależne radio, selektywne resetowanie, odtwarzanie obrazu | trial boot i test, rollback lub pozostanie SAFE |

FDIR (fault detection, isolation, recovery): zdarzenie → sprawdzenie jakości i trwałości → klasyfikacja → izolacja → dozwolona akcja → potwierdzenie skutku → eskalacja albo powrót. Przykładowy budget: 2 restarty modułu / 10 min, kolejny fault → kwarantanna; 3 nieskuteczne restarty MCU / 30 min → SAFE z radiem ratunkowym. Liczniki utrzymać w trwałym journalu również po resecie; reset budżetu po okresie stabilności, nie poprzez reboot. Backoff z jitterem, limity globalne i per domena; nie resetować wszystkich elementów przy błędzie jednego. Progi i czasy wyłącznie do PoC; powiązać z profilem energii i kontrolować histerezę. Nie resetować safety counter przy dowolnej telekomendzie. Autonomiczna praca podczas braku uplinku nie jest dowodem awarii Artemis. Brak heartbeat lokalnego i dowód utraty postępu to osobna przesłanka.

Watchdog sprzętowy i logiczny: monitorować postęp harmonogramu, magistrali, TM, storage i runtime niezależnie od ticku. Osobna domena zasilania Athena; interlock i fencing zgodnie z architekturą. Każdy aktuator ma zdefiniowany safe state, lokalne warunki veto i readback; nie wszystkie mają bezpieczny stan „OFF”.

## 2. Łącze

Rozdzielić PHY (np. SX1262 P2P) od transportu i od semantyki protokołu. Adapter Poseidon deklaruje MTU, RX/TX window, skuteczny bitrate, ograniczenia emisji, status, czas ostatniej poprawnej ramki, RSSI/SNR, liczniki retransmisji i energię TX/RX. Budżet RF: P_rx = P_tx + G_tx + G_rx − L_path − L_other; margin = P_rx − sensitivity (dla określonych BW/SF/coding/BER). Nie mylić tego ze zmierzonym goodput. Dobór pasma, mocy, anteny, kanału i ograniczeń czasowych zgodnie z aktualnymi regulacjami lokalnymi; brak dowolnego ciągłego nadawania. Nie zakładać LoRaWAN/internetu/IP na ostatnim odcinku. Gateway tłumaczy ramki na trwały event stream, nie na chwilowe MQTT bez bufora.

Przy efektywnym goodput 100 bit/s (po narzucie, przy nieprzerwanym oknie): 16 KiB ≈ 21,85 min; 1 MiB ≈ 23,3 h. Przy 32 B/min średni payload to tylko 4,27 bit/s. Narzut ramek, odpowiedzi, powtórki, regulatoryjne limity i duty cycle dodatkowo redukują dostępną przepustowość, jeśli nie zostały już uwzględnione w goodput. Kontakt okresowy wymaga planowania okien i store-and-forward; bez downlinku nie ma potwierdzenia aktualizacji.

| Priorytet | Kolejka | Przykłady |
|---|---|---|
| P0 | zarezerwowana, nie wypierana przez P1–P4 | SAFE beacon, przyczyna resetu, critical fault, stan rescue, potwierdzenie istotnej TC |
| P1 | trwała, z limitem i TTL | istotne zmiany stanu, komendy i ich statusy |
| P2 | coalescing per signal, okresowy snapshot | heartbeat, energia, health, RSSI/SNR |
| P3 | delta/batch i rotacja | payload, trend, zwykłe pomiary |
| P4 | preemptible, resumable | dump, bulk plik, fragment OTA |

OTA może uzyskać okresowe przydziały P4, ale nie zagłodzić P0. Fairness dla reszty, bounded queue, jawna polityka drop/expire, overflow counters, rate-limit powtórzeń awarii i zachowanie najważniejszego alarmu. Całkowicie skończona pamięć nie gwarantuje zachowania wszystkich zgłoszeń; zachować ostatnią generację i liczbę odrzuconych rekordów.

## 3. MARS TM/TC v0 — szkic binarny

Big-endian, bez wyrównania pamięci, jawne wersje. Słownik ID, jednostek, skal, quality, typu danych oraz kompatybilnych zmian opisany wersjonowanym schematem. Transport fragmentuje większe wiadomości, maksymalny fragment wyznacza PHY MTU; parser odrzuca zbyt duże ramki, nieznane obowiązkowe pola, niezgodną wersję lub długość.

| Pole | B | Znaczenie |
|---|---:|---|
| version/type | 1 | po 4 bity |
| flags/priority | 1 | tryb, priorytet, fragmentacja |
| source / destination | 2 + 2 | adres w sieci |
| stream | 1 | kierunek i logiczny kanał |
| boot/session epoch | 4 | trwała, niepowtarzalna generacja per źródło i klucz |
| sequence | 4 | monotoniczna w stream/epoch |
| length | 2 | bajty payloadu |
| payload | N | typ zależny od wiadomości |
| AEAD tag | 16 | uwierzytelnienie i integralność |
| CRC | 0 lub 2 | opcjonalne w zależności od adaptera, nie mechanizm bezpieczeństwa |

Nagłówek 17 B, AEAD 16 B, razem co najmniej 33 B bez danych, więc np. 20 B TM daje 53 B na tym poziomie. Krótszy rescue format może być osobną wersją z osobnym kluczem i walidowanym threat model, nie przez obcięcie tagu ad hoc. Typy: HEARTBEAT, SNAPSHOT, DELTA, EVENT, TC, TC_STATUS, OTA_MANIFEST, OTA_CHUNK, OTA_STATUS, SYNC. Snapshot określa generację bazową; brak delty → żądanie snapshotu, nigdy rekonstrukcja nieznanych wartości. Event składa się z module_id, fault_code, severity, lokalnego czasu monotonicznego, jakości czasu, boot_id i opcjonalnych detali. Heartbeat zawiera mode, reset cause/counter, energy, owner, bitmapę health, backlog, firmware/schema version w kompaktowej reprezentacji.

AEAD np. AES-GCM albo ChaCha20-Poly1305 przy poprawnych unikatowych nonce; proponowane 12 B nonce = stały kontekst kierunku/stream + source + epoch + sequence, dokładny układ do test vectors. Osobne klucze kierunkowe i per urządzenie/tor, nagłówek jako AAD, identyfikator klucza przez wersjonowaną sesję. Przed wysłaniem pierwszej ramki po resecie przydzielić nowy, trwale zapisany epoch; zapobiec cofnięciu licznika przy rollback storage, odmówić TX przy niepewności co do nonce, obsłużyć wyczerpanie liczników. Retransmisja identycznych zaszyfrowanych bajtów, nigdy innych danych z tym samym nonce; okno antyreplay z trwałym stanem krytycznych TC. Provisioning fizyczny, klucze poza repo, rotacja z nakładającym się oknem i możliwością odratowania; threat model zakłada również złośliwe/powtórzone ramki i utratę czasu UTC. CRC PHY nie zastępuje tagu.

## 4. Telekomendy

Nie dopuszczać bezpośredniego REPL/SSH, zdalnej dowolnej pamięci i natywnych skryptów w torze SAFE. Typowana TC: command_id (unikatowy), target, operation, args, preconditions (oczekiwany stan, owner epoch, minimalna wersja), ważność (UTC ze sprawdzoną jakością lub ograniczenie do konkretnej uwierzytelnionej sesji i challenge z monotonicznym expiry), polityka odpowiedzi. Gateway i urządzenie niezależnie weryfikują role i ważność. Uplink wysłany ≠ odebrany ≠ wykonany.

Cykl: QUEUED → SENT → RECEIVED (uwierzytelnione i zapisane) → ACCEPTED/REJECTED → EXECUTING → SUCCEEDED/FAILED; dodatkowe EXPIRED, UNKNOWN_RESULT oraz VERIFIED_BY_TELEMETRY. Trwały command journal zapisuje ID, plan i wynik; duplikat zwraca poprzedni status, nie ponawia działania. Dla fizycznej akcji bez idempotentnego readback po power loss między wykonaniem a zapisem zgłoszenie UNKNOWN_RESULT i rekoncyliacja, bez udawania exactly-once. Preferować „ustaw X” zamiast „przełącz X”; Ares sprawdza aktualny epoch i interlock w chwili wykonania. TTL wygasa również w kolejce; rozkazów destrukcyjnych nie wysyłać automatycznie po przywróceniu linku. Uprawnienia per operacja, osobne potwierdzenie dla recovery, power-gate, key change; niezmienny lokalny veto. Każda TC ma ślad audytowy na ground i device.

## 5. OTA i odzyskiwanie

Trzy oddzielne płaszczyzny: firmware Artemis A/B, wymienne wersje payloadu, firmware Athena A/B o odrębnej kompatybilności i procesie. Pakiety zawierają podpisany manifest platform/ABI/version/size/chunk geometry/hash/dependencies/compatibility, podpis klucza wydawcy klucz oddzielony od klucza telekomend. Zweryfikować manifest przed rezerwacją miejsca, a pełny SHA-256 i podpis przed aktywacją. Bounded chunks; bitmapa zapisanej i zweryfikowanej zawartości (atomowy checkpoint), żądanie brakujących zakresów, resume po utracie linku/zasilania. Obraz nie startuje, dopóki nie zweryfikowano całości. Delta dopiero po prototypie i pomiarach; baza musi mieć oczekiwany hash, output być pełnym podpisanym obrazem przed przełączeniem. Nie usuwać jedynej zdrowej kopii pod presją storage.

Przebieg: OFFER → CHECK (energia, miejsce, podpis, kompatybilność) → DOWNLOAD → VERIFY → STAGED → ACTIVATE (jawna polityka operatora/misji) → TRIAL → COMMIT lub ROLLBACK. Trial testuje zegar, scheduler, journal/config, FDIR, radio na obu kierunkach lub z Athena/gateway w określonym zaplanowanym oknie kontaktowym, nie tylko uruchomienie main(). Brak kontaktu w zaplanowanym limicie nigdy nie potwierdza obrazu; przejście do rollback po uzgodnionym budżecie prób i czasu, nie pętla restartów w trakcie normalnej ciszy radiowej. Utrzymać stary ABI, snapshot starej konfiguracji lub migrację odwracalną do czasu commit. Konfiguracja również A/B. Zmiana Athena tylko gdy Artemis na zweryfikowanej wersji i co najmniej jeden sprawny kanał ratunkowy; nie aktualizować jednocześnie obu. Nie zapisywać eFuse lub bootloadera przez rutynową OTA.

ESP-IDF standardowe app OTA i rollback stanowią baseline, ale kombinacja Secure Boot, flash encryption, anti-rollback oraz dopuszczalnych typów partycji recovery musi być potwierdzona dla danego targetu i wersji ESP-IDF. Anti-rollback w eFuse ma nieodwracalne konsekwencje; starszy znany obraz może przestać się uruchamiać. Nie zakładać obecności bootowalnej partycji factory/test w takim profilu. Odtworzenie Artemis z Athena wymaga zweryfikowanej ścieżki bootstrap dla konkretnej konfiguracji zabezpieczeń, interfejsu reset/strapping i własnej kopii/bezpiecznego downloadu. To osobne wymaganie T13, a nie funkcja wynikająca z samego A/B. Jeżeli jej nie uda się uruchomić, dany profil nie spełnia wysokiej odporności. Nie ma gwarancji po utracie obu komputerów, wszystkich anten lub zasilania.

Źródła: [ESP-IDF OTA](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/ota.html), [CCSDS Space Packet Protocol](https://ccsds.org/Pubs/133x0b2e2.pdf), [NASA DTN](https://www.nasa.gov/reference/delay-disruption-tolerant-networking-overview/). Inspiracja, nie zgodność normatywna.
