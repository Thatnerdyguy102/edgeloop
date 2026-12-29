# HRV (RMSSD) in edge detection: local test build

Based on marshallmims/edgeloop commit d3c5df33834f6106796e3768ad283d0eb5ab1ef9, APP_VERSION 1.1.4.33.
This copy is local only. Nothing was pushed, forked, or published. The AGPL-3.0 LICENSE is unchanged.

## What changed

- The app now keeps the RR intervals (beat-to-beat timing) that a chest strap sends with each heart-rate packet. Before, it read them and threw them away.
- It computes RMSSD over a rolling window (default 30 seconds) and shows it next to the BPM readout once the monitor has sent RR intervals.
- Bad beats are filtered out: intervals outside 300-2000 ms, and intervals more than 20% away from the last good one. A dropped beat breaks the chain so it is not compared across the gap. If two odd beats in a row agree with each other, the change is treated as real.
- Your baseline RMSSD is learned automatically from the first 60 seconds of each session (median), or you can type a manual baseline in ms.
- When HRV detection is on, an edge can be called when RMSSD moves away from your baseline by the threshold (default 30%) and stays there for 5 seconds. It stops counting once the change falls back below half the threshold.
- An edge called by HRV also eases the toy the same way reaching the pullback mark does. Your own Full Stop / Crawl choice, Force Orgasm, and travel limits still decide what happens.

## Settings (Session Setup, Guards tab, "HRV Edge Detection (RMSSD)")

| Setting | Default | Meaning |
|---|---|---|
| HRV Edge Detection | Off | Off means heart-rate-only detection, exactly as before |
| Window (s) | 30 | How much recent beat data RMSSD uses (10-120) |
| Change From Baseline (%) | 30 | How far RMSSD must move to count (5-80). Lower = more sensitive |
| Hold For (s) | 5 | How long the change must last (0-30) |
| Baseline Learn (s) | 60 | Length of the automatic baseline at session start (15-300) |
| Manual Baseline (ms) | 0 | 0 = automatic |
| HRV Weight (%) | 100 | Scales how much HRV counts (0-100). In HR or HRV, below 100 HRV alone cannot call an edge unless heart rate is also partway up. In Agree mode it scales the HRV score; 0 means only the heart-rate ceiling can call an edge |
| Combine With HR | Agree unless one is strong | Also: HR or HRV, HR and HRV (stricter), HRV only |
| Strong HRV Alone (%) | 150 | Agree mode only. How far past the normal HRV change HRV must go before it can call an edge with no help from heart rate. 150 = 1.5 times Change From Baseline (100-300) |
| Slight HR Rise (%) | 20 | Agree mode only. How far heart rate must rise from resting toward the ceiling to count as a slight rise (0-80) |
| Slight HRV Shift (%) | 40 | Agree mode only. How far HRV must move toward its normal change to count as a slight shift (0-100) |
| Signal Direction | RMSSD drops | Switch to "RMSSD rises" if your recordings show the opposite |

## Agree unless one is strong (the default when HRV is on)

This follows the idea that a faint sign should be backed up by at least a small shift in the other signal, while a very strong sign from either one can stand on its own.

Each signal gets a score:

- Heart-rate score: 0 at your resting heart rate, 1 at the working ceiling.
- HRV score: 1 when RMSSD has moved by the Change From Baseline amount, in the chosen direction. It can go above 1. HRV Weight scales it.

An edge is called when any of these is true:

- Heart rate is at or above the ceiling. This is immediate, as before, even if HRV has not moved.
- The HRV score is at least 1.5 (Strong HRV Alone 150%). HRV this strong can call an edge even if heart rate has not risen.
- Heart rate has risen at least a little (score at least 0.20), HRV has moved at least a little (score at least 0.40), and the two scores add up to at least 1. So HRV at its normal change plus a slight heart-rate rise counts, and two partial signals can count together.

HRV at its normal change with a flat heart rate does not call an edge, and a small heart-rate rise on its own does not either.

The two HRV paths must stay true for Hold For seconds (default 5) before they count, so a brief blip does not count. Once a blended edge is holding, it keeps holding until the evidence has clearly faded: while heart rate is at the ceiling, or the HRV score is still at least half the strong-alone level, or both scores are still at least half their slight levels and add up to at least 0.5. The edge is released only when heart rate has dropped more than 5 BPM below the ceiling and the blended hold has ended. A blended edge eases the toy the same way an HRV edge does, and the stall guard and games treat it as an edge only while the blended rule is holding.

If HRV is not usable yet (no baseline, no RR intervals, or stale data), detection falls back to heart rate only, as before.

These numbers are starting points. There is no published research on HRV as a live edge signal, so tune them from your own sessions.

## Why a 30 second window

RMSSD from about 10 seconds of beats tracks longer recordings reasonably well at rest (Munoz et al., PLOS ONE 2015), but it is jumpy. 30 seconds gives roughly 25-30 beats at your heart rate, which is steadier, while still reacting within about half a minute. There is no published research on HRV as a live edge signal, so the 30% threshold and the assumption that RMSSD drops are starting points to tune, not established values.

## Run it locally

    cd /workspace/edgeloop-hrv
    npm start

Then open http://localhost:8000 in Chrome or Edge. Web Bluetooth needs localhost or HTTPS. Pair the strap, start a session, and watch the RMSSD number and the status line under the HRV settings. To turn HRV on: Session Setup, Guards tab, switch on HRV Edge Detection, then Apply.

Tests: `npm test`.
