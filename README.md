# Antikythera machine

A working 3D model of the Antikythera mechanism, the ancient Greek astronomical computer. You find it corroded on the sea floor, turn the crank to restore it, then see how it predicts eclipses, follows the planets and keeps the Olympic calendar.

![The front dial, with the zodiac, the Egyptian calendar and the planet rings](docs/front-dial.jpg)

Nothing is keyframed. Every pointer moves because of the tooth counts in [`js/train.js`](js/train.js).

## What you can do

- Take a two-minute guided tour
- Drag the handle, or any gear, and watch the rest follow
- Click a gear to see what it does and whether it survives
- Step through its eclipse warnings and compare them with the real sky
- Wind it to your birthday, or to today, and see how far it has drifted
- Take it apart, and see which gears are original

![The machine taken apart, from the back dials to the front](docs/taken-apart.jpg)

## Run it

It is plain JavaScript with no build step. Serve the folder and open the address it prints:

```
npx serve
```

The page needs WebGL 2, and loads three.js and one typeface from public CDNs.

## Accuracy

| Check | Result |
|---|---|
| Gear sizes against X-ray measurements | within 0.7 mm |
| Computed eclipse warnings against the 21 that survive | all 21 match (one is too damaged to read fully) |
| Eclipse dates against NASA's catalogue, 205 to 187 BC | all 84 on the right day |
| Moon's typical error when new | 1.2° (4.6° without its pin and slot) |
| Collisions between gears and axles | none in 661 neighbouring pairs |

Run the checks with `npm test`. `node test/accuracy.mjs` prints how far each pointer was from the real sky. `test/mechanics.browser.js` checks the built 3D model from the browser console.

## What is reconstruction

Thirty gears survive. Twenty-nine are modelled here; a tiny gear behind the Moon ball is not. Seven more gears in the main trains, and the rest of the planet gearing, are lost and reconstructed. Layers are spaced wider than the originals and the dial lettering is larger, both for clarity. The star almanac on the front is a plausible filling-in, not a transcription. The starting date of 205 BC is debated.

## Sources

- Freeth et al., *Nature*, 2006: [the gear trains](https://doi.org/10.1038/nature05357)
- Freeth et al., *Scientific Reports*, 2021: [gear measurements and the planets](https://doi.org/10.1038/s41598-021-84310-w)
- Freeth, *PLOS ONE*, 2014: [the eclipse rule](https://doi.org/10.1371/journal.pone.0103275)
- Voulgaris et al., 2021: [the surviving eclipse glyphs](https://arxiv.org/abs/2204.11136)
- Carman and Evans, 2014, for the starting date
- NASA's [lunar](https://eclipse.gsfc.nasa.gov/lunar.html) and [solar](https://eclipse.gsfc.nasa.gov/solar.html) eclipse catalogues, Jean Meeus's *Astronomical Algorithms*, and [JPL's planet tables](https://ssd.jpl.nasa.gov/planets/approx_pos.html)

Built with [Claude Code](https://claude.com/claude-code).
