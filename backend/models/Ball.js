import { getDb } from '../db.js';
import { DataTypes } from 'sequelize';

let Ball;

function getBallModel() {
  if (Ball) {
    return Ball;
  }
  const sequelize = getDb();
  Ball = sequelize.define('Ball', {
    matchId: {
      type: DataTypes.STRING,
      allowNull: false
    },
    seq: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    cycle: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1
    },
    innings: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    over: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    ball: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    batter: {
      type: DataTypes.STRING,
      allowNull: false
    },
    bowler: {
      type: DataTypes.STRING,
      allowNull: false
    },
    runs: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    extra: {
      type: DataTypes.STRING,
      allowNull: true
    },
    wicket: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    commentary: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  }, {
    indexes: [
      {
        unique: true,
        fields: ['matchId', 'seq']
      }
    ]
  });
  return Ball;
}

export default getBallModel;
