/* ==========================================================================
   js/api.js — CLIENTE OPTIMIZADO PARA POKÉAPI v2 CON CACHÉ DUAL
   Consume los endpoints REST de PokéAPI v2:
   - /pokemon?limit=151              -> Lista base de los 151 Pokémon de Kanto
   - /type/{id}                      -> Mapeo rápido de tipos para el índice
   - /pokemon/{id}                   -> Arte oficial, stats, tipos, gritos, moves
   - /pokemon-species/{id}           -> Categoría, evolución y curiosity en español
   - /evolution-chain/{id}           -> Profundidad evolutiva (Básico / Fase 1 / 2)
   - /pokemon/{id}/encounters        -> Zonas salvajes de Kanto clásico
   - /move/{name}                    -> Nombre y descripción en español del ataque

   Incluye caché en memoria (Map) + sessionStorage para navegación instantánea.
   ========================================================================== */

(function (global) {
  "use strict";

  const BASE_URL = "https://pokeapi.co/api/v2";
  const CACHE_PREFIX = "kanto151_v1_";
  const SPRITE_BASE =
    "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/";
  const ARTWORK_BASE =
    "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/";

  // Caché en memoria (acceso O(1) instantáneo)
  const memoryCache = new Map();

  /**
   * Lee un valor de la caché (primero memoria, luego sessionStorage).
   * @param {string} key
   * @returns {*|null}
   */
  function getFromCache(key) {
    if (memoryCache.has(key)) {
      return memoryCache.get(key);
    }
    try {
      const raw = global.sessionStorage.getItem(CACHE_PREFIX + key);
      if (raw) {
        const parsed = JSON.parse(raw);
        memoryCache.set(key, parsed);
        return parsed;
      }
    } catch (err) {
      // Ignora errores si sessionStorage está deshabilitado
    }
    return null;
  }

  /**
   * Guarda un valor en memoria y en sessionStorage.
   * @param {string} key
   * @param {*} value
   */
  function saveToCache(key, value) {
    memoryCache.set(key, value);
    try {
      global.sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
    } catch (err) {
      // Si se supera la cuota de sessionStorage, conservamos igualmente en memoria
    }
  }

  /**
   * Petición JSON con caché automática por URL.
   * @param {string} url
   * @param {string} [cacheKey]
   * @returns {Promise<*>}
   */
  async function fetchJsonCached(url, cacheKey) {
    const key = cacheKey || url;
    const cached = getFromCache(key);
    if (cached) return cached;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error("Error HTTP " + response.status + " al consultar PokéAPI");
    }
    const data = await response.json();
    saveToCache(key, data);
    return data;
  }

  /**
   * Extrae el ID numérico desde una URL de PokéAPI (ej: ".../pokemon/25/" -> 25).
   * @param {string} url
   * @returns {number}
   */
  function extractIdFromUrl(url) {
    const match = String(url).match(/\/(\d+)\/?$/);
    return match ? parseInt(match[1], 10) : 0;
  }

  /**
   * Carga los 151 Pokémon originales de Kanto junto con sus tipos elementales
   * usando 1 petición a /pokemon?limit=151 y consultas paralelas a /type/{1..18}.
   * Esto evita hacer 151 peticiones al iniciar la aplicación.
   * @returns {Promise<Array>}
   */
  async function getKantoRoster() {
    const cachedRoster = getFromCache("roster_151");
    if (cachedRoster) return cachedRoster;

    const listPromise = fetchJsonCached(
      BASE_URL + "/pokemon?limit=151&offset=0",
      "raw_list_151"
    );

    // Consultamos los 18 tipos oficiales para asignar los tipos a los 151 Pokémon
    const typeIds = [];
    for (let i = 1; i <= 18; i++) {
      typeIds.push(i);
    }

    const typesPromise = Promise.all(
      typeIds.map(function (typeId) {
        return fetchJsonCached(BASE_URL + "/type/" + typeId, "type_" + typeId);
      })
    );

    const results = await Promise.all([listPromise, typesPromise]);
    const listData = results[0];
    const typesData = results[1];

    // Mapa id -> arreglo de { slot, name }
    const typesByPokemonId = {};
    typesData.forEach(function (typeObj) {
      const typeName = typeObj.name;
      (typeObj.pokemon || []).forEach(function (entry) {
        const pokeId = extractIdFromUrl(entry.pokemon.url);
        if (pokeId >= 1 && pokeId <= 151) {
          if (!typesByPokemonId[pokeId]) {
            typesByPokemonId[pokeId] = [];
          }
          typesByPokemonId[pokeId].push({
            slot: entry.slot,
            name: typeName
          });
        }
      });
    });

    const roster = (listData.results || []).map(function (item, idx) {
      const id = extractIdFromUrl(item.url) || idx + 1;
      const typeEntries = (typesByPokemonId[id] || []).sort(function (a, b) {
        return a.slot - b.slot;
      });
      const typeNames = typeEntries.map(function (t) {
        return t.name;
      });

      return {
        id: id,
        rawName: item.name,
        displayName: global.PokedexUtils.formatPokemonName(item.name),
        dexNumber: global.PokedexUtils.formatDexNumber(id),
        sprite: SPRITE_BASE + id + ".png",
        types: typeNames.length ? typeNames : ["normal"]
      };
    });

    saveToCache("roster_151", roster);
    return roster;
  }

  /**
   * Calcula la etapa evolutiva clásica de Kanto ("Básico", "Fase 1" o "Fase 2")
   * recorriendo el árbol de /evolution-chain/{id} y considerando solo especies
   * originales de Kanto (ID <= 151) para mantener la fidelidad con las cartas
   * de los años 90 (por ejemplo, Pikachu es Básico y Raichu es Fase 1).
   * @param {Object} speciesData
   * @returns {Promise<string>}
   */
  async function resolveEvolutionStage(speciesData) {
    if (!speciesData || !speciesData.evolution_chain || !speciesData.evolution_chain.url) {
      return "Básico";
    }

    try {
      const chainUrl = speciesData.evolution_chain.url;
      const chainData = await fetchJsonCached(chainUrl, "evo_chain_" + extractIdFromUrl(chainUrl));
      const targetName = speciesData.name;

      // Recorrido recursivo contando solo eslabones dentro de Kanto (#1-#151)
      function findKantoDepth(node, currentDepth) {
        const speciesId = extractIdFromUrl(node.species.url);
        const isKanto = speciesId >= 1 && speciesId <= 151;
        const nextDepth = isKanto ? currentDepth + 1 : currentDepth;

        if (node.species.name === targetName) {
          return currentDepth;
        }

        const children = node.evolves_to || [];
        for (let i = 0; i < children.length; i++) {
          const found = findKantoDepth(children[i], nextDepth);
          if (found !== -1) return found;
        }
        return -1;
      }

      const depth = findKantoDepth(chainData.chain, 0);
      if (depth >= 2) return "Fase 2";
      if (depth === 1) return "Fase 1";
      return "Básico";
    } catch (err) {
      return speciesData.evolves_from_species ? "Fase 1" : "Básico";
    }
  }

  /**
   * Selecciona y traduce al español hasta 2 movimientos reales del Pokémon.
   * Prioriza ataques aprendidos por nivel en Kanto que tengan potencia o texto en español.
   * @param {Array} rawMoves
   * @returns {Promise<Array>}
   */
  async function resolveTwoRealMoves(rawMoves) {
    if (!Array.isArray(rawMoves) || rawMoves.length === 0) return [];

    // Ordenamos priorizando ataques aprendidos por subida de nivel en Kanto
    const scored = rawMoves.map(function (entry) {
      let score = 0;
      let minLevel = 99;
      (entry.version_group_details || []).forEach(function (vgd) {
        const vg = vgd.version_group.name;
        const method = vgd.move_learn_method.name;
        if (method === "level-up") {
          score += 5;
          if (vg === "red-blue" || vg === "yellow" || vg === "firered-leafgreen") {
            score += 20;
          }
          if (vgd.level_learned_at > 0 && vgd.level_learned_at < minLevel) {
            minLevel = vgd.level_learned_at;
          }
        }
      });
      return {
        name: entry.move.name,
        url: entry.move.url,
        score: score,
        minLevel: minLevel
      };
    });

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.minLevel - b.minLevel;
    });

    // Tomamos hasta 6 candidatos para garantizar 2 buenos ataques traducidos
    const candidates = scored.slice(0, 6);
    const moveDetails = await Promise.all(
      candidates.map(function (c) {
        return fetchJsonCached(c.url, "move_" + c.name).catch(function () {
          return null;
        });
      })
    );

    const parsedMoves = [];
    for (let i = 0; i < moveDetails.length; i++) {
      const move = moveDetails[i];
      if (!move) continue;

      const esNameObj = (move.names || []).find(function (n) {
        return n.language.name === "es";
      });
      const esFlavorObj =
        (move.flavor_text_entries || []).find(function (f) {
          return (
            f.language.name === "es" &&
            (f.version_group.name === "lets-go-pikachu-lets-go-eevee" ||
              f.version_group.name === "sword-shield" ||
              f.version_group.name === "sun-moon")
          );
        }) ||
        (move.flavor_text_entries || []).find(function (f) {
          return f.language.name === "es";
        });

      const esEffectObj = (move.effect_entries || []).find(function (e) {
        return e.language.name === "es";
      });

      const fallbackDesc = esEffectObj
        ? global.PokedexUtils.cleanFlavorText(esEffectObj.short_effect)
        : "Movimiento clásico de combate.";

      parsedMoves.push({
        name: esNameObj ? esNameObj.name : global.PokedexUtils.formatPokemonName(move.name),
        type: move.type ? move.type.name : "normal",
        power: move.power ? String(move.power) : "—",
        description: esFlavorObj
          ? global.PokedexUtils.cleanFlavorText(esFlavorObj.flavor_text)
          : fallbackDesc,
        hasPower: Boolean(move.power)
      });
    }

    // Preferimos ataques con potencia (daño directo) si hay suficientes
    const damaging = parsedMoves.filter(function (m) {
      return m.hasPower;
    });
    const statusOnly = parsedMoves.filter(function (m) {
      return !m.hasPower;
    });

    return damaging.concat(statusOnly).slice(0, 2);
  }

  /**
   * Filtra los encuentros de /pokemon/{id}/encounters dejando únicamente
   * las versiones clásicas de Kanto (red, blue, yellow, firered, leafgreen)
   * y los traduce al español sin duplicados.
   * @param {Array} encountersData
   * @returns {Array<string>}
   */
  function extractClassicKantoLocations(encountersData) {
    if (!Array.isArray(encountersData)) return [];

    const locationsSet = new Set();
    encountersData.forEach(function (enc) {
      const hasKantoVersion = (enc.version_details || []).some(function (vd) {
        return global.PokedexUtils.CLASSIC_KANTO_VERSIONS.has(vd.version.name);
      });

      if (hasKantoVersion && enc.location_area && enc.location_area.name) {
        const translated = global.PokedexUtils.translateKantoLocation(enc.location_area.name);
        if (translated) {
          locationsSet.add(translated);
        }
      }
    });

    return Array.from(locationsSet);
  }

  /**
   * Obtiene todos los datos completos para renderizar la carta coleccionable
   * de un Pokémon específico (#1 - #151), usando caché dual.
   * @param {number} id
   * @returns {Promise<Object>}
   */
  async function getPokemonCardData(id) {
    const cacheKey = "card_" + id;
    const cached = getFromCache(cacheKey);
    if (cached) return cached;

    const results = await Promise.all([
      fetchJsonCached(BASE_URL + "/pokemon/" + id, "pokemon_" + id),
      fetchJsonCached(BASE_URL + "/pokemon-species/" + id, "species_" + id),
      fetchJsonCached(BASE_URL + "/pokemon/" + id + "/encounters", "encounters_" + id).catch(
        function () {
          return [];
        }
      )
    ]);

    const pokemon = results[0];
    const species = results[1];
    const encounters = results[2];

    // Resolvemos en paralelo la etapa evolutiva y los 2 ataques reales
    const extraResults = await Promise.all([
      resolveEvolutionStage(species),
      resolveTwoRealMoves(pokemon.moves)
    ]);

    const stage = extraResults[0];
    const moves = extraResults[1];

    // Tipos en orden oficial
    const types = (pokemon.types || [])
      .slice()
      .sort(function (a, b) {
        return a.slot - b.slot;
      })
      .map(function (t) {
        return t.type.name;
      });

    // Estadísticas base indexadas por nombre técnico
    const statsMap = {};
    (pokemon.stats || []).forEach(function (s) {
      statsMap[s.stat.name] = s.base_stat;
    });

    // Categoría / Género en español (ej: "Pokémon Ratón")
    const esGenus = (species.genera || []).find(function (g) {
      return g.language.name === "es";
    });

    // Curiosidad / Flavor Text en español (priorizamos entradas limpias y modernas)
    const esFlavorEntries = (species.flavor_text_entries || []).filter(function (f) {
      return f.language.name === "es";
    });
    const preferredFlavor =
      esFlavorEntries.find(function (f) {
        return (
          f.version.name === "lets-go-pikachu" ||
          f.version.name === "lets-go-eevee" ||
          f.version.name === "x" ||
          f.version.name === "omega-ruby"
        );
      }) || esFlavorEntries[0];

    const flavorText = preferredFlavor
      ? global.PokedexUtils.cleanFlavorText(preferredFlavor.flavor_text)
      : "Pokémon clásico originario de la región de Kanto.";

    // Arte oficial de alta resolución con respaldo al sprite estándar
    const officialArtwork =
      (pokemon.sprites &&
        pokemon.sprites.other &&
        pokemon.sprites.other["official-artwork"] &&
        pokemon.sprites.other["official-artwork"].front_default) ||
      ARTWORK_BASE + id + ".png";

    // Grito oficial: priorizamos legacy (8 bits Game Boy) y caemos a latest
    const legacyCry = pokemon.cries && pokemon.cries.legacy ? pokemon.cries.legacy : "";
    const latestCry = pokemon.cries && pokemon.cries.latest ? pokemon.cries.latest : "";

    const cardData = {
      id: id,
      dexNumber: global.PokedexUtils.formatDexNumber(id),
      displayName: global.PokedexUtils.formatPokemonName(pokemon.name),
      stage: stage,
      types: types.length ? types : ["normal"],
      primaryType: types[0] || "normal",
      hp: statsMap.hp || 50,
      stats: statsMap,
      artwork: officialArtwork,
      genus: esGenus ? esGenus.genus : "Pokémon de Kanto",
      heightMeters: (pokemon.height / 10).toFixed(1),
      weightKg: (pokemon.weight / 10).toFixed(1),
      moves: moves,
      flavorText: flavorText,
      kantoLocations: extractClassicKantoLocations(encounters),
      cryUrl: legacyCry || latestCry,
      cryTypeLabel: legacyCry ? "8-BIT LEGACY" : "CRIO MODERNO"
    };

    saveToCache(cacheKey, cardData);
    return cardData;
  }

  /**
   * Precarga silenciosa en segundo plano para las cartas vecinas (anterior/siguiente).
   * @param {number} id
   */
  function prefetchPokemon(id) {
    if (id < 1 || id > 151) return;
    if (getFromCache("card_" + id)) return;
    getPokemonCardData(id).catch(function () {
      // Ignoramos errores silenciosamente durante la precarga
    });
  }

  // Exportación al espacio global
  global.PokedexAPI = {
    getKantoRoster: getKantoRoster,
    getPokemonCardData: getPokemonCardData,
    prefetchPokemon: prefetchPokemon
  };
})(window);
