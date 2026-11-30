/**
 * Copyright 2024 Ceeblue B.V.
 * This file is part of https://github.com/CeeblueTV/web-utils which is released under GNU Affero General Public License.
 * See file LICENSE or go to https://spdx.org/licenses/AGPL-3.0-or-later.html for full license details.
 */

import { Queue } from './Queue';

/**
 * A collection of number Queue<number> with the following efficient mathematic computation:
 * - minimum value in the collection
 * - maximum value in the collection
 * - average value of the collection
 */
export class Numbers extends Queue<number> {
    /**
     * minimum value in the collection, or 0 if collection is empty
     */
    get minimum(): number {
        return this._min <= this._max ? this._min : 0;
    }

    /**
     * maximum value in the collection, or 0 if collection is empty
     */
    get maximum(): number {
        return this._max >= this._min ? this._max : 0;
    }

    /**
     * average value of the collection, or 0 if collection is empty
     */
    get average(): number {
        if (this._average == null) {
            this._average = this.size ? this._sum / this.size : 0;
        }
        return this._average;
    }

    /**
     * Maximum capacity for the collection, if not set collection has unlimited capacity
     */
    get capacity(): number | undefined {
        return super.capacity;
    }

    /**
     * Set a maximum capacity for the collection,
     * if you push new value exceding this capacity the firsts are removed (FIFO)
     * if set to undefined the collection is unlimited
     */
    set capacity(value: number | undefined) {
        const size = this.size;
        super.capacity = value;
        if (this.size !== size) {
            // values have been removed without any call to pop
            this._compute();
        }
    }

    private _average?: number;
    private _sum: number = 0;
    // Start from the opposite infinite to get the first value pushed always assigned to both,
    // with no need to check if the collection is empty.
    // While the collection is empty they stay crossed: _min > _max
    private _min: number = Infinity;
    private _max: number = -Infinity;

    /**
     * Instantiate the collection of the number
     * @param capacity if set it limits the number of values stored, any exceding number pops the first number pushed (FIFO)
     */
    constructor(capacity?: number) {
        super(capacity);
    }

    /**
     * Push a value to the back to the collection
     * @param value number to add
     * @returns this
     * @throws Error if value is NaN
     */
    push(value: number): Numbers {
        if (isNaN(value)) {
            throw Error('NaN value cannot be pushed');
        }
        this._updateMinMax(value);
        this._average = undefined;
        this._sum += value;
        // can call pop if capacity is exceeded
        super.push(value);
        return this;
    }

    /**
     * Pop the front number from the collection
     * @returns the front number removed
     */
    pop(): number | undefined {
        if (!this.size) {
            return;
        }
        const front = super.pop() as number;
        this._average = undefined;
        this._sum -= front;
        // The sum is not finite when an infinite value is or was in the collection, or after an overflow:
        // it can't be fixed by a subtraction and has to be computed again
        if (front === this._max || front === this._min || !Number.isFinite(this._sum)) {
            this._compute();
        }
        return front;
    }

    /**
     * Clear all the numbers, collection becomes empty
     * @returns this
     */
    clear() {
        super.clear();
        this._compute();
        return this;
    }

    /**
     * Compute again sum, minimum and maximum from the values of the collection
     */
    private _compute() {
        this._average = undefined;
        this._sum = 0;
        this._min = Infinity;
        this._max = -Infinity;
        // no Math.min(...this) or Math.max(...this) here, it overflows the stack with a large collection
        for (const value of this) {
            this._sum += value;
            this._updateMinMax(value);
        }
    }

    private _updateMinMax(value: number) {
        // No else here, the first value is both minimum and maximum
        if (value > this._max) {
            this._max = value;
        }
        if (value < this._min) {
            this._min = value;
        }
    }
}
