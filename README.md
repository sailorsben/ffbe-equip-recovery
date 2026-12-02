# FFBE Equip Next Recovery

[Recover My Saves](https://sailorsben.github.io/ffbe-equip-recovery/) downloads the JSON files stored by FFBE Equip Next. It is hosted on GitHub Pages from `main:/docs`.

The Google Identity Services token flow uses a Web OAuth client in the original `ffbeequipnext` Google Cloud project. The browser requests the `drive.appdata` scope. The page lists files from `appDataFolder`, downloads recognized Global and Japan save files through Drive API GET requests, and keeps the access token in memory. When multiple Drive files have the same original name, the newest keeps that name and older copies get numbered filenames. The site uses no backend, storage, or write calls.

`docs/config.mjs` contains only the public Web client ID. The registered JavaScript origin is `https://sailorsben.github.io`. The site does not use an OAuth client secret. The ZIP download uses fflate 0.8.2 with the license in `docs/vendor`.
