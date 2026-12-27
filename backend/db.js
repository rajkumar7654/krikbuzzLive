import Sequelize from 'sequelize';

let sequelize;

function getSequelize() {
  if (sequelize) {
    return sequelize;
  }

  const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/krikbuzz';
  const DB_CA = process.env.DB_CA;

  console.log('DB URL:', DATABASE_URL.substring(0, 30) + '...');

  if (DATABASE_URL.includes('aivencloud.com') || DATABASE_URL.includes('sslmode=require')) {
    sequelize = new Sequelize(DATABASE_URL, {
      dialect: 'postgres',
      dialectOptions: {
        ssl: {
          require: true,
          rejectUnauthorized: false
        }
      },
      pool: { max: 5 }
    });
  } else if (DB_CA && DB_CA.trim() !== '') {
    const caCert = DB_CA;
    sequelize = new Sequelize(DATABASE_URL, {
      dialect: 'postgres',
      dialectOptions: {
        ssl: {
          require: true,
          rejectUnauthorized: false,
          ca: caCert
        }
      },
      pool: { max: 5 }
    });
  } else {
    sequelize = new Sequelize(DATABASE_URL, {
      dialect: 'postgres',
      pool: { max: 5 }
    });
  }

  return sequelize;
}

export async function initDb() {
  try {
    const db = getSequelize();
    await db.authenticate();
    console.log('Database connected');
    await db.sync();
    console.log('Database synced');
  } catch (error) {
    console.error('Database error:', error.message);
    if (!process.env.DATABASE_URL) {
      console.log('Using local PostgreSQL - make sure it is running');
    }
  }
}

export function getDb() {
  return getSequelize();
}

export default getDb;
