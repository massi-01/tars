const DISCOUNTS = { WELCOME: 0.1, VIP: 0.2 };

function applyDiscount(total, code) {
	const rate = DISCOUNTS[code] || 0;
	return total * (1 - rate);
}

module.exports = { applyDiscount };
