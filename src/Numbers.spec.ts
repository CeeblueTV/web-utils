/**
 * Copyright 2024 Ceeblue B.V.
 * This file is part of https://github.com/CeeblueTV/web-utils which is released under GNU Affero General Public License.
 * See file LICENSE or go to https://spdx.org/licenses/AGPL-3.0-or-later.html for full license details.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Numbers } from './Numbers';

describe('Numbers', () => {
    let numbers: Numbers;

    /**
     * Check all the computed values at once
     */
    function expectStats(collection: Numbers, minimum: number, maximum: number, average: number) {
        expect(collection.minimum).toBe(minimum);
        expect(collection.maximum).toBe(maximum);
        expect(collection.average).toBeCloseTo(average, 10);
    }

    beforeEach(() => {
        numbers = new Numbers();
    });

    describe('empty collection', () => {
        it('should return 0 for minimum, maximum and average', () => {
            expect(numbers.size).toBe(0);
            expectStats(numbers, 0, 0, 0);
        });

        it('should return undefined on pop and stay empty', () => {
            expect(numbers.pop()).toBeUndefined();
            expect(numbers.size).toBe(0);
            expectStats(numbers, 0, 0, 0);
        });

        it('should keep the capacity given to the constructor', () => {
            expect(numbers.capacity).toBeUndefined();
            expect(new Numbers(3).capacity).toBe(3);
        });
    });

    describe('push', () => {
        it('should return this to chain the calls', () => {
            expect(numbers.push(1)).toBe(numbers);
            expect(numbers.push(2).push(3).size).toBe(3);
        });

        it('should store every value without capacity', () => {
            for (let i = 1; i <= 100; ++i) {
                numbers.push(i);
            }
            expect(numbers.size).toBe(100);
            expectStats(numbers, 1, 100, 50.5);
        });

        it('should use a single value as minimum, maximum and average', () => {
            numbers.push(5);
            expectStats(numbers, 5, 5, 5);
        });

        it('should not report 0 as minimum with only positive values', () => {
            numbers.push(5).push(7).push(3);
            expectStats(numbers, 3, 7, 5);
        });

        it('should not report 0 as maximum with only negative values', () => {
            numbers.push(-5).push(-7).push(-3);
            expectStats(numbers, -7, -3, -5);
        });

        it('should handle a mix of negative, zero and positive values', () => {
            numbers.push(-4).push(0).push(10);
            expectStats(numbers, -4, 10, 2);
        });

        it('should handle 0 as the only value', () => {
            numbers.push(0);
            expect(numbers.size).toBe(1);
            expectStats(numbers, 0, 0, 0);
        });

        it('should handle increasing and decreasing values', () => {
            numbers.push(1).push(2).push(3);
            expectStats(numbers, 1, 3, 2);

            numbers.clear().push(3).push(2).push(1);
            expectStats(numbers, 1, 3, 2);
        });

        it('should handle duplicated values', () => {
            numbers.push(2).push(2).push(2);
            expectStats(numbers, 2, 2, 2);
        });

        it('should handle decimal values', () => {
            numbers.push(0.1).push(0.2).push(0.3);
            expectStats(numbers, 0.1, 0.3, 0.2);
        });
    });

    describe('pop', () => {
        it('should return the values in the push order', () => {
            numbers.push(3).push(1).push(2);
            expect(numbers.pop()).toBe(3);
            expect(numbers.pop()).toBe(1);
            expect(numbers.pop()).toBe(2);
            expect(numbers.pop()).toBeUndefined();
        });

        it('should update the average', () => {
            numbers.push(10).push(20).push(30);
            numbers.pop();
            expectStats(numbers, 20, 30, 25);
        });

        it('should compute again the maximum when it is removed', () => {
            numbers.push(9).push(4).push(6);
            numbers.pop();
            expectStats(numbers, 4, 6, 5);
        });

        it('should compute again the minimum when it is removed', () => {
            numbers.push(1).push(4).push(6);
            numbers.pop();
            expectStats(numbers, 4, 6, 5);
        });

        it('should compute again minimum and maximum when the value removed is both', () => {
            numbers.push(5);
            numbers.pop();
            numbers.push(8).push(2);
            expectStats(numbers, 2, 8, 5);

            // 3 is minimum and maximum until 7 is pushed, then only the minimum
            numbers.clear().push(3).push(3).push(7);
            numbers.pop();
            expectStats(numbers, 3, 7, 5);
            numbers.pop();
            expectStats(numbers, 7, 7, 7);
        });

        it('should keep minimum and maximum when a duplicate remains', () => {
            numbers.push(1).push(9).push(1).push(9);
            numbers.pop();
            numbers.pop();
            expectStats(numbers, 1, 9, 5);
        });

        it('should not use 0 as a bound when computing again minimum and maximum', () => {
            numbers.push(9).push(5).push(7);
            numbers.pop();
            expect(numbers.minimum).toBe(5);

            numbers.clear().push(-9).push(-5).push(-7);
            numbers.pop();
            expect(numbers.maximum).toBe(-5);
        });

        it('should go back to 0 when the collection becomes empty', () => {
            numbers.push(5).push(-7);
            numbers.pop();
            numbers.pop();
            expect(numbers.size).toBe(0);
            expectStats(numbers, 0, 0, 0);
        });

        it('should ignore the removed values on next pushes', () => {
            numbers.push(100).push(-100);
            numbers.pop();
            numbers.pop();
            numbers.push(4).push(6);
            expectStats(numbers, 4, 6, 5);
        });

        it('should support a large collection', () => {
            // the maximum is the front value, minimum and maximum have to be computed again on the whole collection
            const count = 500000;
            for (let i = count; i > 0; --i) {
                numbers.push(i);
            }
            expect(numbers.pop()).toBe(count);
            expect(numbers.size).toBe(count - 1);
            expectStats(numbers, 1, count - 1, count / 2);
        });
    });

    describe('capacity', () => {
        it('should remove the oldest value when capacity is exceeded', () => {
            numbers = new Numbers(3);
            numbers.push(1).push(2).push(3);
            expectStats(numbers, 1, 3, 2);

            numbers.push(4);
            expect(numbers.size).toBe(3);
            expect([...numbers]).toEqual([2, 3, 4]);
            expectStats(numbers, 2, 4, 3);
        });

        it('should compute again minimum and maximum when the oldest value removed is one of them', () => {
            numbers = new Numbers(2);
            numbers.push(10).push(5);
            numbers.push(7); // removes 10
            expectStats(numbers, 5, 7, 6);
            numbers.push(8); // removes 5
            expectStats(numbers, 7, 8, 7.5);
        });

        it('should work as a sliding window', () => {
            numbers = new Numbers(4);
            const values = [5, -2, 8, 8, 1, 0, -6, 3, 3, 12, -1];
            values.forEach((value, i) => {
                numbers.push(value);
                const window = values.slice(Math.max(0, i - 3), i + 1);
                expect([...numbers]).toEqual(window);
                expectStats(
                    numbers,
                    Math.min(...window),
                    Math.max(...window),
                    window.reduce((sum, item) => sum + item, 0) / window.length
                );
            });
        });

        it('should keep only the last value with a capacity of 1', () => {
            numbers = new Numbers(1);
            numbers.push(5).push(-3);
            expect(numbers.size).toBe(1);
            expectStats(numbers, -3, -3, -3);
        });

        it('should stay empty with a capacity of 0', () => {
            numbers = new Numbers(0);
            numbers.push(5).push(7);
            expect(numbers.size).toBe(0);
            expectStats(numbers, 0, 0, 0);
        });

        it('should update the computed values when capacity is reduced', () => {
            numbers.push(1).push(100).push(4).push(6);
            numbers.capacity = 2;
            expect(numbers.capacity).toBe(2);
            expect([...numbers]).toEqual([4, 6]);
            expectStats(numbers, 4, 6, 5);

            numbers.capacity = 0;
            expect(numbers.size).toBe(0);
            expectStats(numbers, 0, 0, 0);
        });

        it('should keep the values when capacity is increased or removed', () => {
            numbers = new Numbers(2);
            numbers.push(1).push(2);
            numbers.capacity = 3;
            numbers.push(3);
            expect([...numbers]).toEqual([1, 2, 3]);
            expectStats(numbers, 1, 3, 2);

            numbers.capacity = undefined;
            expect(numbers.capacity).toBeUndefined();
            numbers.push(4).push(5);
            expect(numbers.size).toBe(5);
            expectStats(numbers, 1, 5, 3);
        });
    });

    describe('invalid capacity', () => {
        it('should throw with a negative or NaN capacity', () => {
            expect(() => new Numbers(-1)).toThrow('capacity cannot be negative or NaN');
            expect(() => new Numbers(NaN)).toThrow('capacity cannot be negative or NaN');
        });

        it('should throw and stay unchanged when capacity is set to a negative or NaN value', () => {
            numbers = new Numbers(2);
            numbers.push(4).push(6);
            expect(() => (numbers.capacity = -1)).toThrow('capacity cannot be negative or NaN');
            expect(() => (numbers.capacity = NaN)).toThrow('capacity cannot be negative or NaN');
            expect(numbers.capacity).toBe(2);
            expect([...numbers]).toEqual([4, 6]);
            expectStats(numbers, 4, 6, 5);
        });
    });

    describe('clear', () => {
        it('should empty the collection and return this', () => {
            numbers.push(5).push(-7);
            expect(numbers.clear()).toBe(numbers);
            expect(numbers.size).toBe(0);
            expectStats(numbers, 0, 0, 0);
        });

        it('should reset an average already computed', () => {
            numbers.push(4).push(6);
            expect(numbers.average).toBe(5);
            numbers.clear();
            expect(numbers.average).toBe(0);
        });

        it('should ignore the cleared values on next pushes', () => {
            numbers.push(100).push(-100);
            numbers.clear();
            numbers.push(4).push(6);
            expectStats(numbers, 4, 6, 5);
        });

        it('should keep the capacity', () => {
            numbers = new Numbers(2);
            numbers.push(1).clear();
            expect(numbers.capacity).toBe(2);
            numbers.push(1).push(2).push(3);
            expect([...numbers]).toEqual([2, 3]);
        });
    });

    describe('average', () => {
        it('should be updated after each change', () => {
            numbers.push(2);
            expect(numbers.average).toBe(2);
            expect(numbers.average).toBe(2);
            numbers.push(4);
            expect(numbers.average).toBe(3);
            numbers.pop();
            expect(numbers.average).toBe(4);
            numbers.pop();
            expect(numbers.average).toBe(0);
        });

        it('should not drift when the collection becomes empty', () => {
            // 0.1 + 0.2 - 0.1 - 0.2 is not 0 in floating point arithmetic
            numbers.push(0.1).push(0.2);
            numbers.pop();
            numbers.pop();
            numbers.push(1);
            expect(numbers.average).toBe(1);
        });
    });

    describe('NaN value', () => {
        it('should throw when NaN is pushed', () => {
            expect(() => numbers.push(NaN)).toThrow('NaN value cannot be pushed');
            expect(() => numbers.push(0 / 0)).toThrow(Error);
        });

        it('should stay empty when NaN is the first value pushed', () => {
            expect(() => numbers.push(NaN)).toThrow();
            expect(numbers.size).toBe(0);
            expectStats(numbers, 0, 0, 0);

            numbers.push(4).push(6);
            expectStats(numbers, 4, 6, 5);
        });

        it('should keep values and computed values unchanged', () => {
            numbers.push(4).push(6);
            expect(numbers.average).toBe(5);
            expect(() => numbers.push(NaN)).toThrow();
            expect([...numbers]).toEqual([4, 6]);
            expectStats(numbers, 4, 6, 5);
        });

        it('should not remove the oldest value when capacity is reached', () => {
            numbers = new Numbers(2);
            numbers.push(4).push(6);
            expect(() => numbers.push(NaN)).toThrow();
            expect([...numbers]).toEqual([4, 6]);
            expectStats(numbers, 4, 6, 5);
        });
    });

    describe('infinite values', () => {
        it('should handle infinite values while they are in the collection', () => {
            numbers.push(Infinity).push(4).push(-Infinity).push(6);
            expect(numbers.minimum).toBe(-Infinity);
            expect(numbers.maximum).toBe(Infinity);

            numbers.pop();
            expect(numbers.maximum).toBe(6);
            expect(numbers.average).toBe(-Infinity);

            numbers.pop();
            numbers.pop();
            expectStats(numbers, 6, 6, 6);
        });

        it('should handle an infinite value as the only value', () => {
            numbers.push(Infinity);
            expectStats(numbers, Infinity, Infinity, Infinity);

            numbers.clear().push(-Infinity);
            expectStats(numbers, -Infinity, -Infinity, -Infinity);
        });

        it('should recover from a sum overflow', () => {
            numbers.push(Number.MAX_VALUE).push(Number.MAX_VALUE).push(2);
            expect(numbers.average).toBe(Infinity);
            numbers.pop();
            numbers.pop();
            expectStats(numbers, 2, 2, 2);
        });
    });

    describe('queue', () => {
        it('should be iterable in the push order', () => {
            numbers.push(3).push(1).push(2);
            expect([...numbers]).toEqual([3, 1, 2]);
        });

        it('should give front and back values', () => {
            expect(numbers.front).toBeUndefined();
            expect(numbers.back).toBeUndefined();
            numbers.push(3).push(1).push(2);
            expect(numbers.front).toBe(3);
            expect(numbers.back).toBe(2);
        });
    });
});
