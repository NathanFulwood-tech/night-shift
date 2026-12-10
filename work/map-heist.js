(() => {
  "use strict";

  const tones = { kitchen: "#76624f", mainhall: "#635146", living: "#715043", upperhall: "#5b6563", bedroom: "#646076", basement: "#464f56" };
  const accents = { confetti: "#ff7c95", snow: "#82d9ff", decoy: "#93e4ac" };
  class WinterMap extends GameArt {
    decorate(game) {
      const ctx = this.board.getContext("2d");
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.fillStyle = "#151e21";
      ctx.fillRect(0, 0, 960, 600);
      for (const room of game.rooms) {
        ctx.fillStyle = tones[room.id];
        ctx.fillRect(room.x, room.y, room.w, room.h);
        ctx.strokeStyle = "#d1c3a71e";
        ctx.strokeRect(room.x + 10, room.y + 10, room.w - 20, room.h - 20);
        ctx.fillStyle = "#f4e7d5";
        ctx.font = "650 13px system-ui";
        ctx.fillText(room.name.toUpperCase(), room.x + 14, room.y + 24);
      }
      for (const stair of game.stairs) {
        ctx.fillStyle = "#554737";
        ctx.fillRect(stair.x, stair.y, stair.w, stair.h);
        ctx.strokeStyle = "#c8a47c66";
        for (let index = 1; index < 12; index++) {
          const y = stair.y + index * stair.h / 12;
          ctx.beginPath();
          ctx.moveTo(stair.x + 4, y);
          ctx.lineTo(stair.x + stair.w - 4, y);
          ctx.stroke();
        }
        ctx.fillStyle = "#ffe9c4";
        ctx.font = "700 12px system-ui";
        ctx.fillText(stair.toZ > stair.fromZ ? "↑ UP" : "↓ DOWN", stair.x + 15, stair.y + stair.h * .56);
      }
      ctx.fillStyle = "#9c9386";
      for (const wall of game.walls) ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    }

    draw(ctx, game, time) {
      const view = game.mission.blackout ? Object.create(game, { robbers: { value: game.robbers.filter(actor => actor.loot) } }) : game;
      super.draw(ctx, view, time);
      for (const trap of game.traps) {
        if (trap.used && !trap.runner) continue;
        ctx.save();
        const point = trap.runner || trap;
        ctx.translate(point.x, point.y);
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = accents[trap.kind];
        ctx.fillStyle = accents[trap.kind];
        ctx.lineWidth = 2;
        if (trap.armed) ctx.fillRect(-5, -5, 10, 10);
        else ctx.strokeRect(-5, -5, 10, 10);
        ctx.restore();
      }
      const { safe, breaker } = game.mission;
      this.marker(ctx, safe, "SAFE", safe.locked ? "#ffab83" : "#b3e6ac");
      if (breaker && !breaker.active) this.marker(ctx, breaker, "POWER", "#ffce84");
    }

    marker(ctx, pos, label, color) {
      ctx.fillStyle = "#222b24";
      ctx.fillRect(pos.x - 23, pos.y - 10, 46, 20);
      ctx.strokeStyle = color;
      ctx.strokeRect(pos.x - 23, pos.y - 10, 46, 20);
      ctx.textAlign = "center";
      ctx.font = "700 9px system-ui";
      ctx.fillStyle = color;
      ctx.fillText(label, pos.x, pos.y + 3);
      ctx.textAlign = "start";
    }
  }

  window.WinterMap = WinterMap;
})();
