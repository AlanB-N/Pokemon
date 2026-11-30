/* ==========================================================================
   js/app.js — CONTROLADOR PRINCIPAL DE LA INTERFAZ Y ÁLBUM 3D
   Gestiona:
   - Carga inicial del índice de 151 Pokémon de Kanto
   - Buscador en tiempo real y filtro por tipo elemental en español
   - Navegación secuencial (◀ L / R ▶ y flechas del teclado)
   - Efecto holográfico 3D interactivo al mover el puntero sobre la carta
   - Reproducción del grito oficial (cries.legacy / cries.latest)
   - Control de música ambiental de ruta (Web Audio API / MP3 local)
   ========================================================================== */

(function (global) {
  "use strict";

  const Utils = global.PokedexUtils;
  const API = global.PokedexAPI;

  // Estado global de la aplicación
  const state = {
    roster: [],          // Lista completa de los 151 Pokémon
    filteredRoster: [],  // Lista filtrada actual en el panel lateral
    currentId: 1,        // ID del Pokémon mostrado en la carta (#1 - #151)
    searchQuery: "",
    selectedType: "all",
    activeCryAudio: null,
    loadToken: 0         // Evita condiciones de carrera al cambiar rápido de carta
  };

  // Referencias al DOM
  const dom = {};
  let musicPlayer = null;

  /**
   * Captura todas las referencias de elementos HTML necesarios.
   */
  function cacheDomElements() {
    dom.lcdCounterValue = document.getElementById("lcdCounterValue");
    dom.musicToggleBtn = document.getElementById("musicToggleBtn");
    dom.musicBtnLabel = document.getElementById("musicBtnLabel");
    dom.musicVolume = document.getElementById("musicVolume");

    dom.filteredCountBadge = document.getElementById("filteredCountBadge");
    dom.searchInput = document.getElementById("searchInput");
    dom.typeFilterSelect = document.getElementById("typeFilterSelect");
    dom.pokemonList = document.getElementById("pokemonList");

    dom.prevCardBtn = document.getElementById("prevCardBtn");
    dom.nextCardBtn = document.getElementById("nextCardBtn");
    dom.pokeballLoader = document.getElementById("pokeballLoader");
    dom.cardErrorState = document.getElementById("cardErrorState");
    dom.cardErrorMessage = document.getElementById("cardErrorMessage");
    dom.retryLoadBtn = document.getElementById("retryLoadBtn");

    dom.cardViewport = document.getElementById("cardViewport");
    dom.pokemonCard = document.getElementById("pokemonCard");

    // Campos internos de la carta coleccionable
    dom.cardStageBadge = document.getElementById("cardStageBadge");
    dom.cardDexNumber = document.getElementById("cardDexNumber");
    dom.cardPokemonName = document.getElementById("cardPokemonName");
    dom.cardHpValue = document.getElementById("cardHpValue");
    dom.cardPrimaryTypeOrb = document.getElementById("cardPrimaryTypeOrb");
    dom.cardTypePills = document.getElementById("cardTypePills");

    dom.cardArtwork = document.getElementById("cardArtwork");
    dom.cardGenus = document.getElementById("cardGenus");
    dom.cardHeight = document.getElementById("cardHeight");
    dom.cardWeight = document.getElementById("cardWeight");

    dom.playCryBtn = document.getElementById("playCryBtn");
    dom.crySourceTag = document.getElementById("crySourceTag");
    dom.cardMovesContainer = document.getElementById("cardMovesContainer");
    dom.cardStatsGrid = document.getElementById("cardStatsGrid");
    dom.cardFlavorText = document.getElementById("cardFlavorText");
    dom.cardEncountersList = document.getElementById("cardEncountersList");
    dom.footerCardIndex = document.getElementById("footerCardIndex");
  }

  /* ========================================================================
     1. PANEL LATERAL: RENDERIZADO Y FILTRADO DE LOS 151 POKÉMON
     ======================================================================== */

  /**
   * Aplica los filtros activos (texto + tipo elemental) y redibuja la lista.
   */
  function applyFiltersAndRenderList() {
    const query = state.searchQuery.trim().toLowerCase().replace(/^#/, "");
    const typeFilter = state.selectedType;

    state.filteredRoster = state.roster.filter(function (item) {
      const matchesType =
        typeFilter === "all" || item.types.indexOf(typeFilter) !== -1;

      if (!matchesType) return false;
      if (!query) return true;

      const numericNoZeros = String(item.id);
      const paddedNumber = String(item.id).padStart(3, "0");
      return (
        item.displayName.toLowerCase().indexOf(query) !== -1 ||
        item.rawName.toLowerCase().indexOf(query) !== -1 ||
        paddedNumber.indexOf(query) !== -1 ||
        numericNoZeros === query
      );
    });

    dom.filteredCountBadge.textContent = String(state.filteredRoster.length);
    renderSidebarList();
  }

  /**
   * Construye los elementos de la lista lateral de forma eficiente con DocumentFragment.
   */
  function renderSidebarList() {
    dom.pokemonList.innerHTML = "";

    if (state.filteredRoster.length === 0) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "list-empty-state";
      emptyLi.textContent = "No se encontraron Pokémon de Kanto con ese filtro.";
      dom.pokemonList.appendChild(emptyLi);
      return;
    }

    const fragment = document.createDocumentFragment();

    state.filteredRoster.forEach(function (poke) {
      const li = document.createElement("li");
      li.className = "pokemon-list-item";
      if (poke.id === state.currentId) {
        li.classList.add("is-selected");
      }
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", poke.id === state.currentId ? "true" : "false");
      li.dataset.id = String(poke.id);

      // Mini-sprite
      const img = document.createElement("img");
      img.className = "list-sprite";
      img.src = poke.sprite;
      img.alt = poke.displayName;
      img.loading = "lazy";

      // Número y nombre
      const meta = document.createElement("div");
      meta.className = "list-meta";

      const numSpan = document.createElement("span");
      numSpan.className = "list-number";
      numSpan.textContent = poke.dexNumber;

      const nameSpan = document.createElement("span");
      nameSpan.className = "list-name";
      nameSpan.textContent = poke.displayName;

      meta.appendChild(numSpan);
      meta.appendChild(nameSpan);

      // Puntos de color por cada tipo elemental
      const dotsWrap = document.createElement("div");
      dotsWrap.className = "list-type-dots";
      poke.types.forEach(function (typeKey) {
        const info = Utils.getTypeInfo(typeKey);
        const dot = document.createElement("span");
        dot.className = "type-dot";
        dot.style.backgroundColor = info.color;
        dot.title = info.label;
        dotsWrap.appendChild(dot);
      });

      li.appendChild(img);
      li.appendChild(meta);
      li.appendChild(dotsWrap);

      li.addEventListener("click", function () {
        const direction = poke.id >= state.currentId ? "next" : "prev";
        selectPokemon(poke.id, direction);
      });

      fragment.appendChild(li);
    });

    dom.pokemonList.appendChild(fragment);
  }

  /**
   * Actualiza visualmente cuál fila está activa en la lista lateral.
   */
  function syncSidebarSelection() {
    const items = dom.pokemonList.querySelectorAll(".pokemon-list-item");
    let activeEl = null;

    items.forEach(function (el) {
      const isMatch = Number(el.dataset.id) === state.currentId;
      el.classList.toggle("is-selected", isMatch);
      el.setAttribute("aria-selected", isMatch ? "true" : "false");
      if (isMatch) activeEl = el;
    });

    if (activeEl) {
      activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  /* ========================================================================
     2. VISOR CENTRAL: CARGA Y RENDERIZADO DE LA CARTA COLECCIONABLE
     ======================================================================== */

  /**
   * Muestra u oculta el spinner animado tipo Pokébola.
   * @param {boolean} show
   */
  function setLoadingState(show) {
    dom.pokeballLoader.classList.toggle("hidden", !show);
    if (show) {
      dom.cardErrorState.classList.add("hidden");
    }
  }

  /**
   * Selecciona un Pokémon (#1..#151), consulta la caché/API y actualiza la carta.
   * @param {number} id
   * @param {"next"|"prev"|"none"} [direction="next"]
   */
  async function selectPokemon(id, direction) {
    const clampedId = Math.max(1, Math.min(151, Number(id)));
    state.currentId = clampedId;
    const token = ++state.loadToken;

    // Detenemos cualquier grito en curso al cambiar de carta
    stopCurrentCry();

    // Actualizamos botones GBA L/R, pantalla LCD y lista lateral
    dom.prevCardBtn.disabled = clampedId <= 1;
    dom.nextCardBtn.disabled = clampedId >= 151;
    dom.lcdCounterValue.textContent = Utils.formatDexNumber(clampedId) + " / 151";
    syncSidebarSelection();

    setLoadingState(true);

    try {
      const cardData = await API.getPokemonCardData(clampedId);
      // Si el usuario cambió rápidamente a otra carta, descartamos esta respuesta
      if (token !== state.loadToken) return;

      renderCard(cardData, direction || "next");
      setLoadingState(false);

      // Precarga silenciosa de cartas vecinas para que L / R sea instantáneo
      API.prefetchPokemon(clampedId + 1);
      API.prefetchPokemon(clampedId - 1);
    } catch (err) {
      if (token !== state.loadToken) return;
      setLoadingState(false);
      dom.cardErrorMessage.textContent =
        "No pudimos obtener los datos desde PokéAPI. Verifica tu conexión e inténtalo de nuevo.";
      dom.cardErrorState.classList.remove("hidden");
    }
  }

  /**
   * Renderiza toda la información de la carta física clásica de los 90.
   * @param {Object} data
   * @param {"next"|"prev"|"none"} direction
   */
  function renderCard(data, direction) {
    const primaryInfo = Utils.getTypeInfo(data.primaryType);

    // 1. Tema cromático y animación de entrada al pasar la carta
    dom.pokemonCard.className = "tcg-card " + primaryInfo.theme;
    // Reiniciamos el reflujo para disparar la animación CSS limpiamente
    void dom.pokemonCard.offsetWidth;
    if (direction === "next") {
      dom.pokemonCard.classList.add("anim-slide-next");
    } else if (direction === "prev") {
      dom.pokemonCard.classList.add("anim-slide-prev");
    }

    // 2. Encabezado: etapa evolutiva, número, nombre, PS y tipos
    dom.cardStageBadge.textContent = data.stage;
    dom.cardDexNumber.textContent = data.dexNumber;
    dom.cardPokemonName.textContent = data.displayName;
    dom.cardHpValue.textContent = String(data.hp);
    dom.cardPrimaryTypeOrb.textContent = primaryInfo.icon;
    dom.cardPrimaryTypeOrb.title = "Tipo principal: " + primaryInfo.label;

    dom.cardTypePills.innerHTML = "";
    data.types.forEach(function (typeKey) {
      const info = Utils.getTypeInfo(typeKey);
      const pill = document.createElement("span");
      pill.className = "type-pill";
      pill.style.backgroundColor = info.color;
      pill.textContent = info.icon + " " + info.label;
      dom.cardTypePills.appendChild(pill);
    });

    // 3. Ilustración oficial y placa de especificaciones
    dom.cardArtwork.src = data.artwork;
    dom.cardArtwork.alt = "Arte oficial de " + data.displayName;
    dom.cardGenus.textContent = data.genus;
    dom.cardHeight.textContent = "Alt: " + data.heightMeters + " m";
    dom.cardWeight.textContent = "Peso: " + data.weightKg + " kg";

    // 4. Botón de grito oficial
    dom.playCryBtn.dataset.cryUrl = data.cryUrl || "";
    dom.playCryBtn.disabled = !data.cryUrl;
    dom.crySourceTag.textContent = data.cryTypeLabel;

    // 5. Sección de 2 ataques reales
    dom.cardMovesContainer.innerHTML = "";
    if (!data.moves || data.moves.length === 0) {
      const noMove = document.createElement("p");
      noMove.className = "move-desc";
      noMove.textContent = "Sin movimientos registrados en esta edición.";
      dom.cardMovesContainer.appendChild(noMove);
    } else {
      data.moves.forEach(function (move) {
        const moveInfo = Utils.getTypeInfo(move.type);
        const row = document.createElement("div");
        row.className = "move-row";

        const header = document.createElement("div");
        header.className = "move-header";

        const titleWrap = document.createElement("div");
        titleWrap.className = "move-title-wrap";

        const orb = document.createElement("span");
        orb.className = "move-energy-dot";
        orb.textContent = moveInfo.icon;
        orb.title = moveInfo.label;

        const moveName = document.createElement("span");
        moveName.className = "move-name";
        moveName.textContent = move.name;

        titleWrap.appendChild(orb);
        titleWrap.appendChild(moveName);

        const movePower = document.createElement("span");
        movePower.className = "move-power";
        movePower.textContent = move.power === "—" ? "Estado" : move.power;

        header.appendChild(titleWrap);
        header.appendChild(movePower);

        const desc = document.createElement("p");
        desc.className = "move-desc";
        desc.textContent = move.description;

        row.appendChild(header);
        row.appendChild(desc);
        dom.cardMovesContainer.appendChild(row);
      });
    }

    // 6. Estadísticas base (destacando PS y Defensa)
    dom.cardStatsGrid.innerHTML = "";
    Utils.STAT_ORDER.forEach(function (statMeta) {
      const value = data.stats[statMeta.key] || 0;
      const pct = Math.min(100, Math.round((value / 160) * 100));

      const item = document.createElement("div");
      item.className = "stat-item" + (statMeta.featured ? " is-featured" : "");

      const labelRow = document.createElement("div");
      labelRow.className = "stat-label-row";

      const labelSpan = document.createElement("span");
      labelSpan.textContent = statMeta.label;

      const valueSpan = document.createElement("span");
      valueSpan.textContent = String(value);

      labelRow.appendChild(labelSpan);
      labelRow.appendChild(valueSpan);

      const track = document.createElement("div");
      track.className = "stat-track";

      const fill = document.createElement("div");
      fill.className = "stat-fill";
      fill.style.width = pct + "%";
      fill.style.backgroundColor = statMeta.color;

      track.appendChild(fill);
      item.appendChild(labelRow);
      item.appendChild(track);
      dom.cardStatsGrid.appendChild(item);
    });

    // 7. Curiosidad oficial en español
    dom.cardFlavorText.textContent = "«" + data.flavorText + "»";

    // 8. Ubicaciones clásicas en Kanto
    dom.cardEncountersList.innerHTML = "";
    if (!data.kantoLocations || data.kantoLocations.length === 0) {
      const emptyBox = document.createElement("span");
      emptyBox.className = "encounter-empty";
      emptyBox.textContent =
        "No disponible en estado salvaje (Evolución, intercambio o evento especial)";
      dom.cardEncountersList.appendChild(emptyBox);
    } else {
      data.kantoLocations.forEach(function (locName) {
        const chip = document.createElement("span");
        chip.className = "encounter-chip";
        chip.textContent = locName;
        dom.cardEncountersList.appendChild(chip);
      });
    }

    // 9. Pie de carta
    dom.footerCardIndex.textContent = String(data.id).padStart(3, "0") + "/151";
  }

  /* ========================================================================
     3. EFECTO HOLOGRÁFICO 3D INTERACTIVO AL MOVER EL CURSOR
     ======================================================================== */

  function setupCardHolographicTilt() {
    const rootStyle = document.documentElement.style;

    dom.pokemonCard.addEventListener("mousemove", function (event) {
      const rect = dom.pokemonCard.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      // Posición normalizada de -0.5 a +0.5
      const normX = x / rect.width - 0.5;
      const normY = y / rect.height - 0.5;

      // Inclinación suave en ejes X / Y
      const rotateY = (normX * 16).toFixed(2) + "deg";
      const rotateX = (-normY * 14).toFixed(2) + "deg";

      const foilX = Math.round((x / rect.width) * 100) + "%";
      const foilY = Math.round((y / rect.height) * 100) + "%";

      rootStyle.setProperty("--rx", rotateX);
      rootStyle.setProperty("--ry", rotateY);
      rootStyle.setProperty("--mx", foilX);
      rootStyle.setProperty("--my", foilY);
      rootStyle.setProperty("--holo-opacity", "0.46");
    });

    dom.pokemonCard.addEventListener("mouseleave", function () {
      rootStyle.setProperty("--rx", "0deg");
      rootStyle.setProperty("--ry", "0deg");
      rootStyle.setProperty("--mx", "50%");
      rootStyle.setProperty("--my", "50%");
      rootStyle.setProperty("--holo-opacity", "0.18");
    });
  }

  /* ========================================================================
     4. AUDIO: GRITO DEL POKÉMON Y MÚSICA AMBIENTAL DE RUTA
     ======================================================================== */

  function stopCurrentCry() {
    if (state.activeCryAudio) {
      state.activeCryAudio.pause();
      state.activeCryAudio = null;
    }
    dom.playCryBtn.classList.remove("is-playing");
  }

  function playPokemonCry() {
    const url = dom.playCryBtn.dataset.cryUrl;
    if (!url) return;

    stopCurrentCry();
    const audio = new Audio(url);
    audio.volume = 0.7;
    state.activeCryAudio = audio;
    dom.playCryBtn.classList.add("is-playing");

    audio.addEventListener("ended", stopCurrentCry);
    audio.addEventListener("error", stopCurrentCry);

    audio.play().catch(function () {
      stopCurrentCry();
    });
  }

  function setupAudioControls() {
    musicPlayer = Utils.createRouteMusicPlayer();

    dom.musicToggleBtn.addEventListener("click", async function () {
      const current = musicPlayer.getState();
      if (current.isPlaying) {
        musicPlayer.stop();
        dom.musicToggleBtn.classList.remove("is-active");
        dom.musicToggleBtn.setAttribute("aria-pressed", "false");
        dom.musicBtnLabel.textContent = "Música de Ruta: OFF";
      } else {
        dom.musicToggleBtn.classList.add("is-active");
        dom.musicToggleBtn.setAttribute("aria-pressed", "true");
        dom.musicBtnLabel.textContent = "Música de Ruta: ON";
        await musicPlayer.start();
      }
    });

    dom.musicVolume.addEventListener("input", function (event) {
      musicPlayer.setVolume(event.target.value);
    });

    dom.playCryBtn.addEventListener("click", playPokemonCry);
  }

  /* ========================================================================
     5. NAVEGACIÓN, EVENTOS Y ARRANQUE INICIAL
     ======================================================================== */

  function goPrevCard() {
    if (state.currentId > 1) {
      selectPokemon(state.currentId - 1, "prev");
    }
  }

  function goNextCard() {
    if (state.currentId < 151) {
      selectPokemon(state.currentId + 1, "next");
    }
  }

  function bindUiEvents() {
    // Buscador en tiempo real
    dom.searchInput.addEventListener("input", function (event) {
      state.searchQuery = event.target.value;
      applyFiltersAndRenderList();
    });

    // Filtro por tipo elemental
    dom.typeFilterSelect.addEventListener("change", function (event) {
      state.selectedType = event.target.value;
      applyFiltersAndRenderList();
    });

    // Botones físicos L / R
    dom.prevCardBtn.addEventListener("click", goPrevCard);
    dom.nextCardBtn.addEventListener("click", goNextCard);
    dom.retryLoadBtn.addEventListener("click", function () {
      selectPokemon(state.currentId, "none");
    });

    // Navegación con flechas del teclado (sin interferir al escribir en el buscador)
    document.addEventListener("keydown", function (event) {
      const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "select" || tag === "textarea") {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrevCard();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNextCard();
      }
    });
  }

  /**
   * Punto de entrada de la aplicación al terminar de cargar el DOM.
   */
  async function initApp() {
    cacheDomElements();
    bindUiEvents();
    setupAudioControls();
    setupCardHolographicTilt();

    setLoadingState(true);
    try {
      state.roster = await API.getKantoRoster();
      applyFiltersAndRenderList();
      await selectPokemon(1, "none");
    } catch (err) {
      setLoadingState(false);
      dom.cardErrorMessage.textContent =
        "No se pudo cargar la lista de los 151 Pokémon de Kanto. Comprueba tu conexión.";
      dom.cardErrorState.classList.remove("hidden");
    }
  }

  document.addEventListener("DOMContentLoaded", initApp);
})(window);
