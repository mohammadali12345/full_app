    // prisma/seed.js
    const { PrismaClient } = require('@prisma/client');
    const bcrypt = require('bcryptjs');
    const prisma = new PrismaClient();

    (async () => {
    const email = '1@ahmadcheaib51@gmail.com';   // change if you want
    const password = 'Yazahraa@@7';          // change & remember
    const name = 'Admin';

    const passwordHash = bcrypt.hashSync(password, 10);

    // Adjust field names to match your schema:
    // If your column is "password" instead of "passwordHash", replace the key below.
    // If you don't have "role", remove role: 'ADMIN'
    await prisma.user.upsert({
        where: { email },
        update: { passwordHash, name, role: 'ADMIN' },
        create: { email, passwordHash, name, role: 'ADMIN' },
    });

    console.log('Seeded admin:', email, 'password:', password);
    await prisma.$disconnect();
    process.exit(0);
    })().catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
    });
