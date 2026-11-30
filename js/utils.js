/* ==========================================================================
   js/utils.js — UTILIDADES, DICCIONARIOS AL ESPAÑOL Y SINTETIZADOR RETRO
   Contiene:
   - Traducciones oficiales al español para tipos, estadísticas y ubicaciones.
   - Limpieza y normalización de textos de la PokéAPI v2.
   - Reproductor de música ambiental (intenta cargar audio/ruta_kanto.mp3 y,
     si no existe, sintetiza una melodía chiptune de 8 bits con Web Audio API).
   ========================================================================== */

(function (global) {
  "use strict";

  /**
   * Diccionario de tipos elementales al español con color de insignia,
   * icono representativo y clase temática para el fondo de la carta.
   */
  const TYPE_DICTIONARY = {
    grass:    { label: "Planta",    color: "#3fa129", icon: "🌿", theme: "theme-grass" },
    fire:     { label: "Fuego",     color: "#e62829", icon: "🔥", theme: "theme-fire" },
    water:    { label: "Agua",      color: "#2980ef", icon: "💧", theme: "theme-water" },
    electric: { label: "Eléctrico", color: "#eab308", icon: "⚡", theme: "theme-electric" },
    psychic:  { label: "Psíquico",  color: "#ef4179", icon: "🔮", theme: "theme-psychic" },
    fighting: { label: "Lucha",     color: "#ff8000", icon: "🥊", theme: "theme-fighting" },
    normal:   { label: "Normal",    color: "#9fa19f", icon: "⭐", theme: "theme-normal" },
    poison:   { label: "Veneno",    color: "#9141cb", icon: "☠️", theme: "theme-poison" },
    ground:   { label: "Tierra",    color: "#915121", icon: "⛰️", theme: "theme-ground" },
    flying:   { label: "Volador",   color: "#5f9be6", icon: "🕊️", theme: "theme-flying" },
    bug:      { label: "Bicho",     color: "#91a119", icon: "🐛", theme: "theme-bug" },
    rock:     { label: "Roca",      color: "#afa981", icon: "🪨", theme: "theme-rock" },
    ghost:    { label: "Fantasma",  color: "#704170", icon: "👻", theme: "theme-ghost" },
    ice:      { label: "Hielo",     color: "#3dcef3", icon: "❄️", theme: "theme-ice" },
    dragon:   { label: "Dragón",    color: "#5060e1", icon: "🐉", theme: "theme-dragon" },
    fairy:    { label: "Hada",      color: "#ef70ef", icon: "✨", theme: "theme-fairy" },
    steel:    { label: "Acero",     color: "#60a1b8", icon: "⚙️", theme: "theme-steel" },
    dark:     { label: "Siniestro", color: "#624d4e", icon: "🌙", theme: "theme-ghost" }
  };

  /**
   * Diccionario ordenado de estadísticas base.
   * Se colocan PS y Defensa al principio con `featured: true` para destacarlas
   * tal como en las cartas coleccionables clásicas.
   */
  const STAT_ORDER = [
    { key: "hp",              label: "PS",           color: "#dc2626", featured: true },
    { key: "defense",         label: "Defensa",      color: "#d97706", featured: true },
    { key: "attack",          label: "Ataque",       color: "#ea580c", featured: false },
    { key: "special-attack",  label: "At. Especial", color: "#2563eb", featured: false },
    { key: "special-defense", label: "Def. Especial",color: "#059669", featured: false },
    { key: "speed",           label: "Velocidad",    color: "#9333ea", featured: false }
  ];

  /**
   * Versiones clásicas de Kanto permitidas al filtrar encuentros salvajes.
   */
  const CLASSIC_KANTO_VERSIONS = new Set([
    "red",
    "blue",
    "yellow",
    "firered",
    "leafgreen"
  ]);

  /**
   * Diccionario de traducción para lugares emblemáticos de Kanto devueltos
   * por el endpoint /pokemon/{id}/encounters de PokéAPI.
   */
  const KANTO_LOCATION_MAP = {
    "pallet-town": "Pueblo Paleta",
    "viridian-city": "Ciudad Verde",
    "pewter-city": "Ciudad Plateada",
    "cerulean-city": "Ciudad Celeste",
    "vermilion-city": "Ciudad Carmín",
    "lavender-town": "Pueblo Lavanda",
    "celadon-city": "Ciudad Azulona",
    "fuchsia-city": "Ciudad Fucsia",
    "saffron-city": "Ciudad Azafrán",
    "cinnabar-island": "Isla Canela",
    "indigo-plateau": "Meseta Añil",
    "viridian-forest": "Bosque Verde",
    "mt-moon": "Monte Moon",
    "digletts-cave": "Cueva Diglett",
    "rock-tunnel": "Túnel Roca",
    "pokemon-tower": "Torre Pokémon",
    "power-plant": "Central Energía",
    "kanto-safari-zone": "Zona Safari",
    "safari-zone": "Zona Safari",
    "seafoam-islands": "Islas Espuma",
    "pokemon-mansion": "Mansión Pokémon",
    "kanto-victory-road": "Calle Victoria",
    "victory-road": "Calle Victoria",
    "cerulean-cave": "Cueva Celeste",
    "ss-anne": "S.S. Anne",
    "silph-co": "Edificio Silph S.A.",
    "fighting-dojo": "Dojo Karate",
    "mt-ember": "Monte Ascuas",
    "berry-forest": "Bosque Baya",
    "icefall-cave": "Cueva Glaciar",
    "lost-cave": "Cueva Perdida",
    "pattern-bush": "Bosque Alteración",
    "altering-cave": "Cueva Cambiante",
    "tanoby-ruins": "Ruinas Sete",
    "roaming-kanto": "Errante por Kanto",
    "bond-bridge": "Puente Unión",
    "water-path": "Vía Acuática",
    "cape-brink": "Cabo Extremo",
    "kindle-road": "Camino Candente",
    "treasure-beach": "Playa Tesoro",
    "five-isle-meadow": "Prado Isla 5",
    "memorial-pillar": "Pilar Recuerdo",
    "water-labyrinth": "Laberinto de Agua",
    "resort-gorgeous": "Lugar de Recreo",
    "green-path": "Senda Verde",
    "outcast-island": "Isla Aislada",
    "ruin-valley": "Valle Ruinas",
    "sevault-canyon": "Cañón Sétano",
    "canyon-entrance": "Entrada al Cañón",
    "one-island": "Isla Prima",
    "two-island": "Isla Secunda",
    "three-island": "Isla Tera",
    "four-island": "Isla Quarta",
    "five-island": "Isla Inta",
    "six-island": "Isla Exta",
    "seven-island": "Isla Sete"
  };

  /**
   * Formatea un ID numérico (1..151) al formato clásico #001.
   * @param {number|string} id
   * @returns {string}
   */
  function formatDexNumber(id) {
    return "#" + String(id).padStart(3, "0");
  }

  /**
   * Formatea el nombre del Pokémon manteniendo excepciones icónicas de Kanto.
   * @param {string} rawName
   * @returns {string}
   */
  function formatPokemonName(rawName) {
    if (!rawName) return "";
    const specials = {
      "nidoran-f": "Nidoran ♀",
      "nidoran-m": "Nidoran ♂",
      "mr-mime": "Mr. Mime",
      "farfetchd": "Farfetch'd"
    };
    if (specials[rawName]) return specials[rawName];
    return rawName.charAt(0).toUpperCase() + rawName.slice(1);
  }

  /**
   * Obtiene los metadatos traducidos de un tipo elemental.
   * @param {string} typeKey
   * @returns {{label: string, color: string, icon: string, theme: string}}
   */
  function getTypeInfo(typeKey) {
    return TYPE_DICTIONARY[typeKey] || TYPE_DICTIONARY.normal;
  }

  /**
   * Limpia caracteres de control (\f, \n) que PokéAPI incluye en textos
   * heredados de Game Boy.
   * @param {string} text
   * @returns {string}
   */
  function cleanFlavorText(text) {
    if (!text) return "";
    return text.replace(/[\f\n\r]+/g, " ").replace(/\s{2,}/g, " ").trim();
  }

  /**
   * Traduce y normaliza un nombre técnico de location-area de PokéAPI
   * a un nombre legible en español de la región de Kanto.
   * Ejemplos:
   * - "viridian-forest-area" -> "Bosque Verde"
   * - "kanto-route-1-area" -> "Ruta 1"
   * - "mt-moon-1f" -> "Monte Moon"
   * @param {string} rawAreaName
   * @returns {string}
   */
  function translateKantoLocation(rawAreaName) {
    if (!rawAreaName) return "";

    // 1. Detección directa de rutas de Kanto: kanto-route-12-area -> Ruta 12
    const routeMatch = rawAreaName.match(/^(?:kanto-)?route-(\d+)/i);
    if (routeMatch) {
      return "Ruta " + routeMatch[1];
    }

    // 2. Coincidencia por prefijo en el diccionario de Kanto
    const sortedKeys = Object.keys(KANTO_LOCATION_MAP).sort((a, b) => b.length - a.length);
    for (let i = 0; i < sortedKeys.length; i++) {
      const key = sortedKeys[i];
      if (rawAreaName.indexOf(key) === 0 || rawAreaName.indexOf(key) !== -1) {
        return KANTO_LOCATION_MAP[key];
      }
    }

    // 3. Limpieza genérica si existiera algún sub-sector poco común
    return rawAreaName
      .replace(/-area$/i, "")
      .replace(/-(1f|2f|3f|b1f|b2f|b3f|north|south|east|west)$/i, "")
      .replace(/^kanto-/i, "")
      .split("-")
      .map(function (word) {
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(" ");
  }

  /* ========================================================================
     REPRODUCTOR DE MÚSICA AMBIENTAL RETRO (MP3 LOCAL + SINTETIZADOR 8-BIT)
     ======================================================================== */
  function createRouteMusicPlayer() {
    let audioCtx = null;
    let masterGain = null;
    let customAudio = null;
    let usingCustomFile = false;
    let isPlaying = false;
    let schedulerTimer = null;
    let stepIndex = 0;
    let volumeLevel = 0.4; // 0.0 a 1.0

    // Melodía alegre estilo chiptune 8-bit inspirada en las rutas de Kanto
    // Frecuencias en Hz (0 = silencio)
    const TEMPO_MS = 185;
    const LEAD_MELODY = [
      523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 0,
      659.25, 698.46, 783.99, 880.00, 783.99, 698.46, 659.25, 587.33,
      523.25, 587.33, 659.25, 523.25, 440.00, 523.25, 587.33, 659.25,
      587.33, 523.25, 493.88, 392.00, 523.25, 0, 523.25, 0
    ];

    const BASS_LINE = [
      130.81, 0, 196.00, 0, 130.81, 0, 196.00, 0,
      174.61, 0, 220.00, 0, 196.00, 0, 146.83, 0,
      130.81, 0, 164.81, 0, 110.00, 0, 146.83, 0,
      196.00, 0, 146.83, 0, 130.81, 0, 130.81, 0
    ];

    function ensureAudioContext() {
      if (!audioCtx) {
        const AudioContextClass = global.AudioContext || global.webkitAudioContext;
        if (!AudioContextClass) return null;
        audioCtx = new AudioContextClass();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = volumeLevel * 0.25;
        masterGain.connect(audioCtx.destination);
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      return audioCtx;
    }

    function playTone(freq, durationSec, waveType, gainFactor) {
      if (!audioCtx || !masterGain || freq <= 0) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();

      osc.type = waveType;
      osc.frequency.setValueAtTime(freq, now);

      noteGain.gain.setValueAtTime(0.001, now);
      noteGain.gain.exponentialRampToValueAtTime(gainFactor, now + 0.015);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc.connect(noteGain);
      noteGain.connect(masterGain);

      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    }

    function startSynthLoop() {
      const ctx = ensureAudioContext();
      if (!ctx) return;

      stopLoopsOnly();
      usingCustomFile = false;
      isPlaying = true;

      schedulerTimer = global.setInterval(function () {
        if (!isPlaying) return;
        const idx = stepIndex % LEAD_MELODY.length;
        playTone(LEAD_MELODY[idx], 0.16, "square", 0.35);
        playTone(BASS_LINE[idx], 0.17, "triangle", 0.5);
        stepIndex += 1;
      }, TEMPO_MS);
    }

    function stopLoopsOnly() {
      if (schedulerTimer) {
        global.clearInterval(schedulerTimer);
        schedulerTimer = null;
      }
      if (customAudio) {
        customAudio.pause();
      }
    }

    /**
     * Inicia la música ambiental: intenta reproducir audio/ruta_kanto.mp3;
     * si el archivo no existe o falla su carga, usa el sintetizador 8-bit.
     */
    function start() {
      if (isPlaying) return Promise.resolve();

      return new Promise(function (resolve) {
        // Creamos el elemento Audio para comprobar si existe audio/ruta_kanto.mp3
        // sin usar fetch() y así evitar errores de CORS en file://
        const testAudio = new Audio("audio/ruta_kanto.mp3");
        testAudio.loop = true;
        testAudio.volume = volumeLevel;

        let settled = false;
        const fallbackToSynth = function () {
          if (settled) return;
          settled = true;
          startSynthLoop();
          resolve("synth");
        };

        testAudio.addEventListener("canplaythrough", function () {
          if (settled) return;
          settled = true;
          customAudio = testAudio;
          usingCustomFile = true;
          isPlaying = true;
          customAudio.play().catch(function () {
            startSynthLoop();
          });
          resolve("mp3");
        }, { once: true });

        testAudio.addEventListener("error", fallbackToSynth, { once: true });

        // Temporizador de seguridad por si no responde rápido
        global.setTimeout(fallbackToSynth, 350);
      });
    }

    function stop() {
      isPlaying = false;
      stopLoopsOnly();
    }

    function setVolume(percent) {
      volumeLevel = Math.max(0, Math.min(1, Number(percent) / 100));
      if (masterGain && audioCtx) {
        masterGain.gain.setTargetAtTime(volumeLevel * 0.25, audioCtx.currentTime, 0.03);
      }
      if (customAudio && usingCustomFile) {
        customAudio.volume = volumeLevel;
      }
    }

    function getState() {
      return { isPlaying: isPlaying, volume: Math.round(volumeLevel * 100) };
    }

    return {
      start: start,
      stop: stop,
      setVolume: setVolume,
      getState: getState
    };
  }

  // Exportación al espacio global sin ES Modules
  global.PokedexUtils = {
    TYPE_DICTIONARY: TYPE_DICTIONARY,
    STAT_ORDER: STAT_ORDER,
    CLASSIC_KANTO_VERSIONS: CLASSIC_KANTO_VERSIONS,
    formatDexNumber: formatDexNumber,
    formatPokemonName: formatPokemonName,
    getTypeInfo: getTypeInfo,
    cleanFlavorText: cleanFlavorText,
    translateKantoLocation: translateKantoLocation,
    createRouteMusicPlayer: createRouteMusicPlayer
  };
})(window);
