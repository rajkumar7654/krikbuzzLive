import { getDb } from '../db.js';
import { DataTypes } from 'sequelize';

let Message;

function getMessageModel() {
  if (Message) {
    return Message;
  }
  const sequelize = getDb();
  Message = sequelize.define('Message', {
    matchId: {
      type: DataTypes.STRING,
      allowNull: false
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    userName: {
      type: DataTypes.STRING,
      allowNull: false
    },
    text: {
      type: DataTypes.TEXT,
      allowNull: false
    }
  });
  return Message;
}

export default getMessageModel;
