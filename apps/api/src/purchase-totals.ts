export function purchaseTotals(
  paid: number,
  voucher?: { amount: number; percent?: number },
) {
  const amount = voucher?.percent
    ? Math.round((paid / (1 - voucher.percent / 100)) * 100) / 100
    : Math.round((paid + (voucher?.amount || 0)) * 100) / 100;
  return { paid, amount, discount: Math.round((amount - paid) * 100) / 100 };
}

export function defaultPointOfSale(points: string[], selected?: string) {
  if (selected && points.includes(selected)) return selected;
  return points.includes("0005") ? "0005" : points[0];
}
