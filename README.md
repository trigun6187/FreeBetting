# FreeBetting

A browser-based 3D American roulette table built for GitHub Pages.

## What is inside

- 3D double-zero roulette wheel rendered with Three.js and WebGL
- Rotor spins continuously at 20 rpm (one full turn every 3 seconds); the ball is thrown the opposite way with a custom polar physics simulation
- Ball orbits on the inclined outer track with quadratic drag and rolling friction, leaves the rim at the critical centrifugal speed, spirals down the stator bowl, hits a diamond deflector and skips 5–6 pockets on average (range 4–8) before settling
- Realistic textured 3D croupier behind the wheel (CC0 model, rigged for the throw in code); he winds up, throws the ball and returns to idle
- Collision-driven ball clicks plus ball-rolling audio, including a distinct deflector clack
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

## Physics references

- Small, M. and Tse, C.K., `Predicting the outcome of roulette` (2012), arXiv:1204.6412
- Eichberger, J.-I., `Roulette Physics` (2003)
- `Dynamics of Gambling: Origins of Randomness in Mechanical Systems`, Strzalko et al. (2009)

## Art credit

- Croupier: `Man in Shirt and Tie`, Mint.gg, CC0 1.0 Universal

## Notes

This is a play-money project. It does not accept real wagers, payments or accounts.
