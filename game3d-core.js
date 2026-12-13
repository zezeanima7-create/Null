(function (root) {
  'use strict';

  const VERSION = 2;
  const STORAGE_KEY = 'memeOcean3D.profile.v2';
  const EVENT_LIMIT = 80;
  const MAX_INVENTORY = 250;
  const MAX_LOG = 60;

  const DEFAULT_PROFILE = Object.freeze({
    version: VERSION,
    identity: { id: '', displayName: 'Capitão Maré', createdAt: 0, updatedAt: 0 },
    progression: { level: 1, xp: 25, coins: 250, gems: 3, reputation: 0 },
    inventory: { fruits: [], materials: [], equipment: [], titles: [], selectedFruit: '' },
    statistics: { enemiesDefeated: 0, bossesDefeated: 0, fruitCollected: 0, coinsCollected: 0, islandsVisited: 1, playSeconds: 0, deaths: 0 },
    quests: { active: [], completed: [], dailyStamp: '' },
    achievements: [],
    settings: { music: true, effects: true, cameraSensitivity: 1, quality: 'auto', showDamage: true },
    journal: []
  });

  const QUESTS = Object.freeze([
    { id: 'first_steps', title: 'Primeiros passos', description: 'Explore a ilha inicial.', target: 1, metric: 'islandsVisited', reward: { xp: 35, coins: 20 } },
    { id: 'beach_patrol', title: 'Patrulha da praia', description: 'Derrote três inimigos.', target: 3, metric: 'enemiesDefeated', reward: { xp: 75, coins: 100 } },
    { id: 'fruit_hunter', title: 'Caçador de frutas', description: 'Encontre uma fruta.', target: 1, metric: 'fruitCollected', reward: { xp: 55, coins: 35 } },
    { id: 'coin_collector', title: 'Moedas do mar', description: 'Colete cem moedas.', target: 100, metric: 'coinsCollected', reward: { xp: 60, coins: 45 } },
    { id: 'seasoned_fighter', title: 'Lutador experiente', description: 'Derrote vinte inimigos.', target: 20, metric: 'enemiesDefeated', reward: { xp: 180, coins: 160 } }
  ]);

  const ACHIEVEMENTS = Object.freeze([
    { id: 'welcome_aboard', title: 'Bem-vindo a bordo', metric: 'islandsVisited', target: 1, reward: { gems: 1 } },
    { id: 'first_victory', title: 'Primeira vitória', metric: 'enemiesDefeated', target: 1, reward: { coins: 25 } },
    { id: 'ten_victories', title: 'Combatente', metric: 'enemiesDefeated', target: 10, reward: { gems: 2 } },
    { id: 'treasure_finder', title: 'Olho para tesouros', metric: 'coinsCollected', target: 250, reward: { coins: 100 } },
    { id: 'fruit_collection', title: 'Coleção frutífera', metric: 'fruitCollected', target: 3, reward: { gems: 3 } },
    { id: 'island_hopper', title: 'Viajante dos mares', metric: 'islandsVisited', target: 5, reward: { coins: 180 } },
    { id: 'boss_breaker', title: 'Desafiador de chefes', metric: 'bossesDefeated', target: 1, reward: { gems: 5 } }
  ]);

  const MATERIALS = Object.freeze({
    wood: { name: 'Madeira de bordo', cap: 999 },
    shell: { name: 'Concha azul', cap: 999 },
    crystal: { name: 'Cristal marinho', cap: 999 },
    scale: { name: 'Escama brilhante', cap: 999 },
    fiber: { name: 'Fibra de palmeira', cap: 999 }
  });

  const RECIPES = Object.freeze([
    { id: 'wooden_blade', name: 'Lâmina de madeira', ingredients: { wood: 8, fiber: 3 }, result: { item: 'wooden_blade', amount: 1 }, level: 1 },
    { id: 'sea_charm', name: 'Amuleto de concha', ingredients: { shell: 5, crystal: 1 }, result: { item: 'sea_charm', amount: 1 }, level: 3 },
    { id: 'traveler_pack', name: 'Bolsa de viajante', ingredients: { fiber: 8, wood: 4 }, result: { item: 'traveler_pack', amount: 1 }, level: 2 },
    { id: 'crystal_guard', name: 'Proteção cristalina', ingredients: { crystal: 6, scale: 3 }, result: { item: 'crystal_guard', amount: 1 }, level: 5 }
  ]);

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function number(value, min, max, fallback) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(parsed)));
  }

  function cleanText(value, fallback, limit) {
    if (typeof value !== 'string') return fallback;
    const result = value.replace(/[<>]/g, '').trim().slice(0, limit);
    return result || fallback;
  }

  function normalizeProfile(input) {
    const profile = clone(DEFAULT_PROFILE);
    if (!input || typeof input !== 'object') return profile;
    const p = input;
    profile.identity.id = cleanText(p.identity && p.identity.id, '', 48);
    profile.identity.displayName = cleanText(p.identity && p.identity.displayName, 'Capitão Maré', 22);
    profile.identity.createdAt = number(p.identity && p.identity.createdAt, 0, Date.now(), 0);
    profile.identity.updatedAt = number(p.identity && p.identity.updatedAt, 0, Date.now(), 0);

    const prog = p.progression || {};
    profile.progression.level = number(prog.level, 1, 999, 1);
    profile.progression.xp = number(prog.xp, 0, 999999999, 0);
    profile.progression.coins = number(prog.coins, 0, 999999999, 0);
    profile.progression.gems = number(prog.gems, 0, 999999, 0);
    profile.progression.reputation = number(prog.reputation, -999999, 999999, 0);

    const inv = p.inventory || {};
    profile.inventory.fruits = Array.isArray(inv.fruits) ? [...new Set(inv.fruits.filter(x => typeof x === 'string').slice(0, MAX_INVENTORY))] : [];
    profile.inventory.materials = Array.isArray(inv.materials) ? inv.materials.filter(x => x && MATERIALS[x.id]).slice(0, MAX_INVENTORY).map(x => ({ id: x.id, amount: number(x.amount, 0, 999, 0) })) : [];
    profile.inventory.equipment = Array.isArray(inv.equipment) ? [...new Set(inv.equipment.filter(x => typeof x === 'string').slice(0, MAX_INVENTORY))] : [];
    profile.inventory.titles = Array.isArray(inv.titles) ? [...new Set(inv.titles.filter(x => typeof x === 'string').slice(0, MAX_INVENTORY))] : [];
    profile.inventory.selectedFruit = profile.inventory.fruits.includes(inv.selectedFruit) ? inv.selectedFruit : (profile.inventory.fruits[0] || '');

    const stats = p.statistics || {};
    Object.keys(profile.statistics).forEach(key => {
      profile.statistics[key] = number(stats[key], 0, 999999999, profile.statistics[key]);
    });

    const questData = p.quests || {};
    profile.quests.active = Array.isArray(questData.active) ? [...new Set(questData.active.filter(id => QUESTS.some(q => q.id === id)))].slice(0, 10) : [];
    profile.quests.completed = Array.isArray(questData.completed) ? [...new Set(questData.completed.filter(id => QUESTS.some(q => q.id === id)))].slice(0, QUESTS.length) : [];
    profile.quests.dailyStamp = cleanText(questData.dailyStamp, '', 12);
    profile.achievements = Array.isArray(p.achievements) ? [...new Set(p.achievements.filter(id => ACHIEVEMENTS.some(a => a.id === id)))].slice(0, ACHIEVEMENTS.length) : [];

    const settings = p.settings || {};
    profile.settings.music = settings.music !== false;
    profile.settings.effects = settings.effects !== false;
    profile.settings.cameraSensitivity = Math.max(0.2, Math.min(2.5, Number(settings.cameraSensitivity) || 1));
    profile.settings.quality = ['auto', 'low', 'medium', 'high'].includes(settings.quality) ? settings.quality : 'auto';
    profile.settings.showDamage = settings.showDamage !== false;
    profile.journal = Array.isArray(p.journal) ? p.journal.filter(x => x && typeof x.message === 'string').slice(-MAX_LOG).map(x => ({ at: number(x.at, 0, Date.now(), Date.now()), message: cleanText(x.message, '', 100), kind: cleanText(x.kind, 'info', 16) })) : [];
    profile.version = VERSION;
    return profile;
  }

  class GameCore {
    constructor() {
      this.listeners = new Map();
      this.events = [];
      this.profile = this.load();
      this.lastTick = Date.now();
      this.ensureStarterQuest();
      if (!this.profile.quests.completed.includes('beach_patrol')) { this.profile.inventory.fruits = []; this.profile.inventory.selectedFruit = ''; }
      this.emit('ready', this.snapshot());
    }

    load() {
      try {
        const raw = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
        if (!raw) return normalizeProfile(null);
        return normalizeProfile(JSON.parse(raw));
      } catch (error) {
        return normalizeProfile(null);
      }
    }

    save() {
      this.profile.identity.updatedAt = Date.now();
      try {
        if (root.localStorage) root.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
      } catch (error) {
        this.emit('storage-warning', { message: 'O armazenamento local não está disponível.' });
      }
      this.emit('saved', this.snapshot());
      return this.snapshot();
    }

    snapshot() {
      return clone(this.profile);
    }

    on(name, callback) {
      if (typeof callback !== 'function') return () => {};
      if (!this.listeners.has(name)) this.listeners.set(name, new Set());
      this.listeners.get(name).add(callback);
      return () => this.listeners.get(name).delete(callback);
    }

    emit(name, payload) {
      const event = { name, payload: clone(payload), at: Date.now() };
      this.events.push(event);
      if (this.events.length > EVENT_LIMIT) this.events.shift();
      const callbacks = this.listeners.get(name);
      if (callbacks) callbacks.forEach(callback => {
        try { callback(event.payload); } catch (error) { /* Isola listeners de interface. */ }
      });
      const all = this.listeners.get('*');
      if (all) all.forEach(callback => {
        try { callback(event); } catch (error) { /* Isola listeners de interface. */ }
      });
    }

    log(message, kind) {
      this.profile.journal.push({ at: Date.now(), message: cleanText(message, 'Aconteceu algo no oceano.', 100), kind: kind || 'info' });
      if (this.profile.journal.length > MAX_LOG) this.profile.journal.shift();
      this.emit('journal', this.profile.journal[this.profile.journal.length - 1]);
    }

    ensureStarterQuest() {
      if (!this.profile.quests.active.length && !this.profile.quests.completed.includes('beach_patrol')) {
        this.profile.quests.active.push('beach_patrol');
      }
    }

    addQuest(id) {
      const quest = QUESTS.find(item => item.id === id);
      if (!quest || this.profile.quests.completed.includes(id)) return false;
      if (!this.profile.quests.active.includes(id)) this.profile.quests.active.push(id);
      this.save();
      this.emit('quest-started', quest);
      return true;
    }

    questProgress(id) {
      const quest = QUESTS.find(item => item.id === id);
      if (!quest) return null;
      return {
        quest,
        current: Math.min(quest.target, this.profile.statistics[quest.metric] || 0),
        target: quest.target,
        completed: this.profile.quests.completed.includes(id)
      };
    }

    checkQuests() {
      const ready = this.profile.quests.active.filter(id => {
        const quest = QUESTS.find(item => item.id === id);
        return quest && (this.profile.statistics[quest.metric] || 0) >= quest.target;
      });
      ready.forEach(id => this.completeQuest(id));
      return ready;
    }

    completeQuest(id) {
      const quest = QUESTS.find(item => item.id === id);
      if (!quest || this.profile.quests.completed.includes(id)) return false;
      this.profile.quests.active = this.profile.quests.active.filter(item => item !== id);
      this.profile.quests.completed.push(id);
      this.grant(quest.reward);
      this.log('Missão concluída: ' + quest.title, 'quest');
      this.emit('quest-completed', { quest, reward: quest.reward });
      this.save();
      return true;
    }

    grant(reward) {
      if (!reward) return;
      if (reward.xp) this.addXP(reward.xp, false);
      if (reward.coins) this.addCoins(reward.coins, false);
      if (reward.gems) this.profile.progression.gems = Math.min(999999, this.profile.progression.gems + reward.gems);
      this.emit('reward', reward);
    }

    addXP(amount, persist) {
      const xp = number(amount, 0, 999999, 0);
      this.profile.progression.xp += xp;
      let levels = 0;
      while (this.profile.progression.level < 999) {
        const needed = this.profile.progression.level * 100;
        if (this.profile.progression.xp < needed) break;
        this.profile.progression.xp -= needed;
        this.profile.progression.level += 1;
        levels += 1;
        this.emit('level-up', { level: this.profile.progression.level });
      }
      this.emit('xp', { amount: xp, total: this.profile.progression.xp, levels });
      if (persist !== false) this.save();
      return levels;
    }

    addCoins(amount, persist) {
      const coins = number(amount, 0, 999999, 0);
      this.profile.progression.coins = Math.min(999999999, this.profile.progression.coins + coins);
      this.emit('coins', { amount: coins, total: this.profile.progression.coins });
      if (persist !== false) this.save();
    }

    addStat(metric, amount) {
      if (!Object.prototype.hasOwnProperty.call(this.profile.statistics, metric)) return false;
      this.profile.statistics[metric] = Math.min(999999999, this.profile.statistics[metric] + number(amount, 0, 999999, 0));
      this.emit('stat', { metric, value: this.profile.statistics[metric] });
      this.checkQuests();
      this.checkAchievements();
      this.save();
      return true;
    }

    checkAchievements() {
      ACHIEVEMENTS.forEach(item => {
        if (this.profile.achievements.includes(item.id)) return;
        if ((this.profile.statistics[item.metric] || 0) < item.target) return;
        this.profile.achievements.push(item.id);
        this.grant(item.reward);
        this.log('Conquista desbloqueada: ' + item.title, 'achievement');
        this.emit('achievement', item);
      });
    }

    unlockFruit(id) {
      if (typeof id !== 'string' || this.profile.inventory.fruits.includes(id)) return false;
      if (this.profile.inventory.fruits.length >= MAX_INVENTORY) return false;
      this.profile.inventory.fruits.push(id);
      this.profile.inventory.selectedFruit = id;
      this.addStat('fruitCollected', 1);
      this.log('Nova fruta descoberta: ' + id, 'fruit');
      this.emit('fruit-unlocked', { id });
      this.save();
      return true;
    }

    selectFruit(id) {
      if (!this.profile.inventory.fruits.includes(id)) return false;
      this.profile.inventory.selectedFruit = id;
      this.save();
      this.emit('fruit-selected', { id });
      return true;
    }

    addMaterial(id, amount) {
      if (!MATERIALS[id]) return false;
      const current = this.profile.inventory.materials.find(item => item.id === id);
      if (current) current.amount = Math.min(MATERIALS[id].cap, current.amount + number(amount, 1, 999, 1));
      else this.profile.inventory.materials.push({ id, amount: number(amount, 1, 999, 1) });
      this.save();
      this.emit('material', { id, amount: current ? current.amount : amount });
      return true;
    }

    craft(recipeId) {
      const recipe = RECIPES.find(item => item.id === recipeId);
      if (!recipe || this.profile.progression.level < recipe.level || this.profile.inventory.equipment.includes(recipe.id)) return false;
      const have = Object.fromEntries(this.profile.inventory.materials.map(item => [item.id, item.amount]));
      if (!Object.keys(recipe.ingredients).every(id => (have[id] || 0) >= recipe.ingredients[id])) return false;
      Object.entries(recipe.ingredients).forEach(([id, amount]) => {
        const material = this.profile.inventory.materials.find(item => item.id === id);
        material.amount -= amount;
      });
      this.profile.inventory.materials = this.profile.inventory.materials.filter(item => item.amount > 0);
      this.profile.inventory.equipment.push(recipe.result.item);
      this.log('Item fabricado: ' + recipe.name, 'craft');
      this.save();
      this.emit('crafted', recipe);
      return true;
    }

    visitIsland() {
      this.addStat('islandsVisited', 1);
      this.profile.progression.reputation = Math.min(999999, this.profile.progression.reputation + 2);
      this.log('Nova ilha registrada no diário.', 'explore');
      this.save();
    }

    enemyDefeated(isBoss) {
      this.addStat(isBoss ? 'bossesDefeated' : 'enemiesDefeated', 1);
      this.addXP(isBoss ? 120 : 25, false);
      this.addCoins(isBoss ? 90 : 15, false);
      this.save();
    }

    collectCoins(amount) {
      this.addStat('coinsCollected', amount);
      this.addCoins(amount);
    }

    getCatalog() {
      return { quests: clone(QUESTS), achievements: clone(ACHIEVEMENTS), materials: clone(MATERIALS), recipes: clone(RECIPES) };
    }

    getRecentEvents() {
      return clone(this.events);
    }
  }

  const core = new GameCore();
  root.MemeOceanCore = core;
  root.dispatchEvent(new CustomEvent('meme-ocean-core-ready', { detail: { version: VERSION } }));
})(window);
