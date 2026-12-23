# M.A.R.S. Mission Control — specyfikacja mimic / synoptyka

## 1. Założenie
Pulpit operatora stanowi narzędzie diagnostyczne, nie widok atrakcyjnie wyglądających wskaźników. Dwa motywy oryginalnego interfejsu inspirowane filmowymi panelami technicznymi: ciemny granat, delikatna siatka, schemat centralny z krawędziami domen i oznaczeniem awarii; alternatywny bursztyn/czerń dla diagnostyki elektrycznej i serwisowej. Żadna grafika ani układ kopiujący referencje nie jest częścią repo. Schemat ma reprezentować rzeczywistą wersję topologii, docelowo nałożoną na uproszczone widoki PCB/obudowy, nie fikcyjną dekorację.

- Overview: połączenie główne i rescue, last contact, owner, mode, aktualność, źródło. Centralny mimic pokazuje moduły i fizyczne domeny zasilania, radio i zależności. Zaznaczenie prowadzi do szczegółów.
- Subsystem: wejścia/wyjścia, dependencies, power, temperatury, versions/slots, liczniki restartów, logi, alarm, status i timestamps z jakością. Tryb amber: diagnostyka sterowania i płaszczyzna zasilania; nie odrębna baza danych.
- Events: timeline zdarzeń, awarie, FDIR, kolejka telekomend, ACK/exec/verified, postęp OTA, brakujące zakresy, logi gateway.
- Telemetry: trend z oznaczeniem luk, zakresy, limity, jednostki, źródło i wiek próbek; nie interpolować braku transmisji jako rzeczywistych danych.
- Widok uproszczony na małych ekranach; desktop wielopanelowy. Kontrast, tekst, symbole i ramki, nie tylko kolor. Nie przytłaczać nieistotną telemetrią podczas P0. 

## 2. Model danych
Jedna wersjonowana topologia (MD/JSON jako źródło i eksport dla UI, później generator) dla dokumentacji, diagnostyki i cyfrowego bliźniaka. Węzły: device, MCU, power_domain, radio, bus, sensor, service, runtime, storage, actuator, gateway. Krawędzie typowane: contains, powers, controls, bus, radio, depends. Krawędź ma lokalny i zdalny port, kierunek, fault_domain, krytyczność. Nie wywodzić elektrycznej niezależności z samego logicznego grafu. Każdy węzeł ma trwałe ID, wersję, owner w danym epoch, położenie fizyczne/logiczne i zdefiniowane sygnały, bounds, heartbeat expected interval, stale_after. Metadane sygnału nie muszą lecieć w każdej ramce.

Przykład rekordu po normalizacji (ground, nie wire format):
```json
{
  "node_id": "artemis.core",
  "signal_id": 17,
  "schema_version": 1,
  "value": "RUNNING",
  "quality": "VALID",
  "source": "athena.sentinel",
  "boot_id": 8,
  "seq": 1427,
  "device_monotonic_ms": 801220,
  "event_utc": null,
  "received_utc": "2026-12-23T12:00:00Z",
  "freshness": "FRESH"
}
```
Zachować boot_id/seq dla reorder, duplikaty nie zmieniają wieku próbki. Czas odbioru to nie czas zdarzenia; przy niewiarygodnym UTC pokazać monotonic/podany wiek i czas odbioru. Freshness na podstawie zegara ground i kontraktu (plus szacowany wiek source, jeśli możliwy), FRESH/STALE/UNKNOWN; quality VALID/SUSPECT/INVALID/NOT_APPLICABLE. Stale może współistnieć z last-known FAULT; UNKNOWN oznacza brak podstaw do statusu. OFF/STOPPED tylko potwierdzony stan. Wartość desired (polecenie), reported (raport urządzenia), observed (niezależny odczyt) to osobne atrybuty. Bez autorytatywnego źródła nie promować desired do reported. ACK alarmu nie oznacza rozwiązania awarii. Nie przeliczać stale na nominal ani alarm clear przy braku danych.

## 3. Kanał ground i sterowanie
Ground gateway dekoduje przez wersjonowany katalog, przechowuje raw + parsed w append-only stream i wystawia read model oraz API status/TC po uwierzytelnieniu. UI może pracować w LAN bez internetu i odczytywać ostatnią zapisaną topologię, z wyraźnym age. Home Assistant/MQTT mogą konsumować read-only telemetry; nie są koniecznym elementem flight core ani rescue. Rola operator/viewer/maintainer. Potwierdzenie dla akcji krytycznych i sprawdzenie skutku na ground; stan niezależny od UI, jednoznaczne command_id, TTL i operator. Brak autoryzacji lub brak potwierdzonego owner → kontrolki nie pozwalają na ryzykowną operację. Podstawowe request status może zostać zakolejkowane z TTL; automatyczny retry nie wykonuje ponownie efektu.

## 4. Prototyp
[mission-control/index.html](../mission-control/index.html) jest autonomiczną demonstracją HTML uruchamianą lokalnie. Dane i topologia są demonstracyjne, nie pochodzą z urządzenia i nie implementują rzeczywistej komunikacji ani kryptografii. Scenariusze: nominal, link loss, Artemis fault/Athena takeover, low power, recovery. Kliknięcie/klawiatura pozwalają wybrać węzeł; motywy BLUE i AMBER; request status i acknowledge alarm to symulacja telekomendy i operacji lokalnej, nie sterowanie rzeczywistym sprzętem. Schemat topologii i relacji jest logiczny, nie zweryfikowanym PCB. Następna iteracja: generować węzły i połączenia z jednego pliku topologii, podłączyć gateway, dodać history replay, rzeczywiste trendy, plan kontaktów oraz zachowywaną historię komend po restarcie UI.
