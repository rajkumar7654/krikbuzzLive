import { getDb } from '../db.js';
import { DataTypes } from 'sequelize';

let Match;

function getMatchModel() {
  if (Match) {
    return Match;
  }
  const sequelize = getDb();
  Match = sequelize.define('Match', {
    id: {
      type: DataTypes.STRING,
      primaryKey: true
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    teams: {
      type: DataTypes.JSON,
      allowNull: false
    },
    state: {
      type: DataTypes.JSON,
      defaultValue: {}
    }
  });
  return Match;
}

export default getMatchModel;
