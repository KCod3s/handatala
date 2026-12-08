USE handatala;

CREATE TABLE simulated_settlement_batches (
  batch_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  created_by INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE simulated_settlement_entries (
  ledger_entry_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  entry_key VARCHAR(190) NOT NULL UNIQUE,
  order_id VARCHAR(50) NOT NULL,
  stall_id INT NOT NULL,
  entry_type ENUM('Sale', 'Refund') NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  batch_id BIGINT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sim_settlement_pending (batch_id, stall_id),
  INDEX idx_sim_settlement_order (order_id, stall_id),
  FOREIGN KEY (order_id) REFERENCES orders(order_id),
  FOREIGN KEY (stall_id) REFERENCES stalls(stall_id),
  FOREIGN KEY (batch_id) REFERENCES simulated_settlement_batches(batch_id)
) ENGINE=InnoDB;

CREATE TABLE simulated_settlement_batch_lines (
  batch_id BIGINT NOT NULL,
  stall_id INT NOT NULL,
  gross_sales DECIMAL(10,2) NOT NULL DEFAULT 0,
  refunds DECIMAL(10,2) NOT NULL DEFAULT 0,
  net_due DECIMAL(10,2) NOT NULL DEFAULT 0,
  simulated_payout DECIMAL(10,2) NOT NULL DEFAULT 0,
  carry_forward DECIMAL(10,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (batch_id, stall_id),
  FOREIGN KEY (batch_id) REFERENCES simulated_settlement_batches(batch_id),
  FOREIGN KEY (stall_id) REFERENCES stalls(stall_id)
) ENGINE=InnoDB;
