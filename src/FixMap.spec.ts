/**
 * Copyright 2024 Ceeblue B.V.
 * This file is part of https://github.com/CeeblueTV/web-utils which is released under GNU Affero General Public License.
 * See file LICENSE or go to https://spdx.org/licenses/AGPL-3.0-or-later.html for full license details.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FixMap } from './FixMap';

describe('FixMap', () => {
    let map: FixMap<string, number>;
    let objectMap: FixMap<object, string>;
    let arrayMap: FixMap<number[], boolean>;

    beforeEach(() => {
        map = new FixMap(() => 0);
        objectMap = new FixMap(() => 'default');
        arrayMap = new FixMap(() => false);
    });

    describe('constructor', () => {
        it('should initialize with empty map', () => {
            expect(map.size).toBe(0);
        });

        it('should use provided initial value function', () => {
            const customMap = new FixMap(() => ({ count: 0 }));
            const value = customMap.get('key');
            expect(value).toEqual({ count: 0 });
        });

        it('should not call initial value function before a get', () => {
            const initValue = vi.fn(() => 0);
            const customMap = new FixMap<string, number>(initValue);
            customMap.set('key', 1);
            customMap.find('other');
            customMap.has('other');
            expect(initValue).not.toHaveBeenCalled();
        });
    });

    describe('get method', () => {
        it('should return existing value', () => {
            map.set('key', 42);
            expect(map.get('key')).toBe(42);
        });

        it('should create and return default value for non-existent key', () => {
            const value = map.get('newKey');
            expect(value).toBe(0);
            expect(map.has('newKey')).toBe(true);
            expect(map.size).toBe(1);
        });

        it('should call initial value function only for a missing key', () => {
            const initValue = vi.fn(() => 0);
            const customMap = new FixMap<string, number>(initValue);

            customMap.set('existing', 42);
            expect(customMap.get('existing')).toBe(42);
            expect(initValue).not.toHaveBeenCalled();

            customMap.get('missing');
            customMap.get('missing');
            expect(initValue).toHaveBeenCalledTimes(1);
        });

        it('should keep the created value for next calls', () => {
            const customMap = new FixMap<string, { count: number }>(() => ({ count: 0 }));
            const value = customMap.get('key');
            value.count++;
            expect(customMap.get('key')).toBe(value);
            expect(customMap.find('key')).toBe(value);
            expect(customMap.get('key').count).toBe(1);
        });

        it('should not overwrite a value explicitly set to undefined', () => {
            const initValue = vi.fn(() => 'default');
            const customMap = new FixMap<string, string | undefined>(initValue);

            customMap.set('key', undefined);
            expect(customMap.get('key')).toBeUndefined();
            expect(initValue).not.toHaveBeenCalled();
            expect(customMap.size).toBe(1);

            // a deleted key is created again
            customMap.delete('key');
            expect(customMap.get('key')).toBe('default');
            expect(initValue).toHaveBeenCalledTimes(1);
        });

        it('should create a distinct value for each key', () => {
            const customMap = new FixMap<string, { count: number }>(() => ({ count: 0 }));
            const value1 = customMap.get('key1');
            const value2 = customMap.get('key2');
            expect(value1).not.toBe(value2);
            expect(customMap.size).toBe(2);
        });

        it('should handle object keys', () => {
            const key = { id: 1 };
            objectMap.set(key, 'value');
            expect(objectMap.get(key)).toBe('value');

            const emptyObject = {};
            objectMap.set(emptyObject, 'empty');
            expect(objectMap.get(emptyObject)).toBe('empty');

            // keys are compared by reference, an equivalent object is a different key
            expect(objectMap.get({ id: 1 })).toBe('default');
            expect(objectMap.size).toBe(3);
        });

        it('should handle array keys', () => {
            const key = [1, 2, 3];
            arrayMap.set(key, true);
            expect(arrayMap.get(key)).toBe(true);

            const emptyArray: number[] = [];
            arrayMap.set(emptyArray, true);
            expect(arrayMap.get(emptyArray)).toBe(true);

            // keys are compared by reference, an equivalent array is a different key
            expect(arrayMap.get([1, 2, 3])).toBe(false);
            expect(arrayMap.size).toBe(3);
        });

        it('should handle undefined keys', () => {
            const undefinedMap = new FixMap<string | undefined, string>(() => 'default');
            expect(undefinedMap.get(undefined)).toBe('default');
            expect(undefinedMap.has(undefined)).toBe(true);
        });

        it('should handle null keys', () => {
            const nullMap = new FixMap<string | null, string>(() => 'default');
            expect(nullMap.get(null)).toBe('default');
            expect(nullMap.has(null)).toBe(true);
        });
    });

    describe('find method', () => {
        it('should return existing value', () => {
            map.set('key', 42);
            expect(map.find('key')).toBe(42);
        });

        it('should return undefined for non-existent key', () => {
            expect(map.find('nonexistent')).toBeUndefined();
        });

        it('should not create default value', () => {
            map.find('newKey');
            expect(map.has('newKey')).toBe(false);
        });
    });

    describe('set method', () => {
        it('should set value and return it', () => {
            const value = map.set('key', 42);
            expect(value).toBe(42);
            expect(map.get('key')).toBe(42);
        });

        it('should overwrite existing value', () => {
            map.set('key', 42);
            map.set('key', 43);
            expect(map.get('key')).toBe(43);
        });

        it('should handle object keys', () => {
            const key = { id: 1 };
            const value = objectMap.set(key, 'value');
            expect(value).toBe('value');
            expect(objectMap.get(key)).toBe('value');
        });

        it('should handle array keys', () => {
            const key = [1, 2, 3];
            const value = arrayMap.set(key, true);
            expect(value).toBe(true);
            expect(arrayMap.get(key)).toBe(true);
        });
    });

    describe('has method', () => {
        it('should return true for existing key', () => {
            map.set('key', 42);
            expect(map.has('key')).toBe(true);
        });

        it('should return false for non-existent key', () => {
            expect(map.has('nonexistent')).toBe(false);
        });

        it('should handle object keys', () => {
            const key = { id: 1 };
            objectMap.set(key, 'value');
            expect(objectMap.has(key)).toBe(true);
        });

        it('should handle array keys', () => {
            const key = [1, 2, 3];
            arrayMap.set(key, true);
            expect(arrayMap.has(key)).toBe(true);
        });
    });

    describe('delete method', () => {
        it('should delete existing key', () => {
            map.set('key', 42);
            expect(map.delete('key')).toBe(true);
            expect(map.has('key')).toBe(false);
        });

        it('should return false for non-existent key', () => {
            expect(map.delete('nonexistent')).toBe(false);
        });

        it('should handle object keys', () => {
            const key = { id: 1 };
            objectMap.set(key, 'value');
            expect(objectMap.delete(key)).toBe(true);
            expect(objectMap.has(key)).toBe(false);
        });

        it('should handle array keys', () => {
            const key = [1, 2, 3];
            arrayMap.set(key, true);
            expect(arrayMap.delete(key)).toBe(true);
            expect(arrayMap.has(key)).toBe(false);
        });
    });

    describe('clear method', () => {
        it('should remove all entries', () => {
            map.set('key1', 42);
            map.set('key2', 43);
            expect(map.size).toBe(2);

            map.clear();
            expect(map.size).toBe(0);
            expect(map.has('key1')).toBe(false);
            expect(map.has('key2')).toBe(false);
        });
    });

    describe('size property', () => {
        it('should return correct size', () => {
            expect(map.size).toBe(0);
            map.set('key1', 42);
            expect(map.size).toBe(1);
            map.set('key2', 43);
            expect(map.size).toBe(2);
            map.delete('key1');
            expect(map.size).toBe(1);
        });
    });

    describe('iteration', () => {
        it('should be iterable', () => {
            map.set('key1', 42);
            map.set('key2', 43);

            const entries = Array.from(map);
            expect(entries).toEqual([
                ['key1', 42],
                ['key2', 43]
            ]);
        });

        it('should support forEach', () => {
            const callback = vi.fn();
            map.set('key1', 42);
            map.set('key2', 43);

            map.forEach(callback);
            expect(callback).toHaveBeenCalledTimes(2);
            expect(callback).toHaveBeenCalledWith(42, 'key1', expect.any(Map));
            expect(callback).toHaveBeenCalledWith(43, 'key2', expect.any(Map));
        });

        it('should support forEach with thisArg', () => {
            const thisArg = { sum: 0 };
            map.set('key1', 42);
            map.set('key2', 43);

            map.forEach(function (this: { sum: number }, value) {
                this.sum += value;
            }, thisArg);
            expect(thisArg.sum).toBe(85);
        });
    });
});
