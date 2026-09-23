// prisma/seed.js — development/staging only. Requires env vars; never commit real passwords.
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

(async () => {
    const email = process.env.SEED_ADMIN_EMAIL?.trim();
    const password = process.env.SEED_ADMIN_PASSWORD;
    const name = process.env.SEED_ADMIN_NAME?.trim() || 'Admin';

    if (!email || !password) {
        console.log(
            'Seed skipped: set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in the environment to create an admin user.'
        );
        await prisma.$disconnect();
        process.exit(0);
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    await prisma.user.upsert({
        where: { email: email.toLowerCase() },
        update: { passwordHash, name, role: 'ADMIN' },
        create: { email: email.toLowerCase(), passwordHash, name, role: 'ADMIN' },
    });

    console.log('Seeded admin user:', email);
    await prisma.$disconnect();
    process.exit(0);
})().catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
});
