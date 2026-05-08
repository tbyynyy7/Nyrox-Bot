const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} = require("discord.js");
const { createPanel } = require("../../systems/reactionroles");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("reactionroles")
    .setDescription("Manage reaction role panels")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName("create")
        .setDescription("Create a new reaction role panel")
        .addStringOption((o) =>
          o.setName("title").setDescription("Panel title").setRequired(true)
        )
        .addStringOption((o) =>
          o.setName("description").setDescription("Panel description").setRequired(true)
        )
        .addStringOption((o) =>
          o
            .setName("mode")
            .setDescription("Role selection mode")
            .setRequired(true)
            .addChoices(
              { name: "Multi — pick many", value: "multi" },
              { name: "Single — pick one", value: "single" },
              { name: "Unique — pick one, remove others", value: "unique" },
              { name: "Verify — one click assignment", value: "verify" }
            )
        )
        .addStringOption((o) =>
          o
            .setName("style")
            .setDescription("Button or dropdown style")
            .setRequired(false)
            .addChoices(
              { name: "Buttons", value: "buttons" },
              { name: "Dropdown", value: "dropdown" }
            )
        )
        .addStringOption((o) =>
          o
            .setName("roles")
            .setDescription('Roles in format: emoji,roleId,label | emoji,roleId,label')
            .setRequired(true)
        )
        .addStringOption((o) =>
          o.setName("color").setDescription("Hex color e.g. #5865F2").setRequired(false)
        )
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Channel to send panel in").setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName("list").setDescription("List all reaction role panels")
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === "create") {
      await interaction.deferReply({ ephemeral: true });

      const title = interaction.options.getString("title");
      const description = interaction.options.getString("description");
      const mode = interaction.options.getString("mode");
      const style = interaction.options.getString("style") || "buttons";
      const color = interaction.options.getString("color") || "#5865F2";
      const channel =
        interaction.options.getChannel("channel") || interaction.channel;
      const rolesRaw = interaction.options.getString("roles");

      // Parse roles: "emoji,roleId,label | emoji,roleId,label"
      const roles = rolesRaw.split("|").map((r) => {
        const [emoji, roleId, ...labelParts] = r.trim().split(",");
        return {
          emoji: emoji?.trim(),
          roleId: roleId?.trim(),
          label: labelParts.join(",").trim() || "Role",
        };
      });

      // Validate roles
      const invalid = roles.filter(
        (r) => !r.emoji || !r.roleId || !interaction.guild.roles.cache.has(r.roleId)
      );
      if (invalid.length > 0) {
        return interaction.editReply({
          content: `❌ Invalid role(s) detected. Make sure all role IDs are correct.\nFormat: \`emoji,roleId,label | emoji,roleId,label\``,
        });
      }

      const { panelId } = await createPanel(channel, {
        title,
        description,
        color,
        mode,
        style,
        roles,
        footer: "Nyrox Community • Role Selection",
      });

      await interaction.editReply({
        content: `✅ Reaction role panel created in ${channel}!\n**Panel ID:** \`${panelId}\`\n**Mode:** ${mode} | **Style:** ${style}\n**Roles:** ${roles.length}`,
      });
    }

    if (sub === "list") {
      const { reactionRolePanels } = require("../../systems/reactionroles");
      const panels = [...reactionRolePanels.values()].filter(
        (p) => p.guildId === interaction.guild.id
      );

      if (panels.length === 0) {
        return interaction.reply({
          content: "📭 No reaction role panels found.",
          ephemeral: true,
        });
      }

      const embed = new EmbedBuilder()
        .setTitle("🎭 Reaction Role Panels")
        .setDescription(
          panels
            .map(
              (p) =>
                `**${p.id}** — Mode: \`${p.mode}\` — Roles: ${p.roles.length} — <#${p.channelId}>`
            )
            .join("\n")
        )
        .setColor("#5865F2");

      await interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
