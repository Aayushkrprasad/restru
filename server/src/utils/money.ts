export interface LineItemInput {
  pricePaise: number;
  qty: number;
}

export interface TaxConfig {
  cgstPercent: number;
  sgstPercent: number;
  serviceChargePercent: number;
}

export interface PricingBreakdown {
  subtotalPaise: number;
  discountPaise: number;
  taxableAmountPaise: number;
  cgstPercent: number;
  cgstPaise: number;
  sgstPercent: number;
  sgstPaise: number;
  serviceChargePercent: number;
  serviceChargePaise: number;
  totalPaise: number;
}

export function calculateBillTotals(
  items: LineItemInput[],
  taxConfig: TaxConfig,
  discountPaise = 0,
): PricingBreakdown {
  const subtotalPaise = items.reduce((sum, item) => {
    const lineTotal = Math.round(item.pricePaise) * Math.round(item.qty);
    return sum + lineTotal;
  }, 0);

  const safeDiscount = Math.max(0, Math.min(Math.round(discountPaise), subtotalPaise));
  const taxableAmountPaise = subtotalPaise - safeDiscount;

  const cgstPaise = Math.round((taxableAmountPaise * taxConfig.cgstPercent) / 100);
  const sgstPaise = Math.round((taxableAmountPaise * taxConfig.sgstPercent) / 100);
  const serviceChargePaise = Math.round(
    (taxableAmountPaise * taxConfig.serviceChargePercent) / 100,
  );

  const totalPaise = taxableAmountPaise + cgstPaise + sgstPaise + serviceChargePaise;

  return {
    subtotalPaise,
    discountPaise: safeDiscount,
    taxableAmountPaise,
    cgstPercent: taxConfig.cgstPercent,
    cgstPaise,
    sgstPercent: taxConfig.sgstPercent,
    sgstPaise,
    serviceChargePercent: taxConfig.serviceChargePercent,
    serviceChargePaise,
    totalPaise,
  };
}

export function formatPaiseToINR(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}
