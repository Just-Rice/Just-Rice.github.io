# Flight Simulator

A small flight simulator that runs in the browser: takeoff, landing, a ring course, free flight and a crash test.

**Play:** https://just-rice.github.io/flight-simulator/

Needs a browser with WebGL2. The whole game is one file (`index.html`), so you can also download it and open it offline.

## Keys

| Key | Action |
| --- | --- |
| ↓ / ↑ | Nose up / down |
| ← / → | Turn |
| W / S | Power |
| A / D | Rudder, steering |
| F / V | Flaps |
| Space | Brake |
| C | View |
| R | Restart |
| Esc | Pause |

Phones and tablets get on-screen controls.

## Editing

The code is in `src/`, packed art and terrain are in `assets/`. Rebuild `index.html` with:

    pip install numpy pillow
    python3 build.py

`art/` holds the Blender and Python scripts that generated the art, kept for reference. They expect their original folder layout and intermediate files.

Built with Claude.
