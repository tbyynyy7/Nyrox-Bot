const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} = require("discord.js");

// In-memory warnings (use DB in production)
const warnings = new Map(); // userId → [{reason, modId, timestamp}]

module.exports = {
  data: new SlashCommandBuilder()
    .setName("mod")
    .setDescription("Moderation commands")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand((sub) =>
      sub
        .setName("ban")
        .setDescription("Ban a member")
        .addUserOption((o) => o.setName("user").setDescription("User to ban").setRequired(true))
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
        .addIntegerOption((o) => o.setName("days").setDescription("Delete messages (days)").setRequired(false).setMaxValue(7))
    )
    .addSubcommand((sub) =>
      sub
        .setName("kick")
        .setDescription("Kick a member")
        .addUserOption((o) => o.setName("user").setDescription("User to kick").setRequired(true))
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName("timeout")
        .setDescription("Timeout a member")
        .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
        .addIntegerOption((o) =>
          o.setName("duration").setDescription("Duration in minutes").setRequired(true).setMinValue(1).setMaxValue(40320)
        )
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName("untimeout")
        .setDescription("Remove timeout from a member")
        .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("warn")
        .setDescription("Warn a member")
        .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("warnings")
        .setDescription("View warnings for a user")
        .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("clearwarn")
        .setDescription("Clear warnings for a user")
        .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("purge")
        .setDescription("Delete messages in bulk")
        .addIntegerOption((o) =>
          o.setName("amount").setDescription("Number of messages (1–100)").setRequired(true).setMinValue(1).setMaxValue(100)
        )
        .addUserOption((o) => o.setName("user").setDescription("Filter by user").setRequired(false))
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();
    const config = client.config;

    // ── BAN ─────────────────────────────────────────────────────────────────
    if (sub === "ban") {
      const target = interaction.options.getMember("user");
      const reason = interaction.options.getString("reason") || "No reason provided";
      const days = interaction.options.getInteger("days") || 0;

      if (!target) return interaction.reply({ content: "❌ User not found.", ephemeral: true });
      if (!target.bannable) return interaction.reply({ content: "❌ I cannot ban this user.", ephemeral: true });

      await target.user.send(`🔨 You have been **banned** from **${interaction.guild.name}**.\n**Reason:** ${reason}`).catch(() => {});
      await target.ban({ deleteMessageSeconds: days * 86400, reason });

      await interaction.reply({ embeds: [modEmbed("🔨 Banned", target.user, interaction.user, reason, "#ED4245")] });
      await logMod(client, "ban", target.user, interaction.user, reason);
    }

    // ── KICK ─────────────────────────────────────────────────────────────────
    if (sub === "kick") {
      const target = interaction.options.getMember("user");
      const reason = interaction.options.getString("reason") || "No reason provided";

      if (!target) return interaction.reply({ content: "❌ User not found.", ephemeral: true });
      if (!target.kickable) return interaction.reply({ content: "❌ I cannot kick this user.", ephemeral: true });

      await target.user.send(`👢 You have been **kicked** from **${interaction.guild.name}**.\n**Reason:** ${reason}`).catch(() => {});
      await target.kick(reason);

      await interaction.reply({ embeds: [modEmbed("👢 Kicked", target.user, interaction.user, reason, "#FEE75C")] });
      await logMod(client, "kick", target.user, interaction.user, reason);
    }

    // ── TIMEOUT ──────────────────────────────────────────────────────────────
    if (sub === "timeout") {
      const target = interaction.options.getMember("user");
      const duration = interaction.options.getInteger("duration");
      const reason = interaction.options.getString("reason") || "No reason provided";

      if (!target) return interaction.reply({ content: "❌ User not found.", ephemeral: true });

      await target.timeout(duration * 60 * 1000, reason);
      await interaction.reply({
        embeds: [modEmbed(`⏰ Timed Out (${duration}m)`, target.user, interaction.user, reason, "#FEE75C")],
      });
      await logMod(client, "timeout", target.user, interaction.user, reason, `${duration} minutes`);
    }

    // ── UNTIMEOUT ────────────────────────────────────────────────────────────
    if (sub === "untimeout") {
      const target = interaction.options.getMember("user");
      if (!target) return interaction.reply({ content: "❌ User not found.", ephemeral: true });

      await target.timeout(null);
      await interaction.reply({
        embeds: [modEmbed("✅ Timeout Removed", target.user, interaction.user, "Manual removal", "#57F287")],
      });
    }

    // ── WARN ─────────────────────────────────────────────────────────────────
    if (sub === "warn") {
      const target = interaction.options.getUser("user");
      const reason = interaction.options.getString("reason");

      if (!warnings.has(target.id)) warnings.set(target.id, []);
      const userWarns = warnings.get(target.id);
      userWarns.push({ reason, modId: interaction.user.id, timestamp: Date.now() });

      await interaction.reply({
        embeds: [modEmbed(`⚠️ Warned (${userWarns.length} total)`, target, interaction.user, reason, "#FEE75C")],
      });
      await logMod(client, "warn", target, interaction.user, reason);

      await target.send(`⚠️ You have been **warned** in **${interaction.guild.name}**.\n**Reason:** ${reason}\n**Total warnings:** ${userWarns.length}`).catch(() => {});
    }

    // ── WARNINGS ─────────────────────────────────────────────────────────────
    if (sub === "warnings") {
      const target = interaction.options.getUser("user");
      const userWarns = warnings.get(target.id) || [];

      const embed = new EmbedBuilder()
        .setTitle(`⚠️ Warnings for ${target.tag}`)
        .setDescription(
          userWarns.length === 0
            ? "No warnings found."
            : userWarns
                .map((w, i) => `**${i + 1}.** ${w.reason} — <@${w.modId}> — <t:${Math.floor(w.timestamp / 1000)}:R>`)
                .join("\n")
        )
        .setColor("#FEE75C")
        .setThumbnail(target.displayAvatarURL({ dynamic: true }));

      await interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // ── CLEAR WARN ───────────────────────────────────────────────────────────
    if (sub === "clearwarn") {
      const target = interaction.options.getUser("user");
      warnings.set(target.id, []);
      await interaction.reply({ content: `✅ Cleared all warnings for ${target.tag}.`, ephemeral: true });
    }

    // ── PURGE ────────────────────────────────────────────────────────────────
    if (sub === "purge") {
      const amount = interaction.options.getInteger("amount");
      const filterUser = interaction.options.getUser("user");

      let messages = await interaction.channel.messages.fetch({ limit: 100 });
      if (filterUser) {
        messages = messages.filter((m) => m.author.id === filterUser.id);
      }
      messages = [...messages.values()].slice(0, amount);

      const deleted = await interaction.channel.bulkDelete(messages, true).catch(() => null);
      const count = deleted ? deleted.size : messages.length;

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setDescription(`🗑️ Deleted **${count}** message(s)${filterUser ? ` from ${filterUser}` : ""}.`)
            .setColor("#ED4245"),
        ],
        ephemeral: true,
      });
    }
  },
};

function modEmbed(action, target, mod, reason, color) {
  return new EmbedBuilder()
    .setTitle(action)
    .addFields(
      { name: "User", value: `${target} (${target.tag})`, inline: true },
      { name: "Moderator", value: `${mod}`, inline: true },
      { name: "Reason", value: reason }
    )
    .setThumbnail(target.displayAvatarURL({ dynamic: true }))
    .setColor(color)
    .setTimestamp();
}

async function logMod(client, action, target, mod, reason, extra) {
  const config = client.config;
  const logChannel = client.channels.cache.get(config.channels.modLogs);
  if (!logChannel) return;

  const embed = modEmbed(
    `🔨 ${action.charAt(0).toUpperCase() + action.slice(1)}`,
    target,
    mod,
    reason,
    "#ED4245"
  );
  if (extra) embed.addFields({ name: "Duration", value: extra, inline: true });

  await logChannel.send({ embeds: [embed] }).catch(() => {});
}
