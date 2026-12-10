(() => {
  const tick = 1 / 60;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function navigate(game, target) {
    const point = game.routeTo(game.player, target);
    const gap = distance(game.player, point);
    return gap > 1 ? { x: (point.x - game.player.x) / gap, y: (point.y - game.player.y) / gap } : {};
  }
  function clearMission(game) {
    for (let i = 0; i < 60 * 78 && game.status === 'playing'; i++) {
      const { player, mission } = game;
      const breaker = mission.breaker && !mission.breaker.active ? mission.breaker : null;
      const available = game.rooms.filter(room => ['stashed', 'dropped'].includes(room.loot.state))
        .map(room => room.loot).sort((a, b) => distance(player, a) - distance(player, b));
      const robber = game.threat?.robber;
      const target = breaker || (player.bag ? mission.safe : available[0] || robber);
      if (!target) break;
      const carrier = target === robber;
      const interaction = game.interaction;
      if (interaction && !interaction.includes('Set gift down') && game.action('secure')) {
        game.step(tick);
        continue;
      }
      const nearest = game.robbers.filter(candidate => !candidate.dead && game.near(player, candidate, 58))
        .sort((a, b) => distance(player, a) - distance(player, b))[0];
      if (!player.bag && nearest) {
        if (game.remoteTrap && (nearest.loot || nearest.windup > .1)) game.action('trigger-trap', nearest.x, nearest.y);
        game.action('kick', nearest.x, nearest.y);
      }
      const input = carrier && distance(player, robber) < 37 ? {} : navigate(game, target);
      if (player.bag && distance(player, target) > 85 && i % 10 === 0) game.action('dash');
      game.step(tick, input);
    }
  }

  window.NightShiftHeistQA = { clearMission, navigate, tick };
})();
