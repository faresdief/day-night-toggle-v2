# Day / Night Toggle

A single-page day/night switch rendered with WebGL (Three.js). The moon and sun are real
lit spheres, the track is a signed-distance shader with an inner shadow and a groove, and
flipping the switch slides the moon across the sun into a total eclipse while a star-trail
vortex spins up.

- One page, no framework, no build step.
- Mobile first: the pill sizes from the viewport, no layout shift on toggle.
- Respects `prefers-reduced-motion` (the transition becomes an instant swap).
- Keyboard: Space / Enter. `role="switch"` with `aria-checked` and a state-aware label.
- Remembers the last state in localStorage.

Live: https://faresdief.github.io/day-night-toggle-v2/
