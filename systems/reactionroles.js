/**
 * 🎭 Reaction Roles System — Nyrox Community
 * Features: Slash-command panel builder, single/multi/unique modes, embed customization
 */

const {
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  PermissionFlagsBits,
} = require("discord.js");

// In-memory store: panelId → { messageId, channelId, guildId, mode, roles: [{emoji, roleId, label}] }
const reactionRolePanels = new Map();

const MODES = {
  multi: "🔵 Multi — users can pick multiple roles",
  single: "🟡 Single — users can pick only one role",
  unique: "🔴 Unique — picking a role removes others",
  verify: "✅ Verify — one-click role assignment",
};

function init(client) {
  // Load saved panels from config
  const config = client.config;
  if (config.reactionRoles && Array.isArray(config.reactionRoles)) {
    for (const panel of config.reactionRoles) {
      reactionRolePanels.set(panel.id, panel);
    }
    console.log(`  📌 Loaded ${config.reactionRoles.length} reaction role panel(s)`);
  }

  client.on("systemInteraction", async (interaction) => {
    if (!interaction.customId.startsWith("rr_")) return;

    // ── Role Button Click ──────────────────────────────────────────────────
    if (interaction.customId.startsWith("rr_role_")) {
      const parts = interaction.customId.split("_"); // rr_role_panelId_roleId
      const panelId = parts[2];
      const roleId = parts[3];
      const panel = reactionRolePanels.get(panelId);

      if (!panel) {
        return interaction.reply({
          content: "❌ This panel no longer exists.",
          ephemeral: true,
        });
      }

      await interaction.deferReply({ ephemeral: true });

      const member = interaction.member;
      const role = interaction.guild.roles.cache.get(roleId);

      if (!role) {
        return interaction.editReply({ content: "❌ Role not found." });
      }

      // Check bot hierarchy
      const botMember = interaction.guild.members.cache.get(
        interaction.client.user.id
      );
      if (role.position >= botMember.roles.highest.position) {
        return interaction.editReply({
          content: "❌ I cannot assign this role (hierarchy issue).",
        });
      }

      const hasRole = member.roles.cache.has(roleId);

      if (panel.mode === "unique" && !hasRole) {
        // Remove all other panel roles first
        const panelRoleIds = panel.roles.map((r) => r.roleId);
        const toRemove = member.roles.cache.filter((r) =>
          panelRoleIds.includes(r.id)
        );
        for (const [, r] of toRemove) {
          await member.roles.remove(r).catch(() => {});
        }
      }

      if (panel.mode === "single" && !hasRole) {
        const panelRoleIds = panel.roles.map((r) => r.roleId);
        const currentPanelRole = member.roles.cache.find((r) =>
          panelRoleIds.includes(r.id)
        );
        if (currentPanelRole) {
          return interaction.editReply({
            content: `❌ You can only pick **one** role from this panel. Remove \`${currentPanelRole.name}\` first by clicking it again.`,
          });
        }
      }

      if (hasRole) {
        if (panel.mode === "verify") {
          return interaction.editReply({
            content: `✅ You already have the **${role.name}** role!`,
          });
        }
        await member.roles.remove(role);
        return interaction.editReply({
          content: `✅ Removed the **${role.name}** role.`,
        });
      } else {
        await member.roles.add(role);
        return interaction.editReply({
          content: `✅ You now have the **${role.name}** role!`,
        });
      }
    }

    // ── Dropdown Role Select ───────────────────────────────────────────────
    if (interaction.customId.startsWith("rr_select_")) {
      const panelId = interaction.customId.replace("rr_select_", "");
      const panel = reactionRolePanels.get(panelId);
      if (!panel) return;

      await interaction.deferReply({ ephemeral: true });

      const selected = interaction.values;
      const member = interaction.member;
      const panelRoleIds = panel.roles.map((r) => r.roleId);

      // Remove all panel roles not selected
      for (const roleId of panelRoleIds) {
        if (!selected.includes(roleId) && member.roles.cache.has(roleId)) {
          await member.roles
            .remove(roleId)
            .catch(() => {});
        }
      }

      // Add selected roles
      const added = [];
      for (const roleId of selected) {
        if (!member.roles.cache.has(roleId)) {
          const role = interaction.guild.roles.cache.get(roleId);
          if (role) {
            await member.roles.add(role).catch(() => {});
            added.push(role.name);
          }
        }
      }

      return interaction.editReply({
        content:
          added.length > 0
            ? `✅ Updated your roles! Added: ${added.map((r) => `**${r}**`).join(", ")}`
            : "✅ Your roles have been updated.",
      });
    }
  });
}

/**
 * Create a reaction role panel and send it to a channel
 * @param {TextChannel} channel
 * @param {Object} options
 */
async function createPanel(channel, options) {
  const {
    title = "🎭 Role Selection",
    description = "Pick your roles below!",
    color = "#5865F2",
    mode = "multi", // multi | single | unique | verify
    style = "buttons", // buttons | dropdown
    roles = [], // [{emoji, roleId, label, description?}]
    footer = "Nyrox Community • Role Selection",
    thumbnail = null,
  } = options;

  const panelId = `panel_${Date.now()}`;

  const embed = new EmbedBuilder()
    .setTitle(title)
    .setDescription(
      description +
        "\n\n" +
        roles.map((r) => `${r.emoji} **${r.label}**`).join("\n")
    )
    .setColor(color)
    .setFooter({ text: footer })
    .setTimestamp();

  if (thumbnail) embed.setThumbnail(thumbnail);

  let components = [];

  if (style === "buttons") {
    // Split into rows of 5
    const rows = [];
    for (let i = 0; i < roles.length; i += 5) {
      const chunk = roles.slice(i, i + 5);
      const row = new ActionRowBuilder().addComponents(
        chunk.map((r) =>
          new ButtonBuilder()
            .setCustomId(`rr_role_${panelId}_${r.roleId}`)
            .setLabel(r.label)
            .setStyle(ButtonStyle.Secondary)
            .setEmoji(r.emoji)
        )
      );
      rows.push(row);
    }
    components = rows.slice(0, 5); // Max 5 rows
  } else {
    // Dropdown
    const select = new StringSelectMenuBuilder()
      .setCustomId(`rr_select_${panelId}`)
      .setPlaceholder("🎭 Select your roles...")
      .setMinValues(0)
      .setMaxValues(mode === "single" ? 1 : roles.length)
      .addOptions(
        roles.map((r) => ({
          label: r.label,
          value: r.roleId,
          emoji: r.emoji,
          description: r.description || undefined,
        }))
      );
    components = [new ActionRowBuilder().addComponents(select)];
  }

  const msg = await channel.send({ embeds: [embed], components });

  reactionRolePanels.set(panelId, {
    id: panelId,
    messageId: msg.id,
    channelId: channel.id,
    guildId: channel.guildId,
    mode,
    style,
    roles,
  });

  return { panelId, messageId: msg.id };
}

module.exports = { init, createPanel, reactionRolePanels };
