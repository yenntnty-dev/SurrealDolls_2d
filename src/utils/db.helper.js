// DB helper READ-ONLY (Rule 07 / Guardrail #8): chỉ SELECT, SSL, giới hạn thời gian truy vấn.
import pg from 'pg';
import { env } from '../config/env.js';

const QUERY_TIMEOUT_MS = 10000;
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

const assertIdentifier = (name) => {
  if (!IDENT.test(name)) throw new Error(`Invalid SQL identifier from env: ${name}`);
  return `"${name}"`;
};

export class DbHelper {
  constructor() {
    this.client = new pg.Client({
      host: env.db.host,
      port: env.db.port,
      database: env.db.database,
      user: env.db.user,
      password: env.db.password,
      ssl: { rejectUnauthorized: false }, // tunnel SSM tới RDS (sslmode=no-verify theo TEST_CONFIG)
      statement_timeout: QUERY_TIMEOUT_MS,
      query_timeout: QUERY_TIMEOUT_MS,
    });
  }

  async connect() {
    await this.client.connect();
    await this.client.query('SET default_transaction_read_only = on');
  }

  async close() {
    await this.client.end();
  }

  /** Lấy bản ghi log truy cập mới nhất của user kể từ mốc thời gian `since` (Date). */
  async getLatestLoginLog(userKey, since) {
    const { loginLogTable, loginLogUserColumn, loginLogStatusColumn, loginLogTimeColumn } = env.db;
    const sql = `SELECT ${assertIdentifier(loginLogStatusColumn)} AS status, ${assertIdentifier(loginLogTimeColumn)} AS at
      FROM ${assertIdentifier(loginLogTable)}
      WHERE ${assertIdentifier(loginLogUserColumn)}::text = $1 AND ${assertIdentifier(loginLogTimeColumn)} >= $2
      ORDER BY ${assertIdentifier(loginLogTimeColumn)} DESC LIMIT 1`;
    const { rows } = await this.client.query(sql, [userKey, since]);
    return rows[0];
  }
}
