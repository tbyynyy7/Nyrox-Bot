const {
  Client,
  GatewayIntentBits,
  Partials,
  Collection,
  REST,
  Routes,
} = require("discord.js");
const fs = require("fs");
const path = require("path");
const config = require("./config.json");

// ─── Client Setup ──────────────────────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.Reaction,
    Partials.GuildMember,
    Partials.User,
  ],
});

client.commands = new Collection();
client.cooldowns = new Collection();
client.config = config;

// ─── Load Commands ──────────────────────────────────────────────────────────────
const commandsPath = path.join(__dirname, "commands");
const commandFolders = fs.readdirSync(commandsPath);

const slashCommands = [];

for (const folder of commandFolders) {
  const folderPath = path.join(commandsPath, folder);
  const commandFiles = fs
    .readdirSync(folderPath)
    .filter((f) => f.endsWith(".js"));

  for (const file of commandFiles) {
    const filePath = path.join(folderPath, file);
    const command = require(filePath);

    if ("data" in command && "execute" in command) {
      client.commands.set(command.data.name, command);
      slashCommands.push(command.data.toJSON());
      console.log(`✅ Loaded command: /${command.data.name}`);
    } else {
      console.warn(`⚠️  Skipping ${file} — missing 'data' or 'execute'`);
    }
  }
}

// ─── Load Events ───────────────────────────────────────────────────────────────
const eventsPath = path.join(__dirname, "events");
const eventFiles = fs
  .readdirSync(eventsPath)
  .filter((f) => f.endsWith(".js"));

for (const file of eventFiles) {
  const event = require(path.join(eventsPath, file));
  if (event.once) {
    client.once(event.name, (...args) => event.execute(...args, client));
  } else {
    client.on(event.name, (...args) => event.execute(...args, client));
  }
  console.log(`✅ Loaded event: ${event.name}`);
}

// ─── Load Systems ──────────────────────────────────────────────────────────────
const systemsPath = path.join(__dirname, "systems");
const systemFiles = fs
  .readdirSync(systemsPath)
  .filter((f) => f.endsWith(".js"));

for (const file of systemFiles) {
  const system = require(path.join(systemsPath, file));
  if (typeof system.init === "function") {
    system.init(client);
    console.log(`✅ Loaded system: ${file}`);
  }
}

// ─── Register Slash Commands ───────────────────────────────────────────────────
async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(config.token);
  try {
    console.log("🔄 Registering slash commands...");
    await rest.put(
      Routes.applicationGuildCommands(config.clientId, config.guildId),
      { body: slashCommands }
    );
    console.log(`✅ Registered ${slashCommands.length} slash commands`);
  } catch (err) {
    console.error("❌ Failed to register commands:", err);
  }
}

// ─── Interaction Handler ───────────────────────────────────────────────────────
client.on("interactionCreate", async (interaction) => {
  // Slash Commands
  if (interaction.isChatInputCommand()) {
    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    const { cooldowns } = client;
    if (!cooldowns.has(command.data.name)) {
      cooldowns.set(command.data.name, new Collection());
    }

    const now = Date.now();
    const timestamps = cooldowns.get(command.data.name);
    const cooldownAmount = (command.cooldown ?? 3) * 1000;

    if (timestamps.has(interaction.user.id)) {
      const expiration = timestamps.get(interaction.user.id) + cooldownAmount;
      if (now < expiration) {
        const remaining = ((expiration - now) / 1000).toFixed(1);
        return interaction.reply({
          content: `⏳ Please wait **${remaining}s** before using \`/${command.data.name}\` again.`,
          ephemeral: true,
        });
      }
    }

    timestamps.set(interaction.user.id, now);
    setTimeout(() => timestamps.delete(interaction.user.id), cooldownAmount);

    try {
      await command.execute(interaction, client);
    } catch (err) {
      console.error(`❌ Error in /${command.data.name}:`, err);
      const msg = { content: "❌ An error occurred.", ephemeral: true };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(msg);
      } else {
        await interaction.reply(msg);
      }
    }
  }

  // Button / Select / Modal — forwarded to systems
  if (
    interaction.isButton() ||
    interaction.isStringSelectMenu() ||
    interaction.isModalSubmit()
  ) {
    client.emit("systemInteraction", interaction);
  }
});

// ─── Boot ──────────────────────────────────────────────────────────────────────
client.once("ready", async () => {
  console.log(`\n🤖 Logged in as ${client.user.tag}`);
  console.log(`📡 Serving: ${client.guilds.cache.size} guild(s)`);
  client.user.setActivity("Nyrox Community 🌟", { type: 3 }); // Watching
  await registerCommands();
  console.log("\n✨ Nyrox Bot is fully operational!\n");
});

// ─── Login ─────────────────────────────────────────────────────────────────────
client.login(config.token);
