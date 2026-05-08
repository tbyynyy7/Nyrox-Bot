const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require("discord.js");
const ar = require("../../systems/autoresponder");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("autoresponder")
    .setDescription("Manage autoresponder rules")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("Add a new autoresponder rule")
        .addStringOption((o) =>
          o.setName("trigger").setDescription("Trigger keyword or phrase").setRequired(true)
        )
        .addStringOption((o) =>
          o.setName("response").setDescription("Response message").setRequired(true)
        )
        .addStringOption((o) =>
          o.setName("matchtype")
            .setDescription("How to match the trigger")
            .setRequired(false)
            .addChoices(
              { name: "Includes", value: "includes" },
              { name: "Exact", value: "exact" },
              { name: "Starts With", value: "startsWith" },
              { name: "Ends With", value: "endsWith" },
              { name: "Regex", value: "regex" }
            )
        )
        .addIntegerOption((o) =>
          o.setName("cooldown").setDescription("Cooldown in seconds (default: 10)").setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName("list").setDescription("List all autoresponder rules")
    )
    .addSubcommand((sub) =>
      sub
        .setName("remove")
        .setDescription("Remove an autoresponder rule by ID")
        .addStringOption((o) =>
          o.setName("id").setDescription("Rule ID").setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("toggle")
        .setDescription("Enable or disable a rule")
        .addStringOption((o) =>
          o.setName("id").setDescription("Rule ID").setRequired(true)
        )
        .addBooleanOption((o) =>
          o.setName("enabled").setDescription("Enable or disable").setRequired(true)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === "add") {
      const trigger = interaction.options.getString("trigger");
      const response = interaction.options.getString("response");
      const matchType = interaction.options.getString("matchtype") || "includes";
      const cooldown = interaction.options.getInteger("cooldown") || 10;

      const rule = ar.addRule({ trigger, response, matchType, cooldown });

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle("✅ Autoresponder Rule Added")
            .addFields(
              { name: "ID", value: `\`${rule.id}\``, inline: true },
              { name: "Trigger", value: trigger, inline: true },
              { name: "Match Type", value: matchType, inline: true },
              { name: "Response", value: response }
            )
            .setColor("#57F287"),
        ],
        ephemeral: true,
      });
    }

    if (sub === "list") {
      const rules = ar.getRules();
      if (rules.length === 0) {
        return interaction.reply({ content: "📭 No autoresponder rules.", ephemeral: true });
      }

      const embed = new EmbedBuilder()
        .setTitle("🤖 Autoresponder Rules")
        .setDescription(
          rules
            .map(
              (r) =>
                `\`${r.id}\` ${r.enabled ? "🟢" : "🔴"} **${r.trigger}** → ${r.response.substring(0, 50)}...`
            )
            .join("\n")
        )
        .setColor("#5865F2");

      await interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (sub === "remove") {
      const id = interaction.options.getString("id");
      const success = ar.removeRule(id);
      await interaction.reply({
        content: success ? `✅ Rule \`${id}\` removed.` : `❌ Rule \`${id}\` not found.`,
        ephemeral: true,
      });
    }

    if (sub === "toggle") {
      const id = interaction.options.getString("id");
      const enabled = interaction.options.getBoolean("enabled");
      const success = ar.toggleRule(id, enabled);
      await interaction.reply({
        content: success
          ? `✅ Rule \`${id}\` is now ${enabled ? "enabled 🟢" : "disabled 🔴"}.`
          : `❌ Rule \`${id}\` not found.`,
        ephemeral: true,
      });
    }
  },
};
