/**
 * Copyright 2024 Ceeblue B.V.
 * This file is part of https://github.com/CeeblueTV/web-utils which is released under GNU Affero General Public License.
 * See file LICENSE or go to https://spdx.org/licenses/AGPL-3.0-or-later.html for full license details.
 */

/**
 * Check a capacity
 * @returns the capacity checked
 * @throws Error if capacity is negative or NaN
 */
function checkCapacity(capacity?: number): number | undefined {
    // !(capacity >= 0) rather than capacity < 0 to reject NaN too
    if (capacity != null && !(capacity >= 0)) {
        throw Error('capacity cannot be negative or NaN');
    }
    return capacity;
}

/**
 * Queue typed similar to a {@link https://en.cppreference.com/w/cpp/container/queue | std::queue<Type>} with possibility to limit the capacity like a FIFO
 * @example
 * const queue = new Queue<number>(2);
 * queue.push(1); // [1]
 * queue.push(2); // [1,2]
 * queue.push(3); // [2,3] 1 has been removed to respect 2 capacity
 */
export class Queue<Type> {
    /**
     * Number of element in the queue
     */
    get size(): number {
        return this._queue.length;
    }

    /**
     * Maximum capacity for the queue, if not set queue has unlimited capacity
     */
    get capacity(): number | undefined {
        return this._capacity;
    }

    /**
     * Set a maximum capacity for the queue,
     * if you push new value exceding this capacity the firsts are removed (FIFO)
     * if set to undefined the queue is unlimited
     * @throws Error if value is negative or NaN
     */
    set capacity(value: number | undefined) {
        this._capacity = checkCapacity(value);
        if (value != null && this._queue.length > value) {
            this._remove(0, this._queue.length - value);
        }
    }

    /**
     * The front element
     */
    get front(): Type {
        return this._queue[0];
    }

    /**
     * The back element
     */
    get back(): Type {
        return this._queue[this._queue.length - 1];
    }

    /**
     * Iterator though queue's elements
     */
    [Symbol.iterator](): IterableIterator<Type> {
        return this._queue[Symbol.iterator]();
    }

    private _capacity?: number;
    private _queue: Array<Type>;
    /**
     * Instanciate a new queue object with the type passed as template
     * @param capacity if set it limits the size of the queue, any exceding element pops the first element pushed (FIFO)
     * @throws Error if capacity is negative or NaN
     */
    constructor(capacity?: number) {
        this._queue = new Array<Type>();
        // No capacity setter here: overridden by a subclass, it would run before this subclass is initialized
        this._capacity = checkCapacity(capacity);
    }

    /**
     * Remove elements without any call to {@link pop}, to override if the subclass has to know these removals.
     * Called today only to remove the first elements exceeding a capacity reduced
     * @param index index of the first element to remove
     * @param count number of elements to remove, always positive
     */
    protected _remove(index: number, count: number) {
        this._queue.splice(index, count);
    }

    /**
     * Push a new element in the queue
     * @param value value of the element
     * @returns this
     */
    push(value: Type): Queue<Type> {
        // push always, a queue without capacity is unlimited
        if (this._queue.push(value) > (this._capacity ?? Infinity)) {
            this.pop();
        }
        return this;
    }

    /**
     * Pop the first element from the queue
     * @returns The first element removed
     */
    pop(): Type | undefined {
        return this._queue.shift();
    }

    /**
     * Clear all the elements, queue becomes empty
     * @returns this
     */
    clear(): Queue<Type> {
        this._queue.length = 0;
        return this;
    }
}
