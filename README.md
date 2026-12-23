# Sky tonight

**[Open it](https://amogh-code.github.io/sky-tonight/)**. Every satellite over your head, live, in the browser.

![Dusk over Bengaluru, with hundreds of satellites drawn over the skyline](shots/dusk.jpg)

Pull down the sun and the lights come out. Tap one to see what it is. Slide up the lift on the right to leave the ground and see all of them at once.

Built by Amogh Sai Krishnan. More at [All my cool projects](https://amogh-code.github.io/).

## What you can do

- See how many satellites are above you now, and how many of those your eyes could catch.
- Slide through the night on the ribbon. Every white arc is a satellite you could see.
- Press play for one evening in a minute.
- Swipe the way a light went, and it tells you what it was.
- Play: throw a ball into orbit, slow a satellite down, turn day into night, bend an orbit, lose your phone's GPS, break a satellite.

On a laptop: arrow keys look around, space plays the night, `U` flies up, `N` returns to now, `P` opens the games. On a phone it can be added to the home screen, works offline with the last orbits it saw, and can follow where you point it.

## How it works

| | |
|---|---|
| Orbits | CelesTrak's public lists, fetched four times a day by a [scheduled job](.github/workflows/refresh.yml) and packed into one 0.5 MB file (`tools/build-data.mjs`) |
| Positions | SGP4 in two background threads every 60 seconds; the graphics card fills in the motion between |
| Sky colour | sunlight scattered through air, dust and ozone, computed for the real Sun, after Hillaire 2020 |
| Can you see it? | above the horizon, outside Earth's shadow, and brighter than your sky allows |
| Brightness | published averages for each big fleet, otherwise measured or size-based estimates |
| Stars, Moon, planets | real positions for the moment shown |

No build step, no server, no account, no tracking, no AI. Your location stays in the page.

## Honest limits

- Brightness is an estimate. Satellites tilt, tumble and flash. Expect to be off by a step or two.
- Orbits age. If a satellite fired its engine after the last list, it will be somewhere else.
- Some military satellites are not on the public list, so they are missing.
- It shows working satellites, the brightest dead ones, and pieces of four big break-ups. Most other junk is left out.
- It doesn't know about clouds, trees or buildings.
- The Milky Way is drawn brighter than your eyes would see it.
- "Break one" is a simplified model: 900 pieces, Earth's bulge and a simple rule for air drag.

## Run it

```sh
npx http-server .            # then open the address it prints
npm test                     # orbit maths against the published SGP4 test results
node tests/browser.mjs       # uses the page in a real browser (needs Playwright)
node tools/build-data.mjs    # fetch fresh orbits; CelesTrak allows this once every two hours
```

The orbit code matches all 666 published SGP4 check points to within a millimetre.

## Sources

- Orbits: [CelesTrak](https://celestrak.org/)
- Fleet brightness: Mallama and Cole, [MNRAS Letters 2025](https://academic.oup.com/mnrasl/article/544/1/L15/8251664) and [arXiv 2612.15623](https://arxiv.org/abs/2612.15623)
- Orbit model: Vallado and others, [Revisiting Spacetrack Report #3](https://celestrak.org/publications/AIAA/2006-6753/)
- Sky colour: Hillaire, [A Scalable and Production Ready Sky and Atmosphere Rendering Technique](https://sebh.github.io/publications/egsr2020.pdf)
- Milky Way: [NASA Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851)

Code: MIT. Parts made by others: [vendor/LICENSES.md](vendor/LICENSES.md).
