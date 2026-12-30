# Day & Night

A small day/night pill toggle: a cratered moon, a glowing sun, and a slow drift of stars.

**Live:** https://faresdief.github.io/day-night-toggle-v2/

![The toggle at night](screenshot.png)

## What it does

- Click, tap, swipe, or press Space / Enter to move between a clean daylight page and deep space.
- At night the stars drift and twinkle, the moon picks up a bright rim, and a purple-pink nebula glows behind the pill.
- The choice is saved in `localStorage`. A first visit follows the system's dark-mode setting.

## Run it

Open `index.html`. No build step, no dependencies, no external assets, no web fonts. It works offline and on GitHub Pages.

Files: `index.html`, `styles.css`, `app.js`.

## Notes

- Motion is `transform` and `opacity` only, so the drift stays smooth on a mid-range phone.
- `prefers-reduced-motion` stops the star drift and the nebula, and shortens the fades.
- The control is a real switch: `role="switch"`, `aria-checked`, keyboard operable, 44px+ touch target, no horizontal scroll down to 360px wide.
