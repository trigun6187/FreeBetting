# FreeBetting

A browser-based 3D American roulette table built for GitHub Pages.

## What is inside

- 3D double-zero roulette wheel rendered with Three.js and WebGL
- Rotor spins continuously; the ball is thrown the opposite way with a custom polar physics simulation
- Ball loses speed, drops from the outer track, clicks through the frets and settles into a pocket
- Collision-driven ball clicks plus ball-rolling audio
- American roulette table layout with straight, red/black, odd/even, high/low, dozen and column bets
- Play-money bankroll with $1, $5, $25 and $100 chips
- Undo, clear and rebet controls
- Results history and persisted play balance
- Responsive desktop and mobile layout

## Run locally

Open `index.html` through any static server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Deploy

The site is a static build. GitHub Pages serves the `main` branch root.

## Notes

This is a play-money project. It does not accept real wagers, payments or accounts.
