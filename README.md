# FilmLog

Persoonlijk filmlogboek als web app. Open het op je telefoon, voeg toe aan je homescreen, klaar.

## Hoe te gebruiken

1. Ga naar de URL van deze app op je telefoon
2. Tik op **Deel** → **Zet op beginscherm** (iOS) of **Installeren** (Android)
3. Open de app, voer je OMDb API-sleutel in
4. Begin met het loggen van films!

## OMDb API-sleutel

Gratis aan te vragen op [omdbapi.com/apikey.aspx](https://www.omdbapi.com/apikey.aspx).
Voer de sleutel in bij de eerste keer openen, of later via Instellingen.

## Functies

- Films toevoegen met automatische IMDb-verrijking
- Bioscoop of thuis bijhouden
- Persoonlijk oordeel + score (1-10)
- PDF export van je complete filmlogboek
- CSV import van bestaande filmlijst
- JSON backup/restore
- Werkt offline (PWA)

## Aanbevelingen en smaakduiding

Hiervoor roept de app geen AI aan en is geen Anthropic-sleutel nodig. Claude maakt de tips en de smaakduiding buiten de app en zet ze als JSON-bestand in deze repo; de app toont alleen wat daar staat.

- FilmLog-tips: `data/aanbevelingen.json`
- Smaakduiding (stats.html): `data/smaakduiding.json`
- BoekLog-tips: `boeklog/data/aanbevelingen.json`

Werkwijze: vraag in een Claude Code-sessie die toegang heeft tot deze repo om bijvoorbeeld "10 filmtips", "tips rond Japan" of "een nieuwe smaakduiding". Claude leest `data/films.json` (of `boeklog/data/boeken.json`), werkt het bestand bij en zet het op `main`. Een gewone Claude-chat kan niet in de repo schrijven.

## Fotoherkenning (enige betaalde API)

Film toevoegen via een foto van de poster, en boek toevoegen via een foto van de kaft, gebruiken Claude via je eigen Anthropic API-sleutel. Die sleutel staat alleen in je browser en voer je in bij Instellingen → Fotoherkenning. Zonder sleutel werkt de rest van de app gewoon.

## CSV formaat

```csv
filmtitel,kijkdatum,locatie
The Shawshank Redemption,15-03-2024,bioscoop
Pulp Fiction,22-01-2024,thuis
```

## Zelf hosten

Push naar een GitHub repo en zet **GitHub Pages** aan (Settings → Pages → Source: main branch).
Je app draait dan op `https://<gebruikersnaam>.github.io/<repo-naam>/`.
