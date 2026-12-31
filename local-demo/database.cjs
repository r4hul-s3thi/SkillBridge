const { PGlite } = require('@electric-sql/pglite');
const database = new PGlite();

// Match the small subset of pg.Pool used by the routes.
module.exports = {
  async query(sql, params = []) {
    const result = await database.query(sql, params);
    return { rows: result.rows, rowCount: result.affectedRows || result.rows.length };
  },
};
