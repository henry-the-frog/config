// config.js — Config manager

export function deepMerge(target, source) {
  const result = { ...target };
  for (const [key, val] of Object.entries(source)) {
    if (val && typeof val === 'object' && !Array.isArray(val) && result[key] && typeof result[key] === 'object') {
      result[key] = deepMerge(result[key], val);
    } else {
      result[key] = val;
    }
  }
  return result;
}

export function getPath(obj, path, defaultValue) {
  const parts = path.split('.');
  let current = obj;
  for (const part of parts) {
    if (current == null || typeof current !== 'object') return defaultValue;
    current = current[part];
  }
  return current === undefined ? defaultValue : current;
}

export function setPath(obj, path, value) {
  const parts = path.split('.');
  const result = JSON.parse(JSON.stringify(obj));
  let current = result;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!current[parts[i]] || typeof current[parts[i]] !== 'object') current[parts[i]] = {};
    current = current[parts[i]];
  }
  current[parts[parts.length - 1]] = value;
  return result;
}

export function expandEnv(value, env = process.env) {
  if (typeof value === 'string') {
    return value.replace(/\$\{(\w+)\}/g, (_, key) => env[key] || '');
  }
  if (typeof value === 'object' && value !== null) {
    const result = Array.isArray(value) ? [...value] : { ...value };
    for (const [k, v] of Object.entries(result)) result[k] = expandEnv(v, env);
    return result;
  }
  return value;
}

export class Config {
  constructor(defaults = {}) {
    this._layers = [defaults];
    this._data = { ...defaults };
    this._frozen = false;
    this._watchers = [];
  }

  layer(source) {
    if (this._frozen) throw new Error('Config is frozen');
    this._layers.push(source);
    this._rebuild();
    return this;
  }

  get(path, defaultValue) { return getPath(this._data, path, defaultValue); }
  
  set(path, value) {
    if (this._frozen) throw new Error('Config is frozen');
    this._data = setPath(this._data, path, value);
    this._notify(path, value);
    return this;
  }

  has(path) { return getPath(this._data, path) !== undefined; }
  
  toJSON() { return JSON.parse(JSON.stringify(this._data)); }
  
  freeze() { this._frozen = true; return this; }
  get isFrozen() { return this._frozen; }

  validate(schema) {
    const errors = [];
    for (const [key, rule] of Object.entries(schema)) {
      const val = this.get(key);
      if (rule.required && val === undefined) errors.push(`${key} is required`);
      if (rule.type && val !== undefined && typeof val !== rule.type) errors.push(`${key} must be ${rule.type}`);
      if (rule.validator && val !== undefined && !rule.validator(val)) errors.push(`${key} failed validation`);
    }
    return { valid: errors.length === 0, errors };
  }

  watch(path, handler) {
    this._watchers.push({ path, handler });
    return () => { this._watchers = this._watchers.filter(w => w.handler !== handler); };
  }

  _notify(path, value) {
    for (const w of this._watchers) {
      if (path.startsWith(w.path) || w.path === '*') w.handler(path, value);
    }
  }

  _rebuild() {
    this._data = this._layers.reduce((acc, layer) => deepMerge(acc, layer), {});
  }

  // Load from environment variables with prefix
  static fromEnv(prefix, env = process.env) {
    const config = {};
    for (const [key, value] of Object.entries(env)) {
      if (key.startsWith(prefix)) {
        const path = key.slice(prefix.length).toLowerCase().replace(/__/g, '.').replace(/_/g, '');
        let parsed = value;
        if (value === 'true') parsed = true;
        else if (value === 'false') parsed = false;
        else if (!isNaN(Number(value)) && value !== '') parsed = Number(value);
        
        const parts = path.split('.');
        let current = config;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!current[parts[i]]) current[parts[i]] = {};
          current = current[parts[i]];
        }
        current[parts[parts.length - 1]] = parsed;
      }
    }
    return config;
  }
}
