use crate::domain::money::Money;

/// A discount applied to a line or a sale, expressed either as a percentage
/// (basis points, e.g. 1000 = 10%) or a fixed amount off.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
#[serde(tag = "kind", content = "value")]
pub enum Discount {
    Percentage(i32),
    Fixed(Money),
}

impl Discount {
    /// Computes the discount amount owed on `amount`, clamped so it never
    /// exceeds `amount` (a discount can't make a line negative).
    pub fn apply(self, amount: Money) -> Money {
        let raw = match self {
            Discount::Percentage(bps) => {
                let numerator = amount.as_cents() as i128 * bps as i128;
                let (quotient, remainder) = (numerator / 10_000, numerator % 10_000);
                let rounded = if remainder.abs() * 2 >= 10_000 {
                    quotient + numerator.signum()
                } else {
                    quotient
                };
                Money::cents(rounded as i64)
            }
            Discount::Fixed(amount_off) => amount_off,
        };
        if raw.as_cents() > amount.as_cents() {
            amount
        } else if raw.as_cents() < 0 {
            Money::ZERO
        } else {
            raw
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn percentage_discount_rounds_half_up() {
        // 10% of $9.99 = $0.999 -> rounds to $1.00
        let d = Discount::Percentage(1000).apply(Money::cents(999));
        assert_eq!(d, Money::cents(100));
    }

    #[test]
    fn fixed_discount_passes_through() {
        let d = Discount::Fixed(Money::cents(500)).apply(Money::cents(2000));
        assert_eq!(d, Money::cents(500));
    }

    #[test]
    fn discount_never_exceeds_amount() {
        let d = Discount::Fixed(Money::cents(5000)).apply(Money::cents(2000));
        assert_eq!(d, Money::cents(2000));
    }
}
