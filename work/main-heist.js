(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const canvas = $("map-canvas");
  const sceneCanvas = $("scene-canvas");
  const viewport = $("viewport");
  const ctx = canvas.getContext("2d", { alpha: false });
  const art = new WinterMap();
  const sound = new GameAudio();
  let scene;
  const game = new Game({
    emit(event) {
      art.event(event);
      sound.event(event);
      scene?.event(event);
    }
  });
  let view = "3d";
  try { scene = new NightScene(sceneCanvas, game); }
  catch (error) {
    console.warn("Third-person graphics unavailable.", error);
    view = "map";
    viewport.dataset.view = view;
    $("map-toggle").hidden = true;
    $("look").hidden = true;
  }
  const keys = new Set();
  const moves = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyQ", "KeyR"]);
  const actions = { KeyA: "punch", KeyS: "kick", KeyC: "secure", KeyV: "trap", KeyX: "counter", KeyE: "item", KeyH: "trigger-trap", Space: "dash" };
  const roomStates = { stashed: "In room", carried: "Taken", saved: "Banked", dropped: "Dropped", held: "With you", inactive: "", escaped: "Lost" };
  const stateNames = { ready: "House perimeter", exploring: "Exploring", playing: "Intrusion active", between: "Floor secure", won: "House secured", lost: "Defense failed", paused: "Paused", graphics: "Graphics paused" };
  const status = $("stagebar");
  const dialog = $("sound-settings");
  const castDialog = $("cast-dialog");
  const overlay = $("overlay");
  const continueButton = $("continue");
  const roomList = $("rooms");
  const roomRows = new Map();
  const position = { x: 0, y: 0 };
  let paused = false;
  let graphicsLost = false;
  let resumeAfterDialog = false;
  let displayedState;
  let lastRoomType;
  let lastTime = performance.now();
  let outcomeAt = null;
  let nextRefresh = 0;
  let aimUntil = 0;
  let previousHud = "";
  let bufferedAction;
  let nextMapFrame = 0;
  let nextSceneFrame = 0;
  let touchLook = null;

  function focusGame() {
    (view === "3d" ? sceneCanvas : canvas).focus({ preventScroll: true });
  }

  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 2, 1920 / canvas.clientWidth);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
    ctx.setTransform(canvas.width / 960, 0, 0, canvas.height / 600, 0, 0);
    scene?.resize();
    nextMapFrame = 0;
    nextSceneFrame = 0;
  }

  function toggleMap() {
    if (!scene || (view === "map" && graphicsLost)) return;
    document.exitPointerLock?.();
    view = view === "3d" ? "map" : "3d";
    viewport.dataset.view = view;
    updateViewControls();
    overlayState();
    game.aim = null;
    aimUntil = 0;
    if (canMove()) focusGame();
    resize();
  }

  function updateViewControls() {
    const map = view === "map";
    const mapButton = $("map-toggle");
    mapButton.setAttribute("aria-pressed", map);
    mapButton.title = map ? "Return to third person" : "Open tactical map";
    mapButton.disabled = map && graphicsLost;
    $("look").disabled = map || graphicsLost;
  }

  function mouseLook() {
    if (!scene || view !== "3d" || !canMove()) return;
    if (document.pointerLockElement === sceneCanvas) document.exitPointerLock?.();
    else {
      focusGame();
      const result = sceneCanvas.requestPointerLock?.();
      result?.catch(() => {
        $("announce").textContent = "Mouse look is unavailable. Use Q and R to turn.";
      });
    }
  }

  function settings() {
    return {
      music: +$("music-volume").value / 100,
      effects: +$("effects-volume").value / 100,
      muted: $("muted").checked
    };
  }

  try {
    const saved = JSON.parse(localStorage.getItem("night-shift-audio"));
    if (saved) {
      $("music-volume").value = saved.music * 100;
      $("effects-volume").value = saved.effects * 100;
      $("muted").checked = saved.muted;
    }
  } catch {}

  function updateAudio() {
    const values = settings();
    sound.volumes(values);
    try { localStorage.setItem("night-shift-audio", JSON.stringify(values)); } catch {}
  }

  function viewState() {
    if (graphicsLost && view === "3d") return "graphics";
    if (paused) return "paused";
    if (outcomeAt !== null && performance.now() < outcomeAt) return "playing";
    return game.status;
  }
  function canMove() { return (game.status === "playing" || game.status === "exploring") && !paused && !(graphicsLost && view === "3d"); }

  function setPause(on) {
    if (game.status !== "playing" && game.status !== "exploring") return;
    paused = on;
    if (on) document.exitPointerLock?.();
    keys.clear();
    aimUntil = 0;
    bufferedAction = null;
    overlayState();
  }

  function openFullscreen() {
    const operation = document.fullscreenElement
      ? document.exitFullscreen?.()
      : document.documentElement.requestFullscreen?.();
    operation?.catch(() => {
      $("announce").textContent = "Fullscreen is unavailable in this browser.";
    });
  }

  function overlayState() {
    const state = viewState();
    if (displayedState === state) return;
    displayedState = state;
    $("pause").disabled = state === "graphics" || (game.status !== "playing" && game.status !== "exploring");
    $("pause").setAttribute("aria-label", paused ? "Resume" : "Pause");
    $("operation").textContent = stateNames[state];
    status.dataset.state = state;
    sound.playing(state === "playing" || state === "exploring");
    overlay.hidden = state === "playing" || state === "exploring";
    $("start-wave").hidden = state !== "exploring";
    if (overlay.hidden) {
      if (!dialog.open) focusGame();
      return;
    }
    document.exitPointerLock?.();
    const lostLoot = game.escaped > 0;
    const briefing = game.briefing;
    const copies = {
      ready: ["Blackthorn Lane · " + briefing.chapter, "Night Shift", briefing.briefing, "Start game"],
      paused: ["Game paused", "Hold position", "The house is quiet until you resume.", "Resume"],
      graphics: ["Game paused", "Restoring third person", "Your run is paused while the browser restores 3D graphics. You can wait here or choose the tactical map.", "Waiting for graphics"],
      between: [briefing.chapter, briefing.title, briefing.briefing, "Next wave"],
      lost: ["Christmas Eve", lostLoot ? "Loot escaped" : "You went down", lostLoot ? "A door slams. By the time you reach it, there’s nothing outside but fresh footprints in the snow. " + game.lossReason : "The room blurs. The last thing you hear is the front door opening. " + game.lossReason, "Try again"],
      won: ["Christmas Day · 12:01 a.m.", "Stratentran retreated", "The last of Stratentran slips away down Blackthorn Lane. Mum’s home. Together you put Gran’s silver star on top of the tree and the four gifts underneath. Mum winds the music box. You both know the tune. Final score " + game.score + ".", "Play again"]
    };
    const [eyebrow, title, copy, button] = copies[state];
    overlay.classList.toggle("center", state !== "ready");
    $("eyebrow").textContent = eyebrow;
    $("overlay-title").textContent = title;
    $("overlay-copy").textContent = copy;
    const transition = $("overlay-transition");
    transition.hidden = state !== "between";
    transition.textContent = transition.hidden ? "" : game.storyBeat;
    const task = $("overlay-task");
    task.hidden = state !== "ready" && state !== "between";
    task.textContent = task.hidden ? "" : briefing.objective;
    continueButton.disabled = state === "graphics";
    continueButton.replaceChildren(document.createTextNode(button + " "));
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "→";
    continueButton.append(arrow);
    $("explore").hidden = state !== "ready";
    $("meet-gang").hidden = state !== "ready";
    $("graphics-map").hidden = state !== "graphics";
    $("restart").hidden = state !== "paused" || game.status !== "playing";
    $("announce").textContent = state === "ready" ? "" : title + ". " + copy + (task.hidden ? "" : " " + task.textContent);
    if (state !== "ready" && !dialog.open) {
      (state === "graphics" ? $("graphics-map") : continueButton).focus({ preventScroll: true });
    }
  }

  function begin(restart = false) {
    void sound.unlock();
    if (paused && !restart) {
      setPause(false);
      return;
    }
    if (game.status === "won") game.reset(game.seed + 1);
    else if (restart || game.status === "lost") game.reset();
    paused = false;
    outcomeAt = null;
    keys.clear();
    aimUntil = 0;
    bufferedAction = null;
    game.start();
    overlayState();
    refreshHud();
  }

  function refreshHud() {
    const player = game.player;
    const room = game.roomAt?.(player.x, player.y);
    const held = player.held && typeof player.held === "object"
      ? player.held
      : game.objects.find(item => item.id === player.held);
    if (room?.type !== lastRoomType) {
      lastRoomType = room?.type;
      sound.setRoom?.(lastRoomType || "hall");
    }
    const health = Math.ceil(Math.max(0, player.hp));
    const staircase = game.stairAt(player.x, player.y);
    const roomName = staircase ? staircase.name : room ? room.name : "Blackthorn House";
    const gadget = game.nearbyTrap;
    const mission = game.mission;
    const objective = game.objective;
    const beat = game.status === "playing" ? game.storyBeat : "";
    const prompt = game.status === "playing" ? game.interaction || "" : "";
    const bag = player.bag;
    const remote = game.status === "playing" ? game.remoteTrap : null;
    const chase = game.status === "playing" && game.chaseAlert?.until > game.time ? game.chaseAlert.text : "";
    const timers = new Map(game.robbers.map(robber => [robber.roomId, Math.max(0, Math.ceil(robber.search))]));
    const roomStatuses = game.rooms.map(room => {
      const loot = room.loot?.state || "stashed";
      const exit = game.status === "playing" && loot === "carried" ? room.exit?.name?.split(" ")[0] : null;
      const countdown = game.status === "playing" && loot === "stashed" ? timers.get(room.id) : null;
      return { loot, label: exit ? "To " + exit : countdown ? countdown + "s" : roomStates[loot] };
    });
    const proximity = !held && game.status === "playing" ? game.nearbyObject : null;
    const snapshot = [mission.title, mission.banked, objective, beat, mission.safe.locked, prompt, bag?.id, game.status, game.wave, health, player.maxHp, held?.id, proximity?.id, gadget?.id, gadget?.armed, remote?.id, chase, game.traps.filter(trap => trap.armed && !trap.used).length, roomName, game.message, ...roomStatuses.map(r => r.label)].join("|");
    if (snapshot === previousHud) return;
    previousHud = snapshot;
    $("location").textContent = roomName;
    $("health-text").textContent = health + " / " + player.maxHp;
    $("health").value = health;
    $("health").max = player.maxHp;
    $("health").classList.toggle("low", player.hp < player.maxHp * 0.35);
    $("held").textContent = bag?.label || held?.name || "Empty";
    $("mission-title").textContent = mission.title;
    $("mission-progress").textContent = mission.banked + " / " + mission.total + " banked";
    if ($("mission-note").textContent !== objective) $("mission-note").textContent = objective;
    $("safe-status").hidden = !mission.breaker;
    $("safe-status").textContent = mission.safe.locked ? "Kitchen safe · power off" : "Kitchen safe · power restored";
    $("action-prompt").textContent = prompt;
    $("action-prompt").hidden = !prompt;
    const itemEffects = { quick: "quick, long range", stagger: "staggers on impact", reusable: "can be picked up again", slow: "slows on impact" };
    $("itemdetail").textContent = bag ? "C puts down or banks the gift" : held
      ? "C drops · E throws · " + (itemEffects[held.effect] || "aim at an intruder")
      : proximity ? "C picks up " + proximity.name.toLowerCase() : "C picks up nearby objects and gifts";
    $("wave").textContent = "Wave " + game.wave + " / " + game.maxWaves;
    [...$("wave-count").children].forEach((mark, i) => {
      mark.classList.toggle("current", i + 1 === game.wave && game.status !== "won");
      mark.classList.toggle("done", i + 1 < game.wave || game.status === "won");
    });
    game.rooms.forEach((room, index) => {
      let row = roomRows.get(room.id);
      if (!row) {
        const li = document.createElement("li");
        const name = document.createElement("span");
        const indicator = document.createElement("span");
        li.append(name, indicator);
        roomList.append(li);
        row = { name, indicator };
        roomRows.set(room.id, row);
      }
      const { loot, label } = roomStatuses[index];
      row.name.parentElement.hidden = loot === "inactive";
      row.name.textContent = room.loot.label || room.name;
      row.indicator.className = "room-state " + loot;
      row.indicator.textContent = label;
    });
    const armed = game.traps.filter(trap => trap.armed && !trap.used).length;
    const localHint = gadget && (game.status === "playing" || game.status === "exploring")
      ? "V " + (gadget.armed ? "disarms " : "arms ") + gadget.name
      : armed ? armed + (armed === 1 ? " gadget armed" : " gadgets armed") : "Gadgets: walk up + V to arm";
    $("trap-hint").textContent = remote ? localHint + " · H triggers " + (gadget === remote ? "it now" : remote.name) : localHint;
    $("chase-alert").textContent = chase;
    $("chase-alert").hidden = !chase;
    $("message").textContent = game.message || "Keep the valuables inside.";
    $("message").hidden = Boolean(beat) && game.message === beat;
    $("story-beat").hidden = !beat;
    $("story-beat").textContent = beat || "";
    sound.update?.({ intensity: Math.min(1, (game.wave - 1) * 0.24 + (1 - player.hp / player.maxHp) * 0.35 + (game.threat?.robber.loot ? 0.25 : 0)) });
  }

  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    if (canMove()) {
      position.x = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
      position.y = Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"));
      if (view === "3d") {
        scene.rotate((Number(keys.has("KeyR")) - Number(keys.has("KeyQ"))) * dt * 2.25);
      }
      if (aimUntil < now) game.aim = null;
      game.step(dt, view === "3d" ? scene.movement(position.x, position.y) : position);
      if (bufferedAction) {
        if (bufferedAction.expires < now) bufferedAction = null;
        else if (!game.player.actionTime && game.status === "playing") {
          const { kind, point } = bufferedAction;
          bufferedAction = null;
          game.action(kind, point?.x, point?.y);
        }
      }
      if (game.status !== "playing" && game.status !== "exploring") outcomeAt = now + 600;
    } else if (outcomeAt !== null && now < outcomeAt && viewState() !== "graphics") {
      game.step(dt, { x: 0, y: 0 });
    }
    overlayState();
    if (view === "map" || now >= nextMapFrame) {
      const mapGame = game.status === "exploring" ? Object.create(game, { robbers: { value: [] } }) : game;
      art.draw(ctx, mapGame, now / 1000);
      nextMapFrame = now + 80;
    }
    if (view === "3d" && !graphicsLost && now >= nextSceneFrame) {
      scene.draw(game, now / 1000);
      nextSceneFrame = now + (canMove() || viewState() === "playing" ? 0 : 67);
    }
    if (now >= nextRefresh) {
      refreshHud();
      if (dialog.open) $("song-title").textContent = sound.currentSong || "";
      nextRefresh = now + 80;
    }
    requestAnimationFrame(frame);
  }

  function pointerPosition(event) {
    const box = canvas.getBoundingClientRect();
    return { x: 960 * (event.clientX - box.left) / box.width, y: 600 * (event.clientY - box.top) / box.height };
  }

  function aim(event) {
    const point = pointerPosition(event);
    game.aim = point;
    aimUntil = performance.now() + 2500;
    return point;
  }

  function act(kind, point = null) {
    if (!canMove()) return;
    if (kind === "trap" || kind === "trigger-trap" || kind === "secure") {
      const direction = view === "3d" && scene ? scene.yaw : null;
      const target = kind === "trigger-trap" && direction !== null
        ? { x: game.player.x + Math.cos(direction) * 10, y: game.player.y + Math.sin(direction) * 10 } : point;
      game.action(kind, target?.x, target?.y);
      refreshHud();
      return;
    }
    if (game.status !== "playing") return;
    const dashPunch = kind === "punch" && game.player.action === "dash" && game.player.dash > 0;
    if (game.player.actionTime > 0 && !dashPunch) {
      bufferedAction = { kind, point, expires: performance.now() + 175 };
      return;
    }
    bufferedAction = null;
    game.action(kind, point?.x, point?.y);
    if (game.status !== "playing") outcomeAt = performance.now() + 600;
  }

  continueButton.addEventListener("click", () => begin());
  for (const [index, [name, role, detail]] of Object.values(window.Stratentran).entries()) {
    const card = document.createElement("li");
    const portrait = document.createElement("span");
    portrait.className = "gang-portrait";
    portrait.style.backgroundPosition = [0, 100 / 3, 200 / 3, 100][index % 4] + "% " + (index < 4 ? "0%" : "100%");
    portrait.setAttribute("aria-hidden", "true");
    const title = document.createElement("strong");
    title.textContent = name;
    const job = document.createElement("span");
    job.className = "label";
    job.textContent = role;
    const description = document.createElement("p");
    description.textContent = detail;
    card.append(portrait, title, job, description);
    $("gang-list").append(card);
  }
  $("meet-gang").addEventListener("click", () => castDialog.showModal());
  $("explore").addEventListener("click", () => {
    void sound.unlock();
    game.explore();
    overlayState();
    refreshHud();
  });
  $("start-wave").addEventListener("click", () => begin());
  $("restart").addEventListener("click", () => begin(true));
  $("pause").addEventListener("click", () => setPause(!paused));
  $("map-toggle").addEventListener("click", toggleMap);
  $("graphics-map").addEventListener("click", toggleMap);
  $("look").addEventListener("click", mouseLook);
  document.addEventListener("pointerlockchange", () => {
    $("look").setAttribute("aria-pressed", document.pointerLockElement === sceneCanvas);
  });
  $("fullscreen").addEventListener("click", openFullscreen);
  if (!document.documentElement.requestFullscreen) $("fullscreen").hidden = true;
  $("audio").addEventListener("click", () => {
    void sound.unlock();
    resumeAfterDialog = canMove();
    dialog.showModal();
    if (resumeAfterDialog) setPause(true);
  });
  dialog.addEventListener("input", updateAudio);
  dialog.addEventListener("close", () => {
    if (resumeAfterDialog) setPause(false);
    resumeAfterDialog = false;
  });

  document.addEventListener("keydown", event => {
    if (event.metaKey || event.ctrlKey || event.altKey || dialog.open || castDialog.open) return;
    if (event.code === "Escape" && (game.status === "playing" || game.status === "exploring")) {
      event.preventDefault();
      if (!event.repeat && viewState() !== "graphics") setPause(!paused);
      return;
    }
    if (event.code === "KeyF" && !event.repeat) {
      event.preventDefault();
      openFullscreen();
      return;
    }
    if (!event.repeat && event.code === "KeyL") {
      event.preventDefault();
      mouseLook();
      return;
    }
    if (!canMove()) return;
    if (moves.has(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
    if (actions[event.code] && !event.target.closest?.("button,input")) {
      event.preventDefault();
      if (!event.repeat) act(actions[event.code], aimUntil > performance.now() ? game.aim : null);
    }
  });
  document.addEventListener("keyup", event => keys.delete(event.code));
  canvas.addEventListener("pointermove", event => {
    if (view === "map" && event.pointerType === "mouse" && canMove()) aim(event);
  });
  canvas.addEventListener("pointerdown", event => {
    if (!canMove() || event.pointerType !== "mouse") return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    if (event.button === 0) act("punch", aim(event));
    if (event.button === 1) act("item", aim(event));
    if (event.button === 2) act("kick", aim(event));
  });
  canvas.addEventListener("contextmenu", event => event.preventDefault());
  document.addEventListener("mousemove", event => {
    if (view === "3d" && canMove() && document.pointerLockElement === sceneCanvas) {
      scene.rotate(event.movementX * .003, -event.movementY * .0024);
    }
  });
  sceneCanvas.addEventListener("pointerdown", event => {
    if (view !== "3d" || !canMove()) return;
    event.preventDefault();
    if (event.pointerType === "touch") {
      sceneCanvas.setPointerCapture(event.pointerId);
      touchLook = { id: event.pointerId, x: event.clientX, y: event.clientY };
      return;
    }
    focusGame();
    const kind = ["punch", "item", "kick"][event.button];
    if (kind) act(kind);
  });
  sceneCanvas.addEventListener("pointermove", event => {
    if (touchLook?.id !== event.pointerId || !canMove() || view !== "3d") return;
    scene.rotate((event.clientX - touchLook.x) * .008, (touchLook.y - event.clientY) * .006);
    touchLook.x = event.clientX;
    touchLook.y = event.clientY;
  });
  sceneCanvas.addEventListener("lostpointercapture", () => { touchLook = null; });
  sceneCanvas.addEventListener("contextmenu", event => event.preventDefault());
  sceneCanvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    graphicsLost = true;
    updateViewControls();
    if (view === "3d") {
      setPause(true);
      overlayState();
    }
  });
  sceneCanvas.addEventListener("webglcontextrestored", () => {
    graphicsLost = false;
    nextSceneFrame = 0;
    updateViewControls();
    overlayState();
    if (view === "3d") $("announce").textContent = paused ? "Third person restored. Select Resume when ready." : "Third person restored.";
  });

  for (const button of document.querySelectorAll("[data-move]")) {
    const code = button.dataset.move;
    button.addEventListener("pointerdown", event => {
      if (!canMove()) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      keys.add(code);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      button.addEventListener(type, () => keys.delete(code));
    }
  }
  for (const button of document.querySelectorAll("[data-act]")) {
    button.addEventListener("click", () => act(button.dataset.act));
  }
  window.addEventListener("blur", () => keys.clear());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && canMove()) setPause(true);
  });
  new ResizeObserver(resize).observe(canvas);
  resize();
  updateAudio();
  overlayState();
  refreshHud();
  requestAnimationFrame(frame);
})();
