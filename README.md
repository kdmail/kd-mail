# KD Mail

Kristendemokraternes eget mailprogram til Windows, macOS og Linux. Det er en
fork af Mozilla Thunderbird (ESR) med KD's navn, logo, farver og ikon og med
automatisk opsætning af @kd.dk-mail (Simply.com) og KD-signatur.

## Sådan virker forken

`build.sh` henter Mozillas officielle danske Thunderbird-pakker og bygger dem
om til KD Mail:

| Hvad | Hvor |
|---|---|
| Navnet "KD Mail" i hele programmet | `scripts/rebrand.py` (brand.ftl/.properties/.dtd i omni.ja) |
| App-ikon og logoer | `branding/` → omni.ja, Windows-exe, macOS .icns, Linux-ikoner |
| Egen profil, adskilt fra en evt. Thunderbird | automatisk (Thunderbird giver hver installation sin egen profil) |
| KD-farver (blå #00238C, orange #F58220) | `extension/background.js` |
| Kontoopsætning og signatur | `extension/` (indbygget, kan ikke fjernes) |
| Låste indstillinger, ingen Mozilla-opdateringer | `distribution/policies.json` |
| Installationsprogrammer | `scripts/package-*.sh`, `packaging/` |

Resultat i `dist/`:

- **Windows:** `KD-Mail-Setup-<version>.exe`. Installeres pr. bruger og kræver ikke administrator.
- **macOS:** `KD-Mail-<version>-macOS.pkg` (anbefalet) og `KD-Mail-<version>-macOS.dmg`. Universel (Intel og Apple Silicon), ad hoc-signeret på en rigtig Mac med Apples `codesign`.
- **Linux:** `kd-mail_<version>_amd64.deb` (Ubuntu/Debian/Mint) og `kd-mail-<version>.x86_64.rpm` (Fedora/openSUSE).

## Byg og udgiv

**Udgiv en ny version til brugerne:** Actions → **Byg KD Mail** → **Run workflow** → sæt kryds i
**Udgiv som ny version til brugerne** → **Run workflow**. Efter ca. 25 minutter ligger en ny
udgivelse under **Releases** med installationsfiler og vejledning på dansk.

**Faste links til kd.dk**, der altid peger på den nyeste version:

- Windows: https://github.com/kdmail/kd-mail/releases/latest/download/KD-Mail-Windows.exe
- Mac: https://github.com/kdmail/kd-mail/releases/latest/download/KD-Mail-Mac.pkg
- Linux (Ubuntu/Mint/Debian): https://github.com/kdmail/kd-mail/releases/latest/download/KD-Mail-Linux.deb
- Linux (Fedora/openSUSE): https://github.com/kdmail/kd-mail/releases/latest/download/KD-Mail-Linux.rpm
- Oversigt: https://github.com/kdmail/kd-mail/releases/latest

**Kun til test:** Kør workflowet uden kryds. Filerne ligger så under *Artifacts* på kørslen.
Hver mandag bygges der automatisk uden udgivelse, men KD-tilføjelsen opdateres altid hos brugerne.

## Nye versioner

- **Ny Thunderbird:** Kør workflowet. `TB_VERSION=esr` i `kdmail.conf` henter altid den nyeste ESR.
- **Kun KD-ændringer** (signatur, farver m.m.): Tæl `KD_REVISION` op i `kdmail.conf`.
- Brugerne installerer en ny version oven i den gamle. Konto, mails og signatur bliver liggende.

## Installation for brugerne (usignerede filer)

Indtil filerne signeres, advarer styresystemet første gang:

- **Windows:** "Windows beskyttede din pc" → **Flere oplysninger** → **Kør alligevel**.
- **macOS:** Dobbeltklik på .pkg-filen → OK → **Systemindstillinger → Anonymitet og sikkerhed → Åbn alligevel** → følg installationen. Derefter starter KD Mail uden flere advarsler.
- **Linux:** Dobbeltklik på .deb- eller .rpm-filen → **Installér** i Software-centret.

Advarslerne forsvinder, når filerne signeres. Det kræver et Apple Developer ID
(99 USD/år) og et Windows-kodesigneringscertifikat.

## Licens

Thunderbird er udgivet under Mozilla Public License 2.0. KD Mail ændrer
MPL-filer (brandingtekster), så kildekoden i dette repository skal være
offentligt tilgængelig for dem, der får KD Mail. Et offentligt GitHub-repository
er nok. Navnet "Thunderbird" og dets logo bruges ikke i KD Mail. Programmet
oplyser blot, at det er baseret på Mozilla Thunderbird.
