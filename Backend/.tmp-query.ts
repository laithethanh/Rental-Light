import { QueryTypes } from 'sequelize';
import { sequelize } from './src/config/database';

const run = async () => {
  const q = async (sql: string) => {
    const rows = await sequelize.query(sql, { type: QueryTypes.SELECT });
    console.log(JSON.stringify(rows, null, 2));
  };
  await q(
    'SELECT id, orderCode, listingId, userId, status, orderType, provider, amount, totalAmount, gatewayTxnId, expiresAt, createdAt FROM listing_orders ORDER BY id DESC LIMIT 10',
  );
  await q(
    'SELECT id, paymentCode, invoiceId, status, provider, amount, gatewayTxnId, expiresAt, createdAt FROM subscription_payments ORDER BY id DESC LIMIT 10',
  );
  await q(
    'SELECT id, provider, eventId, txnRef, status, receivedAt, processedAt FROM payment_webhook_events ORDER BY id DESC LIMIT 10',
  );
  await sequelize.close();
};

void run();
