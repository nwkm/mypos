use crate::domain::discount::Discount;
use crate::domain::money::{Money, TaxRateBps};

/// Result of pricing a single sale line: gross → discount → net → tax → total.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct LinePricing {
    pub gross: Money,
    pub discount: Money,
    pub net: Money,
    pub tax: Money,
    pub total: Money,
}

/// Prices a line: `qty * unit_price`, minus an optional discount, tax computed
/// on the discounted (net) amount, rounded once per component.
pub fn price_line(
    qty: i32,
    unit_price: Money,
    discount: Option<Discount>,
    tax_rate: TaxRateBps,
) -> LinePricing {
    let gross = Money::cents(unit_price.as_cents() * qty as i64);
    let discount_amount = discount.map(|d| d.apply(gross)).unwrap_or(Money::ZERO);
    let net = gross - discount_amount;
    let tax = tax_rate.apply(net);
    let total = net + tax;

    LinePricing {
        gross,
        discount: discount_amount,
        net,
        tax,
        total,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prices_line_with_no_discount() {
        let p = price_line(3, Money::cents(500), None, TaxRateBps(825));
        assert_eq!(p.gross, Money::cents(1500));
        assert_eq!(p.discount, Money::ZERO);
        assert_eq!(p.net, Money::cents(1500));
        assert_eq!(p.tax, Money::cents(124)); // 8.25% of 1500 = 123.75 -> 124
        assert_eq!(p.total, Money::cents(1624));
    }

    #[test]
    fn prices_line_with_percentage_discount_then_tax_on_net() {
        let p = price_line(
            2,
            Money::cents(1000),
            Some(Discount::Percentage(1000)), // 10% off
            TaxRateBps(1000),                 // 10% tax
        );
        assert_eq!(p.gross, Money::cents(2000));
        assert_eq!(p.discount, Money::cents(200));
        assert_eq!(p.net, Money::cents(1800));
        assert_eq!(p.tax, Money::cents(180));
        assert_eq!(p.total, Money::cents(1980));
    }

    #[test]
    fn prices_line_with_fixed_discount_clamped_to_gross() {
        let p = price_line(
            1,
            Money::cents(300),
            Some(Discount::Fixed(Money::cents(1000))),
            TaxRateBps(0),
        );
        assert_eq!(p.discount, Money::cents(300));
        assert_eq!(p.net, Money::ZERO);
        assert_eq!(p.total, Money::ZERO);
    }
}
