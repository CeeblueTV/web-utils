/**
 * Copyright 2024 Ceeblue B.V.
 * This file is part of https://github.com/CeeblueTV/web-utils which is released under GNU Affero General Public License.
 * See file LICENSE or go to https://spdx.org/licenses/AGPL-3.0-or-later.html for full license details.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Queue } from './Queue';

describe('Queue', () => {
    let queue: Queue<string>;

    beforeEach(() => {
        queue = new Queue();
    });

    describe('constructor', () => {
        it('should be empty and unlimited by default', () => {
            expect(queue.size).toBe(0);
            expect(queue.capacity).toBeUndefined();
            expect(queue.front).toBeUndefined();
            expect(queue.back).toBeUndefined();
        });

        it('should use the capacity provided', () => {
            expect(new Queue(2).capacity).toBe(2);
        });

        it('should throw with a negative or NaN capacity', () => {
            expect(() => new Queue(-1)).toThrow('capacity cannot be negative or NaN');
            expect(() => new Queue(NaN)).toThrow('capacity cannot be negative or NaN');
        });

        it('should not call a capacity setter overridden by a subclass', () => {
            // such a setter would run before the subclass is initialized
            let calls = 0;
            class Sub extends Queue<string> {
                get capacity(): number | undefined {
                    return super.capacity;
                }
                set capacity(value: number | undefined) {
                    ++calls;
                    super.capacity = value;
                }
            }
            const sub = new Sub(2);
            expect(calls).toBe(0);
            expect(sub.capacity).toBe(2);
            sub.push('a').push('b').push('c');
            expect([...sub]).toEqual(['b', 'c']);

            sub.capacity = 1;
            expect(calls).toBe(1);
            expect([...sub]).toEqual(['c']);
        });
    });

    describe('push', () => {
        it('should return this to chain the calls', () => {
            expect(queue.push('a')).toBe(queue);
        });

        it('should store every element without capacity', () => {
            for (let i = 0; i < 1000; ++i) {
                queue.push(String(i));
            }
            expect(queue.size).toBe(1000);
            expect(queue.front).toBe('0');
            expect(queue.back).toBe('999');
        });

        it('should remove the first element when capacity is exceeded', () => {
            const numbers = new Queue<number>(2);
            numbers.push(1);
            expect([...numbers]).toEqual([1]);
            numbers.push(2);
            expect([...numbers]).toEqual([1, 2]);
            numbers.push(3);
            expect([...numbers]).toEqual([2, 3]);
        });

        it('should stay empty with a capacity of 0', () => {
            queue = new Queue(0);
            queue.push('a').push('b');
            expect(queue.size).toBe(0);
        });

        it('should store undefined and null elements', () => {
            const nullables = new Queue<number | undefined | null>(3);
            nullables.push(undefined).push(null).push(1);
            expect(nullables.size).toBe(3);
            expect(nullables.front).toBeUndefined();
            expect(nullables.back).toBe(1);

            expect(nullables.pop()).toBeUndefined();
            expect(nullables.size).toBe(2);
            expect(nullables.pop()).toBeNull();
            expect(nullables.size).toBe(1);
        });
    });

    describe('pop', () => {
        it('should remove and return the first element', () => {
            queue.push('a').push('b');
            expect(queue.pop()).toBe('a');
            expect([...queue]).toEqual(['b']);
            expect(queue.pop()).toBe('b');
            expect(queue.size).toBe(0);
        });

        it('should return undefined when the queue is empty', () => {
            expect(queue.pop()).toBeUndefined();
        });
    });

    describe('front and back', () => {
        it('should return first and last elements without removing them', () => {
            queue.push('a').push('b').push('c');
            expect(queue.front).toBe('a');
            expect(queue.back).toBe('c');
            expect(queue.size).toBe(3);
        });

        it('should return the same element when there is only one', () => {
            queue.push('a');
            expect(queue.front).toBe('a');
            expect(queue.back).toBe('a');
        });
    });

    describe('capacity', () => {
        it('should remove the first elements when capacity is reduced', () => {
            queue.push('a').push('b').push('c');
            queue.capacity = 2;
            expect(queue.capacity).toBe(2);
            expect([...queue]).toEqual(['b', 'c']);

            queue.push('d');
            expect([...queue]).toEqual(['c', 'd']);
        });

        it('should remove with _remove only when capacity is reduced', () => {
            // a subclass knows these removals by overriding _remove, like Numbers does
            const removed = new Array<number[]>();
            class Tracked extends Queue<string> {
                protected _remove(index: number, count: number) {
                    removed.push([index, count]);
                    super._remove(index, count);
                }
            }
            const tracked = new Tracked();
            tracked.push('a').push('b').push('c');
            tracked.capacity = 3;
            tracked.capacity = undefined;
            expect(removed).toEqual([]);
            tracked.capacity = 1;
            expect(removed).toEqual([[0, 2]]);
            expect([...tracked]).toEqual(['c']);
        });

        it('should keep the elements when capacity is increased', () => {
            queue = new Queue(1);
            queue.push('a');
            queue.capacity = 2;
            queue.push('b');
            expect([...queue]).toEqual(['a', 'b']);
        });

        it('should become unlimited when capacity is set to undefined', () => {
            queue = new Queue(1);
            queue.capacity = undefined;
            queue.push('a').push('b').push('c');
            expect(queue.capacity).toBeUndefined();
            expect([...queue]).toEqual(['a', 'b', 'c']);
        });

        it('should throw and stay unchanged with a negative or NaN capacity', () => {
            queue = new Queue(2);
            queue.push('a').push('b');
            expect(() => (queue.capacity = -1)).toThrow('capacity cannot be negative or NaN');
            expect(() => (queue.capacity = NaN)).toThrow('capacity cannot be negative or NaN');
            expect(queue.capacity).toBe(2);
            expect([...queue]).toEqual(['a', 'b']);
        });
    });

    describe('clear', () => {
        it('should remove all the elements and return this', () => {
            queue.push('a').push('b');
            expect(queue.clear()).toBe(queue);
            expect(queue.size).toBe(0);
            expect(queue.front).toBeUndefined();
        });

        it('should keep the capacity', () => {
            queue = new Queue(1);
            queue.push('a').clear();
            expect(queue.capacity).toBe(1);
        });

        it('should allow to push elements again', () => {
            queue.push('a').push('b').clear();
            queue.push('c').push('d');
            expect(queue.size).toBe(2);
            expect(queue.front).toBe('c');
            expect(queue.back).toBe('d');
        });
    });

    describe('iteration', () => {
        it('should iterate on nothing when the queue is empty', () => {
            expect([...queue]).toEqual([]);
        });

        it('should iterate from the first to the last element', () => {
            queue.push('a').push('b').push('c');
            const values: string[] = [];
            for (const value of queue) {
                values.push(value);
            }
            expect(values).toEqual(['a', 'b', 'c']);
        });
    });
});
