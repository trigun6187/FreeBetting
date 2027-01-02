# FreeBetting

A play-money browser arcade built for GitHub Pages. The home page offers Vegas Roulette, Emerald Wild slots, 21 Blackjack and heads-up Texas Hold'em.

## What is inside

- Home page with game cards and a direct path into each table
- 3D double-zero roulette wheel rendered with Three.js and WebGL
- No dealer or live-host overlay; the wheel is the full stage
- Rotor spins continuously at 20 rpm (one full turn every 3 seconds); the ball is thrown the opposite way with a custom polar physics simulation
- Ball orbits on the inclined outer track with quadratic drag and rolling friction, leaves the rim at the critical centrifugal speed, spirals down the stator bowl, hits a diamond deflector and skips 5–6 pockets on average (range 4–8) before settling
- Collision-driven ball clicks plus ball-rolling audio, including a distinct deflector clack
- American roulette table layout with straight, red/black, odd/even, high/low, dozen and column bets
- One to five random lucky numbers each round carry 50x to 500x straight-up multipliers; ordinary straight-ups pay 29:1 to fund them, outside bets are unchanged
- Play-money bankroll with $1, $5, $25 and $100 chips
- Undo, clear and rebet controls
- Results history and persisted play balance
- 21 Blackjack: six-deck shoe, dealer stands on all 17s, blackjack pays 3 to 2, hit/stand/double, card animations
- Texas Hold'em: heads-up no-limit against Viper, $1/$2 blinds, four betting streets, hand evaluator, bot decisions, fold/call/raise with raise slider, and a toggleable Hand Coach that reads your cards and draws
- Mobile layout: the full board, wheel, controls and history fit common phone screens without sideways scroll or vertical overflow on 390x844; shorter screens compact further

## Run locally

Open the project through any static server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` for the home page or `http://localhost:8000/roulette.html` for the table.

## Deploy

The site is a static build. GitHub Pages serves the `main` branch root.

## Physics references

- Small, M. and Tse, C.K., `Predicting the outcome of roulette` (2012), arXiv:1204.6412
- Eichberger, J.-I., `Roulette Physics` (2003)
- `Dynamics of Gambling: Origins of Randomness in Mechanical Systems`, Strzalko et al. (2009)

## Notes

This is a play-money project. It does not accept real wagers, payments or accounts.
