USE handatala;

ALTER TABLE orders
  MODIFY payment_status ENUM('Pending', 'Paid', 'Failed', 'Refunded') DEFAULT 'Pending';

ALTER TABLE payments
  ADD COLUMN provider_payment_id VARCHAR(120) NULL,
  ADD INDEX idx_payments_provider_payment (provider_payment_id);

CREATE TABLE order_refunds (
  refund_attempt_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id          VARCHAR(50) NOT NULL,
  request_key       VARCHAR(120) NOT NULL UNIQUE,
  xendit_refund_id  VARCHAR(120) NULL UNIQUE,
  xendit_payment_id VARCHAR(120) NULL,
  amount            DECIMAL(10,2) NOT NULL,
  status            ENUM('Pending', 'Succeeded', 'Failed', 'Review') NOT NULL DEFAULT 'Pending',
  cancellation_reason VARCHAR(255) NOT NULL,
  error_message     VARCHAR(255) NULL,
  requested_by      INT NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_order_refund_latest (order_id, refund_attempt_id),
  INDEX idx_order_refund_payment_status (xendit_payment_id, status),
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (requested_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;
