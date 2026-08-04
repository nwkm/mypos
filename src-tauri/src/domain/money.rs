use std::fmt;
use std::ops::{Add, Sub};

/// An exact monetary amount, stored as integer minor units (cents).
/// Never represent money as a float anywhere in the system.
#[derive(
    Debug,
    Clone,
    Copy,
    PartialEq,
    Eq,
    PartialOrd,
    Ord,
    serde::Serialize,
    serde::Deserialize,
    specta::Type,
)]
#[serde(transparent)]
pub struct Money(pub i64);

impl Money {
    pub const ZERO: Money = Money(0);

    pub fn cents(cents: i64) -> Self {
        Money(cents)
    }

    pub fn as_cents(self) -> i64 {
        self.0
    }
}

impl Add for Money {
    type Output = Money;
    fn add(self, rhs: Self) -> Self::Output {
        Money(self.0 + rhs.0)
    }
}

impl Sub for Money {
    type Output = Money;
    fn sub(self, rhs: Self) -> Self::Output {
        Money(self.0 - rhs.0)
    }
}

impl fmt::Display for Money {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let sign = if self.0 < 0 { "-" } else { "" };
        let cents = self.0.unsigned_abs();
        write!(f, "{sign}${}.{:02}", cents / 100, cents % 100)
    }
}

/// A tax rate expressed in basis points (1/100th of a percent), e.g. 825 = 8.25%.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct TaxRateBps(pub i32);

impl TaxRateBps {
    /// Computes tax owed on `amount`, rounding half-up to the nearest cent.
    pub fn apply(self, amount: Money) -> Money {
        let numerator = amount.as_cents() as i128 * self.0 as i128;
        let (quotient, remainder) = (numerator / 10_000, numerator % 10_000);
        let rounded = if remainder.abs() * 2 >= 10_000 {
            quotient + numerator.signum()
        } else {
            quotient
        };
        Money(rounded as i64)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_and_subtracts_cents() {
        assert_eq!(Money::cents(150) + Money::cents(250), Money::cents(400));
        assert_eq!(Money::cents(400) - Money::cents(150), Money::cents(250));
    }

    #[test]
    fn applies_tax_rate_with_half_up_rounding() {
        // 8.25% of $10.00 = $0.825 -> rounds to $0.83
        let tax = TaxRateBps(825).apply(Money::cents(1000));
        assert_eq!(tax, Money::cents(83));
    }

    #[test]
    fn zero_rate_yields_zero_tax() {
        let tax = TaxRateBps(0).apply(Money::cents(1234));
        assert_eq!(tax, Money::ZERO);
    }

    #[test]
    fn rounds_down_when_remainder_below_half() {
        // 1% of $1.49 = $0.0149 -> rounds to $0.01
        let tax = TaxRateBps(100).apply(Money::cents(149));
        assert_eq!(tax, Money::cents(1));
    }
}
