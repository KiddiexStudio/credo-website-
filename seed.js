require('dotenv').config();
const bcrypt = require('bcryptjs');
const prisma = require('../config/prisma');

async function seed() {
  console.log('Seeding CREDO core roles, store settings, and official Instagram highlight categories...');

  // 1. Roles
  const roles = [
    { name: 'CUSTOMER', description: 'Registered customer account' },
    { name: 'STAFF', description: 'Fulfillment and warehouse staff' },
    { name: 'ADMIN', description: 'Store administrator' },
  ];
  for (const r of roles) {
    await prisma.role.upsert({
      where: { name: r.name },
      create: r,
      update: { description: r.description },
    });
  }

  // 2. Initial Admin User (from env or dev defaults)
  const adminRole = await prisma.role.findUnique({ where: { name: 'ADMIN' } });
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@credo-clothing.local').trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe@CREDO2026';
  const adminName = process.env.SEED_ADMIN_NAME || 'CREDO Admin';

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        fullName: adminName,
        roleId: adminRole.id,
      },
    });
    console.log(`Created initial admin user: ${adminEmail}`);
  }

  // 3. Default StoreSettings (no fabricated GSTIN or fake legal address)
  await prisma.storeSettings.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      brandName: 'CREDO',
      legalName: '',
      businessAddress: '',
      gstin: '',
      isGstRegistered: false,
      codEnabled: false,
      invoicePrefix: 'CREDO',
      financialYear: '2026-27',
      creditNotePrefix: 'CREDO-CN',
      instagramHandle: '@credo__clothing_',
      instagramUrl: 'https://www.instagram.com/credo__clothing_/',
    },
    update: {
      codEnabled: false,
    },
  });

  // 4. Official CREDO Instagram Highlight & Visible Style Categories (zero invented products or prices)
  const categories = [
    {
      name: 'Tees',
      slug: 'tees',
      highlight: 'TEES',
      description: 'Oversized graphic T-shirts and statement streetwear tees.',
      sortOrder: 1,
    },
    {
      name: 'Tops',
      slug: 'tops',
      highlight: 'TOP',
      description: 'Long-sleeve tops and fitted seam-detailed tops.',
      sortOrder: 2,
    },
    {
      name: 'Jackets',
      slug: 'jackets',
      highlight: 'JACKET',
      description: 'Streetwear jackets and hooded zip outerwear.',
      sortOrder: 3,
    },
    {
      name: 'Bottoms',
      slug: 'bottoms',
      highlight: 'BOTTOMS',
      description: 'Baggy jeans, washed denim, cargo-style trousers, and oversized shorts.',
      sortOrder: 4,
    },
    {
      name: 'Shades',
      slug: 'shades',
      highlight: 'SHADES',
      description: 'Eyewear and streetwear shades.',
      sortOrder: 5,
    },
    {
      name: 'Accents',
      slug: 'accents',
      highlight: 'ACCENTS',
      description: 'Fashion accessories, knitwear accents, and finishing pieces.',
      sortOrder: 6,
    },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      create: cat,
      update: {
        highlight: cat.highlight,
        description: cat.description,
        sortOrder: cat.sortOrder,
      },
    });
  }

  console.log('CREDO seed completed. Catalog starts empty — add official products in /admin.');
}

seed()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
