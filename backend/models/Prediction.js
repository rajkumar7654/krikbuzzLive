import { getDb } from '../db.js';
import { DataTypes } from 'sequelize';

let Prediction;

function getPredictionModel() {
  if (Prediction) {
    return Prediction;
  }
  const sequelize = getDb();
  Prediction = sequelize.define('Prediction', {
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    matchId: {
      type: DataTypes.STRING,
      allowNull: false
    },
    cycle: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    innings: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    over: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    bucket: {
      type: DataTypes.STRING,
      allowNull: false
    },
    points: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    }
  }, {
    indexes: [
      {
        unique: true,
        fields: ['userId', 'matchId', 'cycle', 'innings', 'over']
      }
    ]
  });
  return Prediction;
}

export default getPredictionModel;
