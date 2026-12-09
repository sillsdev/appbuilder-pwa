if (typeof Array.prototype.toSorted !== 'function') {
    Object.defineProperty(Array.prototype, 'toSorted', {
        configurable: true,
        writable: true,
        enumerable: false,
        value: function (compareFn) {
            if (compareFn !== undefined && typeof compareFn !== 'function') {
                throw new TypeError(`Array.prototype.toSorted: ${compareFn} is not a function`);
            }
            return this.slice().sort(compareFn);
        }
    });
}
