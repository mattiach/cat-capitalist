# Cat Capitalist previews

The preview images are generated from the screenshots in screenshots/ and the HTML pages in src/. The screenshots come from the real game, each with its own made-up save, so the money, Golden Fish, Diamonds and favorite cat differ from one to the next.

| Screenshot   | Preview        | Main content                              |
| ------------ | -------------- | ----------------------------------------- |
| game.png     | businesses.png | Businesses and their progress bars        |
| managers.png | managers.png   | Manager roster and hiring status          |
| cattery.png  | cattery.png    | Cat portrait, accessories, and collection |
| boutique.png | boutique.png   | Accessories and prices                    |
| victory.png  | victory.png    | Victory screen once everything is owned   |

Run from the Cat Capitalist project root:

| Command                     | What it does                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------- |
| `pnpm generate:screenshots` | Plays each scene in a headless Edge and writes the 1920×1080 PNGs to screenshots/ |
| `pnpm generate:previews`    | Builds the previews from the screenshots                                            |

Add names to retake only some screenshots, such as `pnpm generate:screenshots game cattery`. The saves, and the moment each picture is taken, are in `SHOTS` in scripts/generate-screenshots.js. Your own save is never touched. The cat moves in real time, so check that it was caught at a good moment.

The previews are 1920×1080 PNGs in preview/renders/16-9/, one per page in src/16-9/. Set EDGE_PATH if Edge is installed elsewhere.

The promotional film in video/ uses the same screenshots; see [video/README.md](video/README.md).
