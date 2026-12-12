-- =====================================================================
-- TRIGGER: deposit_refund_transfers â€” rÃ ng buá»™c tá»•ng hoÃ n cá»c vÃ  Ä‘á»“ng bá»™ refundAmount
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
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tá»•ng hoÃ n cá»c + bá»‹ giá»¯ vÆ°á»£t quÃ¡ sá»‘ tiá»n cá»c';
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
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tá»•ng hoÃ n cá»c + bá»‹ giá»¯ vÆ°á»£t quÃ¡ sá»‘ tiá»n cá»c';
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
