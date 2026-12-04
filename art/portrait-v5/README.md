# Photo-based illustration for LeBron James

LeBron James was the last roster card still shown as a photo cutout (v3). This version
redraws him in the same photo-reference illustration style as the rest of the roster,
with framing and colour matched against the existing Kobe, Durant and Lillard cards.

The likeness comes from the same credited photograph as v3. The kit is drawn as the
game's edition, the 2012–13 Miami Heat white home #6 with the white headband, rather
than the black road kit and black headband in the photo. `build.py` is the full recipe:
segment the player, denoise, edge-preserving paint, ink lines on the face, colour match
to the roster cards, repaint headband and jersey, outline, and export one 160×160
transparent WebP. No runtime filters; v1–v4 asset URLs remain immutable.

| Asset | Source photo | Photographer | License |
|---|---|---|---|
| lebron.webp | [LeBron James Dec 2012 3](https://commons.wikimedia.org/wiki/File:LeBron_James_Dec_2012_3.jpg), Miami, 2012-12-20 | scott mecum | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
