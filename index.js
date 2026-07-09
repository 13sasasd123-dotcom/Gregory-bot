
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionsBitField,
  EmbedBuilder
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const FAMILY_NAME = process.env.FAMILY_NAME || 'GTA 5 NG';
const FAMILY_LEADER = process.env.FAMILY_LEADER || 'Лідер';
const NEW_MEMBER_ROLE_NAME = process.env.NEW_MEMBER_ROLE_NAME || 'Новачок';
const RESTRICTED_ACCESS_ROLE_NAMES = (process.env.RESTRICTED_ACCESS_ROLE_NAMES || '')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean);
const RESTRICTED_ACCESS_ROLE_IDS = (process.env.RESTRICTED_ACCESS_ROLE_IDS || '')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean);
const RESTRICTED_ACCESS_USER_IDS = (process.env.RESTRICTED_ACCESS_USER_IDS || '')
  .split(',')
  .map(id => id.trim())
  .filter(Boolean);

const DATA_DIR = path.join(__dirname, 'data');
const WARNINGS_FILE = path.join(DATA_DIR, 'warnings.json');
const REMINDERS_FILE = path.join(DATA_DIR, 'reminders.json');
const BIRTHDAYS_FILE = path.join(DATA_DIR, 'birthdays.json');
const BUSINESS_FILE = path.join(DATA_DIR, 'business.json');
const CLANWARS_FILE = path.join(DATA_DIR, 'clanwars.json');
const MEETINGS_FILE = path.join(DATA_DIR, 'meetings.json');
const EVENTS_FILE = path.join(DATA_DIR, 'events.json');
const RANKS_FILE = path.join(DATA_DIR, 'ranks.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function loadJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function saveJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

let warnings = loadJson(WARNINGS_FILE, {});
let reminders = loadJson(REMINDERS_FILE, []);
let birthdays = loadJson(BIRTHDAYS_FILE, {});
let businesses = loadJson(BUSINESS_FILE, {});
let clanwars = loadJson(CLANWARS_FILE, []);
let meetings = loadJson(MEETINGS_FILE, []);
let events = loadJson(EVENTS_FILE, []);
let ranks = loadJson(RANKS_FILE, {});
let activePolls = [];

function saveWarnings() { saveJson(WARNINGS_FILE, warnings); }
function saveReminders() { saveJson(REMINDERS_FILE, reminders); }
function saveBirthdays() { saveJson(BIRTHDAYS_FILE, birthdays); }
function saveBusinesses() { saveJson(BUSINESS_FILE, businesses); }
function saveClanwars() { saveJson(CLANWARS_FILE, clanwars); }
function saveMeetings() { saveJson(MEETINGS_FILE, meetings); }
function saveEvents() { saveJson(EVENTS_FILE, events); }
function saveRanks() { saveJson(RANKS_FILE, ranks); }

function parseDurationToMs(input) {
  const match = String(input).trim().match(/^(\d+)([smhd])$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const factors = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return amount * factors[unit];
}

function hasRestrictedAccess(member) {
  if (!member) return false;

  const hasDiscordModerationPermission = member.permissions?.has(PermissionsBitField.Flags.Administrator)
    || member.permissions?.has(PermissionsBitField.Flags.ModerateMembers)
    || member.permissions?.has(PermissionsBitField.Flags.KickMembers)
    || member.permissions?.has(PermissionsBitField.Flags.BanMembers)
    || member.permissions?.has(PermissionsBitField.Flags.ManageMessages);

  if (hasDiscordModerationPermission) return true;

  const memberRoles = member.roles?.cache || [];
  const memberRoleNames = memberRoles.map(role => role.name.toLowerCase());
  const memberRoleIds = memberRoles.map(role => role.id);
  const allowedRoleValues = [
    ...RESTRICTED_ACCESS_ROLE_NAMES.map(name => name.toLowerCase()),
    ...RESTRICTED_ACCESS_ROLE_IDS
  ];
  const hasConfiguredRole = memberRoleNames.some(roleName => allowedRoleValues.includes(roleName))
    || memberRoleIds.some(roleId => allowedRoleValues.includes(roleId));

  if (hasConfiguredRole) return true;

  return RESTRICTED_ACCESS_USER_IDS.includes(member.id);
}

function getGuildWarnings(guildId, userId) {
  if (!warnings[guildId]) warnings[guildId] = {};
  if (!warnings[guildId][userId]) warnings[guildId][userId] = [];
  return warnings[guildId][userId];
}

function getGuildBirthdays(guildId) {
  if (!birthdays[guildId]) birthdays[guildId] = {};
  return birthdays[guildId];
}

function buildHelpEmbed() {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('Команди бота')
    .setDescription(`Сімейний Discord-бот для ${FAMILY_NAME}`)
    .addFields(
      { name: 'Основні', value: '/help\n/family\n/members\n/online\n/leader' },
      { name: 'Модерація', value: '/warn\n/unwarn\n/kick\n/ban\n/clear\n/mute\n/unmute' },
      { name: 'Нагадування', value: '/remind створити\n/remind список\n/remind видалити' },
      { name: 'Дні народження', value: '/birthday встановити\n/birthday переглянути\n/birthday список' },
      { name: 'Опитування', value: '/poll\n/vote\n/poll_end' },
      { name: 'Для сімʼї', value: '/biz\n/clanwar\n/meeting\n/event\n/report\n/salary\n/rank\n/promote\n/demote' }
    );
}

const commands = [
  new SlashCommandBuilder().setName('ping').setDescription('Перевірка бота'),
  new SlashCommandBuilder().setName('help').setDescription('Список команд'),
  new SlashCommandBuilder().setName('family').setDescription('Інформація про сімʼю'),
  new SlashCommandBuilder().setName('members').setDescription('Список учасників'),
  new SlashCommandBuilder().setName('online').setDescription('Онлайн учасники'),
  new SlashCommandBuilder().setName('leader').setDescription('Лідер сімʼї'),
  new SlashCommandBuilder().setName('warn').setDescription('Попередження учаснику')
    .addUserOption(o => o.setName('user').setDescription('Учасник').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Причина').setRequired(false)),
  new SlashCommandBuilder().setName('unwarn').setDescription('Зняти останнє попередження')
    .addUserOption(o => o.setName('user').setDescription('Учасник').setRequired(true)),
  new SlashCommandBuilder().setName('kick').setDescription('Вигнати учасника')
    .addUserOption(o => o.setName('user').setDescription('Учасник').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Причина').setRequired(false)),
  new SlashCommandBuilder().setName('ban').setDescription('Забанити учасника')
    .addUserOption(o => o.setName('user').setDescription('Учасник').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Причина').setRequired(false)),
  new SlashCommandBuilder().setName('clear').setDescription('Очистити чат')
    .addIntegerOption(o => o.setName('count').setDescription('Кількість повідомлень').setRequired(true)),
  new SlashCommandBuilder().setName('mute').setDescription('Заглушити учасника')
    .addUserOption(o => o.setName('user').setDescription('Учасник').setRequired(true))
    .addIntegerOption(o => o.setName('minutes').setDescription('Хвилин').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Причина').setRequired(false)),
  new SlashCommandBuilder().setName('unmute').setDescription('Зняти заглушення')
    .addUserOption(o => o.setName('user').setDescription('Учасник').setRequired(true)),
  new SlashCommandBuilder().setName('remind').setDescription('Нагадування')
    .addSubcommand(s => s.setName('створити').setDescription('Створити нагадування').addStringOption(o => o.setName('text').setDescription('Текст нагадування').setRequired(true)).addStringOption(o => o.setName('time').setDescription('Час, наприклад 30m, 2h, 1d').setRequired(true)))
    .addSubcommand(s => s.setName('список').setDescription('Показати свої нагадування'))
    .addSubcommand(s => s.setName('видалити').setDescription('Видалити нагадування').addStringOption(o => o.setName('id').setDescription('ID нагадування').setRequired(true))),
  new SlashCommandBuilder().setName('birthday').setDescription('Дні народження')
    .addSubcommand(s => s.setName('встановити').setDescription('Встановити день народження').addStringOption(o => o.setName('date').setDescription('ДД.ММ').setRequired(true)))
    .addSubcommand(s => s.setName('переглянути').setDescription('Переглянути свій день народження'))
    .addSubcommand(s => s.setName('список').setDescription('Показати список днів народження')),
  new SlashCommandBuilder().setName('poll').setDescription('Створити опитування')
    .addStringOption(o => o.setName('question').setDescription('Питання').setRequired(true))
    .addStringOption(o => o.setName('options').setDescription('Варіанти через |, наприклад Так|Ні').setRequired(false))
    .addStringOption(o => o.setName('time').setDescription('Час опитування (30s, 5m, 1h)').setRequired(false)),
  new SlashCommandBuilder().setName('vote').setDescription('Проголосувати в останньому опитуванні')
    .addIntegerOption(o => o.setName('choice').setDescription('Номер варіанту').setRequired(true)),
  new SlashCommandBuilder().setName('poll_end').setDescription('Завершити опитування'),
  new SlashCommandBuilder().setName('biz').setDescription('Інформація про бізнес')
    .addSubcommand(s => s.setName('список').setDescription('Список всіх бізнесів'))
    .addSubcommand(s => s.setName('додати').setDescription('Додати новий бізнес').addStringOption(o => o.setName('назва').setDescription('Назва бізнесу').setRequired(true)).addIntegerOption(o => o.setName('дохід').setDescription('Дохід за день').setRequired(true))),
  new SlashCommandBuilder().setName('clanwar').setDescription('Клан-війна')
    .addSubcommand(s => s.setName('планування').setDescription('Спланувати клан-війну').addStringOption(o => o.setName('супротивник').setDescription('Назва суперника').setRequired(true)).addStringOption(o => o.setName('час').setDescription('Час (HH:MM)').setRequired(true)).addIntegerOption(o => o.setName('день').setDescription('Дата (число місяця)').setRequired(true)))
    .addSubcommand(s => s.setName('список').setDescription('Список запланованих війн')),
  new SlashCommandBuilder().setName('meeting').setDescription('Зустріч сім\'ї')
    .addSubcommand(s => s.setName('планування').setDescription('Спланувати зустріч').addStringOption(o => o.setName('час').setDescription('Час (HH:MM)').setRequired(true)).addStringOption(o => o.setName('місце').setDescription('Місце зустрічі').setRequired(true)))
    .addSubcommand(s => s.setName('список').setDescription('Список всіх зустрічей')),
  new SlashCommandBuilder().setName('rank').setDescription('Управління рангом')
    .addSubcommand(s => s.setName('переглянути').setDescription('Переглянути ранг учасника').addUserOption(o => o.setName('учасник').setDescription('Учасник').setRequired(true)))
    .addSubcommand(s => s.setName('встановити').setDescription('Встановити ранг учасника').addUserOption(o => o.setName('учасник').setDescription('Учасник').setRequired(true)).addStringOption(o => o.setName('ранг').setDescription('Новий ранг').setRequired(true))),
  new SlashCommandBuilder().setName('promote').setDescription('Підвищити учасника')
    .addUserOption(o => o.setName('учасник').setDescription('Учасник для підвищення').setRequired(true))
    .addStringOption(o => o.setName('причина').setDescription('Причина').setRequired(false)),
  new SlashCommandBuilder().setName('demote').setDescription('Понизити учасника')
    .addUserOption(o => o.setName('учасник').setDescription('Учасник для понження').setRequired(true))
    .addStringOption(o => o.setName('причина').setDescription('Причина').setRequired(false))
].map(c => c.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

async function registerCommands() {
  try {
    // Видаляємо старі глобальні команди
    if (GUILD_ID) {
      const globalCommands = await rest.get(Routes.applicationCommands(CLIENT_ID));
      for (const cmd of globalCommands) {
        await rest.delete(Routes.applicationCommand(CLIENT_ID, cmd.id));
      }
      console.log('🗑️  Старі глобальні команди видалені');
    }

    const endpoint = GUILD_ID 
      ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
      : Routes.applicationCommands(CLIENT_ID);
    
    const registered = await rest.put(endpoint, { body: commands });
    console.log(`✅ Команди успішно зареєстровано! (${registered.length} команд)`);
    if (GUILD_ID) {
      console.log(`   📌 На сервері: ${GUILD_ID}`);
    } else {
      console.log('   ⚠️  Глобальна реєстрація (чекати 15-60 хвилин)');
    }
  } catch (error) {
    console.error('❌ Помилка реєстрації команд:', error.message);
  }
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildMessageReactions
  ]
});

client.once('ready', async () => {
  console.log(`✅ Бот увійшов як ${client.user.tag}`);
  await registerCommands();
  setInterval(checkReminders, 15_000);
});

async function checkReminders() {
  const now = Date.now();
  for (let i = reminders.length - 1; i >= 0; i -= 1) {
    const reminder = reminders[i];
    if (reminder.dueAt <= now) {
      const guild = client.guilds.cache.get(reminder.guildId);
      let channel = null;
      if (guild) channel = guild.channels.cache.get(reminder.channelId) || null;
      try {
        if (channel && channel.send) {
          await channel.send(`⏰ Нагадування для <@${reminder.userId}>: ${reminder.text}`);
        } else {
          const user = await client.users.fetch(reminder.userId).catch(() => null);
          if (user) await user.send(`⏰ Нагадування: ${reminder.text}`);
        }
      } catch (error) {
        console.error('Помилка відправлення нагадування:', error);
      }
      reminders.splice(i, 1);
    }
  }
  if (reminders.length) saveReminders();
}

client.on('guildMemberAdd', async member => {
  if (member.user.bot) return;
  try {
    const role = member.guild.roles.cache.find(r => r.name.toLowerCase() === NEW_MEMBER_ROLE_NAME.toLowerCase());
    if (role && member.guild.members.me.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
      await member.roles.add(role).catch(() => null);
    }
  } catch (error) {
    console.error('Не вдалося видати роль новачка:', error);
  }

  const channel = member.guild.systemChannel || member.guild.channels.cache.find(ch => ch.name === 'general');
  if (channel && channel.send) {
    channel.send(`👋 Вітаємо ${member} на сервері ${FAMILY_NAME}!`);
  }
});

client.on('guildMemberRemove', async member => {
  if (member.user.bot) return;
  const channel = member.guild.systemChannel || member.guild.channels.cache.find(ch => ch.name === 'general');
  if (channel && channel.send) {
    channel.send(`👋 ${member.user.tag} покинув сервер.`);
  }
});

client.on('messageReactionAdd', async (reaction, user) => {
  if (user.bot) return;
  try {
    const poll = activePolls.find(p => p.messageId === reaction.message.id);
    if (!poll) return;
    
    const emojiIndex = poll.emojis.indexOf(reaction.emoji.name);
    if (emojiIndex !== -1) {
      poll.votes[emojiIndex] += 1;
      
      // Оновлюємо EMBED з новими результатами
      const updatedEmbed = new EmbedBuilder()
        .setColor(0x57f287)
        .setTitle('📊 Опитування')
        .setDescription(poll.question)
        .addFields(poll.options.map((option, index) => ({ 
          name: `${index + 1}. ${option}`, 
          value: `${poll.votes[index]} голосів`, 
          inline: false 
        })));
      
      await reaction.message.edit({ embeds: [updatedEmbed] }).catch(() => {});
    }
  } catch (error) {
    console.error('Помилка обробки реакції:', error);
  }
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;

  try {
    switch (interaction.commandName) {
      case 'ping':
        return interaction.reply('🏓 Pong!');

      case 'help':
        return interaction.reply({ embeds: [buildHelpEmbed()] });

      case 'family':
        return interaction.reply(`🏠 ${FAMILY_NAME}\n👑 Лідер: ${FAMILY_LEADER}`);

      case 'members': {
        const members = interaction.guild.members.cache
          .filter(m => !m.user.bot)
          .map(m => m.user.username)
          .sort();
        const list = members.join(', ');
        const maxLength = 2000;
        if (list.length > maxLength) {
          const chunks = [];
          let chunk = '';
          for (const name of members) {
            if ((chunk + name + ', ').length > maxLength) {
              chunks.push(chunk.slice(0, -2));
              chunk = '';
            }
            chunk += name + ', ';
          }
          if (chunk) chunks.push(chunk.slice(0, -2));
          for (const c of chunks) {
            await interaction.channel.send(`👥 ${c}`);
          }
          return interaction.reply(`👥 Всього: ${members.length} учасників`);
        }
        return interaction.reply(`👥 Учасники (${members.length}):\n${list}`);
      }

      case 'online': {
        const onlineMembers = interaction.guild.members.cache.filter(member => member.presence?.status === 'online' || member.presence?.status === 'idle' || member.presence?.status === 'dnd').map(member => member.user.tag);
        return interaction.reply(`🟢 Онлайн: ${onlineMembers.length ? onlineMembers.join(', ') : 'ніхто'}`);
      }

      case 'leader':
        return interaction.reply(`👑 Лідер сімʼї: ${FAMILY_LEADER}`);

      case 'warn': {
        if (!hasRestrictedAccess(interaction.member)) {
          return interaction.reply({ content: '❌ Немає прав для попереджень.', ephemeral: true });
        }
        const target = interaction.options.getMember('user');
        const reason = interaction.options.getString('reason') || 'Без причини';
        const guildId = interaction.guildId;
        const userId = target.id;
        const warningsList = getGuildWarnings(guildId, userId);
        warningsList.push({ reason, moderator: interaction.user.tag, date: new Date().toISOString() });
        saveWarnings();
        return interaction.reply(`⚠️ ${target.user.tag} отримав попередження: ${reason}`);
      }

      case 'unwarn': {
        if (!hasRestrictedAccess(interaction.member)) {
          return interaction.reply({ content: '❌ Немає прав для зняття попереджень.', ephemeral: true });
        }
        const target = interaction.options.getMember('user');
        const guildId = interaction.guildId;
        const userId = target.id;
        const warningsList = getGuildWarnings(guildId, userId);
        if (!warningsList.length) {
          return interaction.reply({ content: `ℹ️ У ${target.user.tag} немає попереджень.`, ephemeral: true });
        }
        warningsList.pop();
        saveWarnings();
        return interaction.reply(`✅ Знято останнє попередження для ${target.user.tag}`);
      }

      case 'kick': {
        if (!hasRestrictedAccess(interaction.member)) {
          return interaction.reply({ content: '❌ Немає прав для вигнання.', ephemeral: true });
        }
        const target = interaction.options.getMember('user');
        const reason = interaction.options.getString('reason') || 'Без причини';
        await target.kick(reason);
        return interaction.reply(`✅ ${target.user.tag} вигнано. Причина: ${reason}`);
      }

      case 'ban': {
        if (!hasRestrictedAccess(interaction.member)) {
          return interaction.reply({ content: '❌ Немає прав для бану.', ephemeral: true });
        }
        const target = interaction.options.getUser('user');
        const reason = interaction.options.getString('reason') || 'Без причини';
        await interaction.guild.members.ban(target, { reason });
        return interaction.reply(`🔨 ${target.tag} забанено. Причина: ${reason}`);
      }

      case 'clear': {
        if (!hasRestrictedAccess(interaction.member)) {
          return interaction.reply({ content: '❌ Немає прав для очищення чату.', ephemeral: true });
        }
        const count = interaction.options.getInteger('count');
        if (count < 1 || count > 100) {
          return interaction.reply({ content: '⚠️ Вкажи число від 1 до 100.', ephemeral: true });
        }
        await interaction.channel.bulkDelete(count, true);
        return interaction.reply({ content: `✅ Видалено ${count} повідомлень.`, ephemeral: true });
      }

      case 'mute': {
        if (!hasRestrictedAccess(interaction.member)) {
          return interaction.reply({ content: '❌ Немає прав для заглушення.', ephemeral: true });
        }
        const target = interaction.options.getMember('user');
        const minutes = interaction.options.getInteger('minutes');
        const reason = interaction.options.getString('reason') || 'Без причини';
        await target.timeout(minutes * 60_000, reason);
        return interaction.reply(`🔇 ${target.user.tag} заглушено на ${minutes} хвилин. Причина: ${reason}`);
      }

      case 'unmute': {
        if (!hasRestrictedAccess(interaction.member)) {
          return interaction.reply({ content: '❌ Немає прав для зняття заглушення.', ephemeral: true });
        }
        const target = interaction.options.getMember('user');
        await target.timeout(null);
        return interaction.reply(`🔊 ${target.user.tag} більше не заглушений.`);
      }

      case 'remind': {
        const subcommand = interaction.options.getSubcommand();
        if (subcommand === 'створити') {
          const text = interaction.options.getString('text');
          const time = interaction.options.getString('time');
          const duration = parseDurationToMs(time);
          if (!duration) {
            return interaction.reply({ content: '⚠️ Невірний формат часу. Використовуй 30m, 2h або 1d.', ephemeral: true });
          }
          const reminder = {
            id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            guildId: interaction.guildId,
            channelId: interaction.channelId,
            userId: interaction.user.id,
            text,
            dueAt: Date.now() + duration,
            createdAt: new Date().toISOString()
          };
          reminders.push(reminder);
          saveReminders();
          return interaction.reply(`✅ Нагадування створено. ID: ${reminder.id}`);
        }
        if (subcommand === 'список') {
          const userReminders = reminders.filter(r => r.guildId === interaction.guildId && r.userId === interaction.user.id);
          if (!userReminders.length) {
            return interaction.reply('ℹ️ Немає активних нагадувань.');
          }
          const lines = userReminders.map(r => `- ${r.id}: ${r.text} (до ${new Date(r.dueAt).toLocaleString('uk-UA')})`);
          return interaction.reply(`📝 Нагадування:\n${lines.join('\n')}`);
        }
        if (subcommand === 'видалити') {
          const id = interaction.options.getString('id');
          const index = reminders.findIndex(r => r.id === id && r.guildId === interaction.guildId && r.userId === interaction.user.id);
          if (index === -1) {
            return interaction.reply({ content: '⚠️ Нагадування не знайдено.', ephemeral: true });
          }
          reminders.splice(index, 1);
          saveReminders();
          return interaction.reply(`✅ Нагадування ${id} видалено.`);
        }
        break;
      }

      case 'birthday': {
        const subcommand = interaction.options.getSubcommand();
        const guildBirthdays = getGuildBirthdays(interaction.guildId);
        if (subcommand === 'встановити') {
          const date = interaction.options.getString('date');
          if (!/^\d{1,2}\.\d{1,2}$/.test(date)) {
            return interaction.reply({ content: '⚠️ Формат дати має бути ДД.ММ', ephemeral: true });
          }
          guildBirthdays[interaction.user.id] = { date, tag: interaction.user.tag };
          saveBirthdays();
          return interaction.reply(`🎂 День народження збережено: ${date}`);
        }
        if (subcommand === 'переглянути') {
          const entry = guildBirthdays[interaction.user.id];
          return interaction.reply(entry ? `🎂 Твій день народження: ${entry.date}` : 'ℹ️ День народження ще не вказано.');
        }
        if (subcommand === 'список') {
          const entries = Object.entries(guildBirthdays).map(([userId, data]) => `- <@${userId}>: ${data.date}`);
          return interaction.reply(entries.length ? `🎂 Дні народження:\n${entries.join('\n')}` : 'ℹ️ Список порожній.');
        }
        break;
      }

      case 'poll': {
        const question = interaction.options.getString('question');
        const rawOptions = interaction.options.getString('options') || 'Так|Ні';
        const timeStr = interaction.options.getString('time');
        const options = rawOptions.split('|').map(opt => opt.trim()).filter(Boolean);
        const embed = new EmbedBuilder()
          .setColor(0x57f287)
          .setTitle('📊 Опитування')
          .setDescription(question)
          .addFields(options.map((option, index) => ({ name: `${index + 1}. ${option}`, value: '0 голосів', inline: false })));

        const message = await interaction.reply({ embeds: [embed], fetchReply: true });
        const emojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];
        for (let i = 0; i < Math.min(options.length, emojis.length); i += 1) {
          await message.react(emojis[i]);
        }
        
        const durationMs = timeStr ? parseDurationToMs(timeStr) : null;
        const pollId = message.id;
        
        activePolls.push({
          guildId: interaction.guildId,
          channelId: interaction.channelId,
          messageId: message.id,
          question,
          options,
          votes: Array(options.length).fill(0),
          emojis: emojis.slice(0, options.length),
          duration: durationMs,
          startTime: Date.now()
        });
        
        if (durationMs) {
          setTimeout(() => {
            const pollIndex = activePolls.findIndex(p => p.messageId === pollId);
            if (pollIndex !== -1) {
              const poll = activePolls[pollIndex];
              const summary = poll.options.map((option, index) => `${index + 1}. ${option}: ${poll.votes[index]} голосів`).join('\n');
              interaction.channel.send(`📊 Опитування завершено:\n${summary}`);
              activePolls.splice(pollIndex, 1);
            }
          }, durationMs);
        }
        
        return;
      }

      case 'vote': {
        const choice = interaction.options.getInteger('choice');
        const poll = [...activePolls].reverse().find(item => item.guildId === interaction.guildId && item.channelId === interaction.channelId);
        if (!poll) {
          return interaction.reply({ content: '⚠️ Активного опитування немає.', ephemeral: true });
        }
        if (choice < 1 || choice > poll.options.length) {
          return interaction.reply({ content: `⚠️ Вибери число від 1 до ${poll.options.length}.`, ephemeral: true });
        }
        poll.votes[choice - 1] += 1;
        return interaction.reply(`✅ Ваш голос за «${poll.options[choice - 1]}» зараховано.`, { ephemeral: true });
      }

      case 'poll_end': {
        const poll = [...activePolls].reverse().find(item => item.guildId === interaction.guildId);
        if (!poll) {
          return interaction.reply({ content: '⚠️ Активного опитування немає.', ephemeral: true });
        }
        const summary = poll.options.map((option, index) => `${index + 1}. ${option}: ${poll.votes[index]} голосів`).join('\n');
        activePolls = activePolls.filter(item => item.messageId !== poll.messageId);
        return interaction.reply(`📊 Опитування завершено:\n${summary}`);
      }

      case 'meeting':
        return interaction.reply('🗓️ Зустріч: узгодь час і місце у лідера.');
      case 'report':
        return interaction.reply('📝 Звіт: підбивай результати після активностей.');
      case 'salary':
        return interaction.reply('💰 Зарплата: узгоджена з лідером сімʼї.');
      
      case 'biz': {
        const subcommand = interaction.options.getSubcommand();
        const guildId = interaction.guildId;
        if (!businesses[guildId]) businesses[guildId] = [];
        
        if (subcommand === 'додати') {
          if (!hasRestrictedAccess(interaction.member)) {
            return interaction.reply({ content: '❌ Тільки з певною роллю або користувачем можна додавати бізнес.', ephemeral: true });
          }
          const name = interaction.options.getString('назва');
          const income = interaction.options.getInteger('дохід');
          businesses[guildId].push({ name, income, owner: interaction.user.tag, createdAt: new Date().toISOString() });
          saveBusinesses();
          return interaction.reply(`✅ Бізнес **${name}** додано. Дохід: **${income}**$ на день.`);
        }
        if (subcommand === 'список') {
          if (!businesses[guildId].length) return interaction.reply('📊 Немає бізнесів.');
          const list = businesses[guildId].map((b, i) => `${i + 1}. **${b.name}** - ${b.income}$ (власник: ${b.owner})`).join('\n');
          return interaction.reply(`📊 Бізнеси сім'ї:\n${list}`);
        }
        break;
      }

      case 'clanwar': {
        const subcommand = interaction.options.getSubcommand();
        const guildId = interaction.guildId;
        
        if (subcommand === 'планування') {
          if (!hasRestrictedAccess(interaction.member)) {
            return interaction.reply({ content: '❌ Тільки з певною роллю або користувачем можна планувати клан-війни.', ephemeral: true });
          }
          const opponent = interaction.options.getString('супротивник');
          const time = interaction.options.getString('час');
          const day = interaction.options.getInteger('день');
          clanwars.push({ guildId, opponent, time, day, createdBy: interaction.user.tag, createdAt: new Date().toISOString() });
          saveClanwars();
          return interaction.reply(`⚔️ Клан-війна запланована!\n🎯 **Суперник:** ${opponent}\n🕐 **Час:** ${time}\n📅 **Дата:** ${day} число`);
        }
        if (subcommand === 'список') {
          const guildWars = clanwars.filter(w => w.guildId === guildId);
          if (!guildWars.length) return interaction.reply('⚔️ Немає запланованих війн.');
          const list = guildWars.map(w => `- **${w.opponent}** ${w.time} (${w.day})`).join('\n');
          return interaction.reply(`⚔️ Заплановані клан-війни:\n${list}`);
        }
        break;
      }

      case 'meeting': {
        const subcommand = interaction.options.getSubcommand();
        const guildId = interaction.guildId;
        
        if (subcommand === 'планування') {
          const time = interaction.options.getString('час');
          const place = interaction.options.getString('місце');
          meetings.push({ guildId, time, place, createdBy: interaction.user.tag, createdAt: new Date().toISOString() });
          saveMeetings();
          return interaction.reply(`📅 Зустріч запланована!\n🕐 **Час:** ${time}\n📍 **Місце:** ${place}`);
        }
        if (subcommand === 'список') {
          const guildMeetings = meetings.filter(m => m.guildId === guildId);
          if (!guildMeetings.length) return interaction.reply('📅 Немає запланованих зустрічей.');
          const list = guildMeetings.map(m => `- **${m.time}** у **${m.place}**`).join('\n');
          return interaction.reply(`📅 Заплановані зустрічі:\n${list}`);
        }
        break;
      }

      case 'rank': {
        const subcommand = interaction.options.getSubcommand();
        const guildId = interaction.guildId;
        if (!ranks[guildId]) ranks[guildId] = {};
        
        if (subcommand === 'переглянути') {
          const user = interaction.options.getUser('учасник');
          const userRank = ranks[guildId][user.id] || 'Новачок';
          return interaction.reply(`🏅 Ранг **${user.tag}**: **${userRank}**`);
        }
        if (subcommand === 'встановити') {
          if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ModerateMembers)) {
            return interaction.reply({ content: '❌ Немає прав для встановлення рангу.', ephemeral: true });
          }
          const user = interaction.options.getUser('учасник');
          const newRank = interaction.options.getString('ранг');
          ranks[guildId][user.id] = newRank;
          saveRanks();
          return interaction.reply(`✅ Ранг **${user.tag}** встановлено: **${newRank}**`);
        }
        break;
      }

      case 'promote': {
        return interaction.reply('❌ Ця команда поки не доступна.');
      }

      case 'demote': {
        return interaction.reply('❌ Ця команда поки не доступна.');
      }

      default:
        return interaction.reply('⚠️ Невідома команда.');
    }
  } catch (error) {
    console.error('Помилка обробки команди:', error);
    return interaction.reply({ content: '⚠️ Сталася помилка під час виконання команди.', ephemeral: true });
  }
});

client.login(TOKEN);
