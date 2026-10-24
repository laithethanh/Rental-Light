-- =====================================================================
-- TRIGGER: deposit_refund_transfers — ràng buộc tổng hoàn cọc và đồng bộ refundAmount
-- =====================================================================
DELIMITER $$
CREATE TRIGGER trg_deposit_refund_before_insert BEFORE INSERT ON deposit_refund_transfers
FOR EACH ROW BEGIN
  DECLARE v_total DECIMAL(15,2);
  DECLARE v_forfeited DECIMAL(15,2);
  DECLARE v_deposit_amount DECIMAL(15,2);
  SELECT IFNULL(SUM(CASE WHEN status IN ('pending','success') THEN amount ELSE 0 END), 0)
    INTO v_total FROM deposit_refund_transfers WHERE depositId = NEW.depositId AND id <> NEW.id;
  SELECT amount, forfeitedAmount INTO v_deposit_amount, v_forfeited FROM deposits WHERE id = NEW.depositId;
  IF NEW.status IN ('pending','success') AND (COALESCE(v_total,0) + NEW.amount + COALESCE(v_forfeited,0) > v_deposit_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng hoàn cọc + bị giữ vượt quá số tiền cọc';
  END IF;
END$$

CREATE TRIGGER trg_deposit_refund_before_update BEFORE UPDATE ON deposit_refund_transfers
FOR EACH ROW BEGIN
  DECLARE v_total DECIMAL(15,2);
  DECLARE v_forfeited DECIMAL(15,2);
  DECLARE v_deposit_amount DECIMAL(15,2);
  SELECT IFNULL(SUM(CASE WHEN status IN ('pending','success') THEN amount ELSE 0 END), 0)
    INTO v_total FROM deposit_refund_transfers WHERE depositId = NEW.depositId AND id <> NEW.id;
  SELECT amount, forfeitedAmount INTO v_deposit_amount, v_forfeited FROM deposits WHERE id = NEW.depositId;
  IF NEW.status IN ('pending','success') AND (COALESCE(v_total,0) + NEW.amount + COALESCE(v_forfeited,0) > v_deposit_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng hoàn cọc + bị giữ vượt quá số tiền cọc';
  END IF;
END$$

CREATE TRIGGER trg_deposit_refund_after_insert AFTER INSERT ON deposit_refund_transfers
FOR EACH ROW BEGIN
  UPDATE deposits d
    SET d.refundAmount = (SELECT IFNULL(SUM(amount),0) FROM deposit_refund_transfers WHERE depositId = NEW.depositId AND status = 'success'),
        d.updatedAt = CURRENT_TIMESTAMP
    WHERE d.id = NEW.depositId;
END$$

CREATE TRIGGER trg_deposit_refund_after_update AFTER UPDATE ON deposit_refund_transfers
FOR EACH ROW BEGIN
  UPDATE deposits d
    SET d.refundAmount = (SELECT IFNULL(SUM(amount),0) FROM deposit_refund_transfers WHERE depositId = NEW.depositId AND status = 'success'),
        d.updatedAt = CURRENT_TIMESTAMP
    WHERE d.id = NEW.depositId;
END$$
DELIMITER ;

-- =====================================================================
-- TRIGGER: payout_refund_recoveries — ràng buộc tổng thu hồi
-- =====================================================================
DELIMITER $$
CREATE TRIGGER trg_payout_recovery_before_insert BEFORE INSERT ON payout_refund_recoveries
FOR EACH ROW BEGIN
  DECLARE v_total DECIMAL(15,2);
  DECLARE v_item_amount DECIMAL(15,2);
  DECLARE v_refund_amount DECIMAL(15,2);
  SELECT IFNULL(SUM(CASE WHEN status NOT IN ('failed','canceled') THEN amount ELSE 0 END), 0)
    INTO v_total FROM payout_refund_recoveries WHERE payoutItemId = NEW.payoutItemId AND id <> NEW.id;
  SELECT amount INTO v_item_amount FROM payout_items WHERE id = NEW.payoutItemId;
  IF NEW.status NOT IN ('failed','canceled') AND (COALESCE(v_total,0) + NEW.amount > v_item_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng thu hồi vượt quá số tiền payout_item';
  END IF;
  SELECT IFNULL(SUM(CASE WHEN status NOT IN ('failed','canceled') THEN amount ELSE 0 END), 0)
    INTO v_total FROM payout_refund_recoveries WHERE refundId = NEW.refundId AND id <> NEW.id;
  SELECT amount INTO v_refund_amount FROM payment_refunds WHERE id = NEW.refundId;
  IF NEW.status NOT IN ('failed','canceled') AND (COALESCE(v_total,0) + NEW.amount > v_refund_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng thu hồi vượt quá số tiền hoàn tiền';
  END IF;
END$$

CREATE TRIGGER trg_payout_recovery_before_update BEFORE UPDATE ON payout_refund_recoveries
FOR EACH ROW BEGIN
  DECLARE v_total DECIMAL(15,2);
  DECLARE v_item_amount DECIMAL(15,2);
  DECLARE v_refund_amount DECIMAL(15,2);
  SELECT IFNULL(SUM(CASE WHEN status NOT IN ('failed','canceled') THEN amount ELSE 0 END), 0)
    INTO v_total FROM payout_refund_recoveries WHERE payoutItemId = NEW.payoutItemId AND id <> NEW.id;
  SELECT amount INTO v_item_amount FROM payout_items WHERE id = NEW.payoutItemId;
  IF NEW.status NOT IN ('failed','canceled') AND (COALESCE(v_total,0) + NEW.amount > v_item_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng thu hồi vượt quá số tiền payout_item';
  END IF;
  SELECT IFNULL(SUM(CASE WHEN status NOT IN ('failed','canceled') THEN amount ELSE 0 END), 0)
    INTO v_total FROM payout_refund_recoveries WHERE refundId = NEW.refundId AND id <> NEW.id;
  SELECT amount INTO v_refund_amount FROM payment_refunds WHERE id = NEW.refundId;
  IF NEW.status NOT IN ('failed','canceled') AND (COALESCE(v_total,0) + NEW.amount > v_refund_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng thu hồi vượt quá số tiền hoàn tiền';
  END IF;
END$$
DELIMITER ;