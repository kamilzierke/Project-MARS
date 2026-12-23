# M.A.R.S. — plan kwalifikacji PoC

Poniższe to testy do wykonania, nie deklaracja ich wyniku. Progi liczbowe są roboczymi kryteriami pierwszej iteracji, wymagają zatwierdzenia i dostosowania do misji. Zapisuj hash firmware/konfiguracji, wersję schematu, hardware/BOM, przebieg przyrządu, RF capture, raw events i wyniki; każda niezgodność blokera pozostaje otwarta, nawet przy działającym demo.

| ID | Obszar | Eksperyment / kryterium PoC |
|---|---|---|
| T01 | Baseline | Udokumentowany profil i pinout, wersja IDF, transceiver, partition table, BOM, odtwarzalny build na czystym środowisku; profil nie kwalifikuje się bez tych danych. |
| T02 | Pamięć | Zmierzyć rozmiary obrazów, worst-case heap/stack i PSRAM (nie wszystkie alokacje mogą jej używać); dwa podpisane obrazy plus journal/rezerwa; stress przy minimalnym heap, brak OOM krytycznego. |
| T03 | VM | Porównać native, WAMR i ew. alternatywy: czas startu, energia, peak heap, rozmiar pakietu, jitter i czas reakcji. Test infinite loop, OOB i niedozwolony host-call, kill w limicie, Hermes i watchdog nadal dostępne. |
| T04 | Energia | Pomiar na źródle i domenach: startup, active/sleep, TX/RX, brownout, SOC, kalibracja INA względem miernika; wyłączyć Artemis i sprawdzić pobór Athena/radio. Udokumentować back-powering i termikę. |
| T05 | Niezależność | Fizyczna utrata Artemis, reset storm, bus stuck i wspólna szyna; Athena pozostaje dostępna na osobnym radiu, nie steruje wspólną domeną bez izolacji. Sprawdzić również awarię wspólnego zasilania; jawny SPOF. |
| T06 | Arbiter | Symultaniczny boot, spóźniona stara komenda, utrata heartbeat, reset podczas handover. 100 cykli fault injection: brak jednoczesnego sterowania, udokumentowane przejścia i veto. |
| T07 | FDIR | Zawieszenie tasku przy prawidłowym timer heartbeat, fault Athena, watchdog, sensor invalid. Retry/backoff/kwarantanna, brak reset storm, SAFE i przyczyna widoczne na ground. |
| T08 | Zasoby | Zatkać Apollo, przepełnić kolejkę, uszkodzić moduł, wywołać timeout host-call. Właściwy fault, degradacja tylko danej funkcji, P0 i core nie są zagłodzone. |
| T09 | OTA / link | 1–30% losowej utraty, reorder, burst disconnect, różne MTU; transfer fragmentów wraca bez ponownego pełnego pobierania; hash na końcu. |
| T10 | OTA / trial | Niebootujący obraz i obraz bootujący bez linku; rollback po ustalonych warunkach, brak potwierdzenia na podstawie samego main(); konfiguracja starego obrazu działa. |
| T11 | Autentyczność | Podmieniony, niepodpisany, obcy target, niewłaściwy ABI, downgrade, replay manifestu; nic nie aktywuje nieautoryzowanego kodu; znane dobre recovery nadal możliwe. |
| T12 | Power-cut | Losowy power-cut przy zapisie bitmapy, config, app, journal i aktywacji; min. 100 powtórzeń/klasę w stanowisku testowym; nie utracić ostatniego zdrowego obrazu i config. |
| T13 | Rescue | Odzyskanie Artemis z uszkodzoną aplikacją/slotami przez niezależny bootstrap bez fizycznego dostępu operatora. Sprawdzić dokładnie Secure Boot, encryption i anti-rollback na odrębnym egzemplarzu. Nie programować nieodwracalnych eFuse przed zatwierdzeniem projektu. Nieskuteczne recovery blokuje profil. |
| T14 | RF | Pomiar PER vs tłumienie, czas antenowy, skuteczny goodput i energia/byte dla profili, retransmisji i okien RX. Potwierdzić zgodność pasma i limitów emisji oraz asymetrię linku. |
| T15 | TM | 24 h bez linku, później synchronizacja snapshot/delta; odrzucanie replay/reorder, prawidłowy wiek, jakość, reset counter; zachowanie P0 i jawne luki, brak fałszywego nominal. |
| T16 | TC | Powtórzenie i reordering, zły klucz, reset przy wykonaniu, expiry i zły owner epoch. Sprawdzić idempotencję, journal, UNKNOWN_RESULT, monotoniczne nonce mimo przerw, aktualizację kluczy. |
| T17 | Retencja | Zapchać P2–P4, wysypać SD, przerwać zapis, saturate P0; nośnik i bufory nie blokują rescue, bounded memory i jawne drop counter; sprawdzić boot scan i trwałość. |
| T18 | HMI | Symulacja utraty łącza, różne stany reported/observed/desired, brak czasu/quality, alarm ACK a fault clear, odzyskanie lub opóźnienie. Sprawdzić, czy UI nie pokazuje niepotwierdzonego nominal. |
| T19 | HMI ergonomia | Porównać BLUE/AMBER, identyfikację właściwej domeny błędu i time-to-diagnosis, klawiaturę oraz layout desktop/mobile; zgodność grafu z hardware dopiero po powstaniu schematów. |
| T20 | TinyML | Wyłącznie payload: zużycie RAM/CPU/energii, baseline vs model, degradacja/wyłączenie bez utraty core, brak prawa do krytycznego sterowania. |
| T21 | Reproducibility | CI, parser fuzzing, unit/host tests, signed artifact/process, zidentyfikowane wersje zależności i licencje oraz decyzja właściciela o LICENSE; odtwarzalność testów z logów. |

