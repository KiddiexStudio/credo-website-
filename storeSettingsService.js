const prisma = require('../config/prisma');

async function getStoreSettings() {
  let settings = await prisma.storeSettings.findUnique({
    where: { id: 'default' },
  });
  if (!settings) {
    settings = await prisma.storeSettings.create({
      data: { id: 'default' },
    });
  }
  return settings;
}

module.exports = { getStoreSettings };
