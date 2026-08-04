use crate::domain::money::Money;

/// One tendered payment offered against a sale total.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct Tender {
    pub method: String, // "cash" | "card_manual"
    pub amount: Money,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum TenderError {
    #[error("tendered {tendered} does not cover total {total}")]
    Insufficient { tendered: Money, total: Money },
    #[error("change of {0} is owed but no cash tender was provided to make change from")]
    NoCashForChange(Money),
}

/// Validates that `payments` cover `total` and computes change owed.
/// Change can only be made from a cash tender — a card-only overpayment is
/// rejected rather than silently swallowed.
pub fn settle_tender(payments: &[Tender], total: Money) -> Result<Money, TenderError> {
    let tendered = payments.iter().fold(Money::ZERO, |acc, p| acc + p.amount);

    if tendered.as_cents() < total.as_cents() {
        return Err(TenderError::Insufficient { tendered, total });
    }

    let change_due = tendered - total;
    if change_due.as_cents() > 0 {
        let has_cash = payments.iter().any(|p| p.method == "cash");
        if !has_cash {
            return Err(TenderError::NoCashForChange(change_due));
        }
    }

    Ok(change_due)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tender(method: &str, cents: i64) -> Tender {
        Tender {
            method: method.to_string(),
            amount: Money::cents(cents),
        }
    }

    #[test]
    fn exact_cash_tender_has_no_change() {
        let change = settle_tender(&[tender("cash", 1000)], Money::cents(1000)).unwrap();
        assert_eq!(change, Money::ZERO);
    }

    #[test]
    fn cash_overpayment_returns_change() {
        let change = settle_tender(&[tender("cash", 2000)], Money::cents(1624)).unwrap();
        assert_eq!(change, Money::cents(376));
    }

    #[test]
    fn split_tender_sums_across_methods() {
        let change = settle_tender(
            &[tender("card_manual", 500), tender("cash", 500)],
            Money::cents(1000),
        )
        .unwrap();
        assert_eq!(change, Money::ZERO);
    }

    #[test]
    fn insufficient_tender_is_rejected() {
        let err = settle_tender(&[tender("cash", 500)], Money::cents(1000)).unwrap_err();
        assert_eq!(
            err,
            TenderError::Insufficient {
                tendered: Money::cents(500),
                total: Money::cents(1000)
            }
        );
    }

    #[test]
    fn card_only_overpayment_is_rejected_without_cash_to_make_change() {
        let err = settle_tender(&[tender("card_manual", 1500)], Money::cents(1000)).unwrap_err();
        assert_eq!(err, TenderError::NoCashForChange(Money::cents(500)));
    }
}
