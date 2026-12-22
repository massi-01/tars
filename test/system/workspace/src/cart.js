const { applyDiscount } = require('./prices');

function cartTotal(items) {
	let total = 0;
	for (const item of items) {
		total += item.price * item.quantity;
	}
	return total;
}

function checkout(items, code) {
	const total = cartTotal(items);
	return applyDiscount(total, code);
}

module.exports = { cartTotal, checkout };