## Etapy, gates i decyzje
1. P0: baseline (T01/T02), fizyczna izolacja, FDIR, watchdog (T04–T07), native core. PoC może być przewodowy w laboratorium, ale wszystkie akcje po deploy przechodzą przez ten sam TC kontrakt.
2. P0: RF, uwierzytelniony P0/P1 heartbeat i TC, proste deterministic autonomy, niezależny rescue (T13–T17). Odrzucić profil jeśli rescue wymaga ręcznego kabla.
3. P0: A/B, manifest, power-cut oraz trial rollback (T09–T13). Pozostawić bootloader niezmienny. Udowodnić odtwarzanie po symulowanych awariach.
4. P1: runtime payload i budżety zasobów (T03/T08), małe pakiety, kwarantanna; VM nie jest warunkiem przejścia 1–3.
5. P1: HMI z rzeczywistymi danymi gateway, testy operatora (T18/T19), rozszerzenie payload (T20), dokumentacja/CI (T21).
6. Dopiero po przejściu gates — długoterminowy test bez fizycznego dostępu, przy kontrolowanych warunkach i możliwości bezpiecznego przerwania eksperymentu. To nie jest lotnictwo ani certyfikowane urządzenie kosmiczne.

Otwarte ADR: ADR-01 runtime po benchmarku; ADR-02 docelowe MCU i tor recovery; ADR-03 RF/pasmo/duty cycle i kontakt plan; ADR-04 schemat zasilania/bezpieczne stany per peryferium; ADR-05 threat model, klucze, anti-rollback; ADR-06 licencja; ADR-07 flash layout i wear; ADR-08 DDL katalogu TM.

## Wynik testu demonstratora UI (2026-12-23)
`node mission-control/test.cjs` — test logiki JS z minimalnym mockiem DOM, niezależny od dodatkowych pakietów. Obejmuje 5 scenariuszy, 13 węzłów, wybór węzła, ACK bez clear, symulowane fazy TC / expiry, motyw i czyszczenie kolejki przy zmianie scenariusza. Przeszedł lokalnie. Próba testu Playwright z Chromium nie wystartowała (brak właściwego pliku wykonywalnego przeglądarki w środowisku). **Renderowanie, realna dostępność klawiaturowa i responsywność nie zostały potwierdzone.** Nie jest to zaliczenie T18/T19 ani pozostałych testów kwalifikacyjnych.
