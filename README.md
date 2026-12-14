# Tidebound Lighthouse

[![Make the best turn-based tactics game](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/arayautis/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/arayautis/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Five lighthouse keepers. One last light. The drowned tide is coming ashore.

A turn-based tactics game on an isometric archipelago: turns run by speed on
the turn-order rail, blue tiles show where a keeper can move, red foes are in
strike range, and the preview panel tells you the hit chance, damage, splash
and counter before you commit. Pine wood hides you, beacon hills hit harder,
rope bridges cross the tide, and only the gull rider's wings cross water.

Three isles, five keepers (lantern keeper, harpooner, tidecaller, salt
mender, gull rider), five kinds of drowned thing (husks, brine spitters, an
anchor brute, mist wraiths that poison, and a sunken bell that splashes).

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Mouse, or WASD/arrows + Enter. Space waits, M mutes, R restarts the isle.
Add `?seed=123` to replay a tide; `?shot=play|start|deep|end` shows the
deterministic screenshot scenes.

No build step, no network, no assets: canvas art and synthesised WebAudio.
