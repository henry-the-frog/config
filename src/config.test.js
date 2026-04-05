import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Config, deepMerge, getPath, setPath, expandEnv } from './config.js';

describe('deepMerge', () => {
  it('shallow', () => { assert.deepStrictEqual(deepMerge({ a: 1 }, { b: 2 }), { a: 1, b: 2 }); });
  it('deep', () => { assert.deepStrictEqual(deepMerge({ a: { x: 1 } }, { a: { y: 2 } }), { a: { x: 1, y: 2 } }); });
  it('override', () => { assert.deepStrictEqual(deepMerge({ a: 1 }, { a: 2 }), { a: 2 }); });
});

describe('getPath/setPath', () => {
  it('get simple', () => { assert.equal(getPath({ a: 1 }, 'a'), 1); });
  it('get nested', () => { assert.equal(getPath({ a: { b: { c: 42 } } }, 'a.b.c'), 42); });
  it('get default', () => { assert.equal(getPath({}, 'x.y', 'default'), 'default'); });
  it('set', () => { assert.equal(getPath(setPath({}, 'a.b.c', 42), 'a.b.c'), 42); });
});

describe('expandEnv', () => {
  it('expands variables', () => { assert.equal(expandEnv('hello ${NAME}', { NAME: 'world' }), 'hello world'); });
  it('nested object', () => { const r = expandEnv({ url: '${HOST}:${PORT}' }, { HOST: 'localhost', PORT: '3000' }); assert.equal(r.url, 'localhost:3000'); });
});

describe('Config', () => {
  it('get/set', () => { const c = new Config({ port: 3000 }); assert.equal(c.get('port'), 3000); });
  it('layer override', () => {
    const c = new Config({ port: 3000, host: 'localhost' });
    c.layer({ port: 8080 });
    assert.equal(c.get('port'), 8080);
    assert.equal(c.get('host'), 'localhost');
  });
  it('deep layer merge', () => {
    const c = new Config({ db: { host: 'localhost', port: 5432 } });
    c.layer({ db: { port: 3306 } });
    assert.equal(c.get('db.host'), 'localhost');
    assert.equal(c.get('db.port'), 3306);
  });
  it('set value', () => { const c = new Config(); c.set('x.y', 42); assert.equal(c.get('x.y'), 42); });
  it('has', () => { const c = new Config({ a: 1 }); assert.ok(c.has('a')); assert.ok(!c.has('b')); });
  it('toJSON', () => { const c = new Config({ x: 1 }); assert.deepStrictEqual(c.toJSON(), { x: 1 }); });
});

describe('Freeze', () => {
  it('freeze prevents set', () => { const c = new Config({ x: 1 }); c.freeze(); assert.throws(() => c.set('x', 2), /frozen/); });
  it('freeze prevents layer', () => { const c = new Config(); c.freeze(); assert.throws(() => c.layer({}), /frozen/); });
  it('isFrozen', () => { const c = new Config(); assert.ok(!c.isFrozen); c.freeze(); assert.ok(c.isFrozen); });
});

describe('Validate', () => {
  it('valid', () => {
    const c = new Config({ port: 3000, host: 'localhost' });
    const result = c.validate({ port: { required: true, type: 'number' }, host: { required: true, type: 'string' } });
    assert.ok(result.valid);
  });
  it('missing required', () => {
    const c = new Config({});
    const result = c.validate({ port: { required: true } });
    assert.ok(!result.valid);
  });
  it('wrong type', () => {
    const c = new Config({ port: 'not a number' });
    const result = c.validate({ port: { type: 'number' } });
    assert.ok(!result.valid);
  });
});

describe('Watch', () => {
  it('notifies on change', () => {
    const c = new Config({});
    let changed;
    c.watch('*', (path, val) => { changed = { path, val }; });
    c.set('x', 42);
    assert.equal(changed.path, 'x');
    assert.equal(changed.val, 42);
  });
  it('unwatch', () => {
    const c = new Config({});
    let count = 0;
    const unsub = c.watch('*', () => count++);
    c.set('x', 1);
    unsub();
    c.set('y', 2);
    assert.equal(count, 1);
  });
});

describe('fromEnv', () => {
  it('parses env', () => {
    const env = { 'APP_PORT': '3000', 'APP_DEBUG': 'true', 'APP_NAME': 'test' };
    const config = Config.fromEnv('APP_', env);
    assert.equal(config.port, 3000);
    assert.equal(config.debug, true);
    assert.equal(config.name, 'test');
  });
});
