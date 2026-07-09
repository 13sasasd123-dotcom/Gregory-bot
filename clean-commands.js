require('dotenv').config();
const { REST, Routes } = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const rest = new REST({ version: '10' }).setToken(TOKEN);

async function clean() {
  try {
    console.log('🧹 Видаляю всі команди...');

    // Видаляємо глобальні команди
    console.log('  Глобальні команди...');
    const globalCommands = await rest.get(Routes.applicationCommands(CLIENT_ID));
    for (const cmd of globalCommands) {
      await rest.delete(Routes.applicationCommand(CLIENT_ID, cmd.id));
      console.log(`    ✓ ${cmd.name}`);
    }

    // Видаляємо гільдійські команди
    if (GUILD_ID) {
      console.log(`  Гільдійські команди (${GUILD_ID})...`);
      const guildCommands = await rest.get(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID));
      for (const cmd of guildCommands) {
        await rest.delete(Routes.applicationGuildCommand(CLIENT_ID, GUILD_ID, cmd.id));
        console.log(`    ✓ ${cmd.name}`);
      }
    }

    console.log('✅ Всі команди видалені!');
    console.log('\n▶️  Тепер запусти: npm start');
  } catch (error) {
    console.error('❌ Помилка:', error.message);
  }
}

clean();
