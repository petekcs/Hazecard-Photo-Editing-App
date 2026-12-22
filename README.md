# Hazecard

![Hazecard: photo posters in your pocket](docs/01-overview.png)

A photo poster maker that runs in the browser. Add a photo, then caption it, filter it, layer it or turn it into a collage, and save a JPEG.

Everything happens on your device: photos and projects stay in your browser and are not uploaded.

## Download for Android

**[⬇ Download Hazecard.apk](https://github.com/petekcs/Hazecard-Photo-Editing-App/releases/latest/download/Hazecard.apk)** (Android 10 or newer)

1. Open the link on your phone and download the file.
2. Open it, and when Android asks, allow your browser to install apps.
3. Tap **Install**.

Updating from 1.0? Save any pictures you want to keep, then uninstall the old app first: 1.1 is signed with a new key, and uninstalling removes saved projects.

This is a direct download, not from an app store, so Android may warn you about it.

## Screenshots

The pictures in them are generated artwork.

![Captions and location](docs/02-captions.png)

![Photo layers and collage](docs/03-layers-collage.png)

![Filters and editing](docs/04-filters-editing.png)

![Weather effects](docs/05-weather.png)

## Features

- Place-card captions and big worn-ink words, with your own `.ttf` / `.otf` fonts
- Photo, gradient, solid colour or collage backgrounds (eight layouts)
- Extra photo layers you can drag, pinch and rotate, with alignment guides
- Light, colour, grading and effects editing
- Lightroom / Camera Raw `.xmp` preset import (approximated, not identical to Lightroom)
- Fog, smoke, rain and snow: tap a name to add it, tap it again to remove it
- Free crop with common-format snapping, and social and print sizes
- Location text from a photo's GPS, your device or pasted coordinates
- Projects, undo / redo and saved looks

## Run it

There is no build step and nothing to install. Serve the folder over HTTP:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` straight from disk mostly works, but the sample presets will not load.

## Host it on GitHub Pages

In your repository go to **Settings → Pages**, choose **Deploy from a branch**, then pick `main` and `/ (root)`.

## Android app

`android/` wraps the same web files in an app that saves to your gallery and can read your location. With Android Studio installed:

```bash
cd android
./gradlew assembleDebug
```

The APK appears in `android/app/build/outputs/apk/debug/`. The app asks for location when you tap *Where I am now*, and for photo access so that picked photos keep their GPS position. Both can be refused. Fonts and the `.zip` reader still load from the web.

To make a download version signed with your own key, create one with the alias `hazecard` using Java's `keytool`, then run `./release.sh`. It asks for the password and does not store it. The key is expected at `~/hazecard-release.jks`; never commit it.

## Make it yours

| To change | Edit |
| --- | --- |
| Colours and layout | `css/styles.css` (colour variables are at the top) |
| Ready-made looks, fonts, default words | `js/state.js` |
| Collage layouts | `LAYOUTS` in `js/collage.js` |
| Cities used to name a location | `js/cities.js` |
| Sample filters | `presets/`, and the list in `js/main.js` |
| Output sizes | top of `js/crop.js` |

## Code map

Plain JavaScript files sharing one global scope; `index.html` loads them in order.

| File | What it does |
| --- | --- |
| `engine.js` | Draws the poster; weather; `.xmp` filter engine |
| `editing.js` | Photo storage in memory, photo edits and layers |
| `collage.js` | Collage layouts and frames |
| `guides.js` | Alignment guides and crop formats |
| `cities.js`, `location.js` | GPS and place names |
| `projects.js` | Saving and reopening projects |
| `state.js` | Shared state, looks, undo, storage |
| `preview.js`, `gestures.js` | On-screen preview and touch input |
| `widgets.js`, `panels.js`, `filters.js`, `crop.js` | Controls |
| `export.js` | Font import and JPEG export |
| `main.js` | Start-up and button wiring |

## Good to know

- Needs a current browser. It loads [JSZip](https://stuk.github.io/jszip/) from cdnjs and fonts from Google Fonts, so the first load needs an internet connection.
- Projects live in browser storage. Clearing site data deletes them, so save finished pictures.
- Reading your current position needs HTTPS (or localhost) and your permission.
- Some phones remove GPS data from photos picked in the browser. HEIC photos may not open in every browser.

## Licence

[MIT](LICENSE): use it, change it and share it. JSZip and the fonts have their own licences. Lightroom and Camera Raw are trademarks of Adobe; this project is not affiliated with Adobe.
