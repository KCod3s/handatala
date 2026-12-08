USE handatala;

ALTER TABLE orders
  MODIFY payment_status ENUM('Pending', 'Paid', 'Partially Refunded', 'Failed', 'Refunded')
    DEFAULT 'Pending';

ALTER TABLE payments
  MODIFY status ENUM('Pending', 'Success', 'Partially Refunded', 'Failed', 'Refunded')
    DEFAULT 'Pending';

ALTER TABLE order_refunds
  ADD COLUMN stall_id INT NULL AFTER order_id,
  ADD INDEX idx_order_refund_stall (order_id, stall_id, refund_attempt_id),
  ADD CONSTRAINT fk_order_refunds_stall
    FOREIGN KEY (stall_id) REFERENCES stalls(stall_id);
