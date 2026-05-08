/**
 * 🔊 Private Voice Channel System — Nyrox Community
 * Features: Auto-create VC on join, ownership, invite/kick, lock/unlock, rename, limit, delete on empty
 */

const {
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits,
  ChannelType,
} = require("discord.js");

// Map: vcChannelId → { ownerId, locked, limit }
const privateVCs = new Map();

function init(client) {
  const config = client.config;

  // ── Join "Create VC" channel → spawn private VC ──────────────────────────
  client.on("voiceStateUpdate", async (oldState, newState) => {
    const createChannelId = config.privateVc?.createChannelId;
    const categoryId = config.privateVc?.categoryId;

    // Joined the "Create VC" trigger channel
    if (
      newState.channelId === createChannelId &&
      oldState.channelId !== createChannelId
    ) {
      const member = newState.member;
      const guild = newState.guild;

      const channel = await guild.channels.create({
        name: `🔊 ${member.displayName}'s VC`,
        type: ChannelType.GuildVoice,
        parent: categoryId || null,
        userLimit: 0,
        permissionOverwrites: [
          {
            id: guild.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
          },
          {
            id: member.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.Connect,
              PermissionFlagsBits.Speak,
              PermissionFlagsBits.MoveMembers,
              PermissionFlagsBits.MuteMembers,
              PermissionFlagsBits.ManageChannels,
            ],
          },
        ],
      });

      privateVCs.set(channel.id, { ownerId: member.id, locked: false, limit: 0 });

      await member.voice.setChannel(channel).catch(() => {});

      // Send control panel
      const controlChannel = guild.channels.cache.find(
        (c) => c.name === "vc-controls" || c.id === config.channels.logs
      );

      await sendControlPanel(channel, member);
      return;
    }

    // Left a private VC — check if empty → delete
    if (oldState.channelId && privateVCs.has(oldState.channelId)) {
      const ch = oldState.channel;
      if (ch && ch.members.size === 0) {
        privateVCs.delete(ch.id);
        await ch.delete("Private VC — empty").catch(() => {});
      }
    }
  });

  // ── Control Panel Buttons ─────────────────────────────────────────────────
  client.on("systemInteraction", async (interaction) => {
    if (!interaction.customId.startsWith("pvc_")) return;

    const member = interaction.member;
    const vcData = [...privateVCs.entries()].find(
      ([, d]) => d.ownerId === member.id
    );

    if (!vcData) {
      return interaction.reply({
        content: "❌ You don't own a private VC.",
        ephemeral: true,
      });
    }

    const [vcId, data] = vcData;
    const vc = interaction.guild.channels.cache.get(vcId);

    if (!vc) {
      privateVCs.delete(vcId);
      return interaction.reply({
        content: "❌ Your VC no longer exists.",
        ephemeral: true,
      });
    }

    // Lock
    if (interaction.customId === "pvc_lock") {
      await vc.permissionOverwrites.edit(interaction.guild.id, {
        Connect: false,
      });
      data.locked = true;
      return interaction.reply({ content: "🔒 VC locked!", ephemeral: true });
    }

    // Unlock
    if (interaction.customId === "pvc_unlock") {
      await vc.permissionOverwrites.edit(interaction.guild.id, {
        Connect: true,
      });
      data.locked = false;
      return interaction.reply({ content: "🔓 VC unlocked!", ephemeral: true });
    }

    // Hide
    if (interaction.customId === "pvc_hide") {
      await vc.permissionOverwrites.edit(interaction.guild.id, {
        ViewChannel: false,
      });
      return interaction.reply({ content: "👻 VC hidden!", ephemeral: true });
    }

    // Unhide
    if (interaction.customId === "pvc_unhide") {
      await vc.permissionOverwrites.edit(interaction.guild.id, {
        ViewChannel: true,
      });
      return interaction.reply({ content: "👁️ VC visible!", ephemeral: true });
    }

    // Rename
    if (interaction.customId === "pvc_rename") {
      const modal = new ModalBuilder()
        .setCustomId("pvc_rename_modal")
        .setTitle("Rename Your VC");

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("pvc_name_input")
            .setLabel("New channel name")
            .setStyle(TextInputStyle.Short)
            .setMaxLength(100)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    // Rename modal submit
    if (interaction.customId === "pvc_rename_modal") {
      const name = interaction.fields.getTextInputValue("pvc_name_input");
      await vc.setName(name);
      return interaction.reply({
        content: `✅ VC renamed to **${name}**!`,
        ephemeral: true,
      });
    }

    // Limit
    if (interaction.customId === "pvc_limit") {
      const modal = new ModalBuilder()
        .setCustomId("pvc_limit_modal")
        .setTitle("Set User Limit");

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("pvc_limit_input")
            .setLabel("User limit (0 = unlimited)")
            .setStyle(TextInputStyle.Short)
            .setMaxLength(3)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    if (interaction.customId === "pvc_limit_modal") {
      const limit = parseInt(
        interaction.fields.getTextInputValue("pvc_limit_input")
      );
      if (isNaN(limit) || limit < 0 || limit > 99) {
        return interaction.reply({
          content: "❌ Invalid limit. Use 0–99.",
          ephemeral: true,
        });
      }
      await vc.setUserLimit(limit);
      data.limit = limit;
      return interaction.reply({
        content: `✅ User limit set to **${limit === 0 ? "unlimited" : limit}**!`,
        ephemeral: true,
      });
    }

    // Kick from VC
    if (interaction.customId === "pvc_kick") {
      const inVc = vc.members.filter((m) => m.id !== member.id);
      if (inVc.size === 0) {
        return interaction.reply({
          content: "❌ No one else is in your VC.",
          ephemeral: true,
        });
      }

      const { StringSelectMenuBuilder } = require("discord.js");
      const select = new StringSelectMenuBuilder()
        .setCustomId("pvc_kick_select")
        .setPlaceholder("Select a member to kick")
        .addOptions(
          inVc.map((m) => ({ label: m.displayName, value: m.id }))
        );

      return interaction.reply({
        content: "Select a member to remove from your VC:",
        components: [new ActionRowBuilder().addComponents(select)],
        ephemeral: true,
      });
    }

    if (interaction.customId === "pvc_kick_select") {
      const targetId = interaction.values[0];
      const target = vc.members.get(targetId);
      if (target) {
        await target.voice.disconnect("Kicked from private VC");
      }
      return interaction.reply({
        content: `✅ Kicked <@${targetId}> from your VC.`,
        ephemeral: true,
      });
    }

    // Delete VC
    if (interaction.customId === "pvc_delete") {
      privateVCs.delete(vcId);
      await vc.delete("Owner deleted private VC");
      return interaction.reply({
        content: "✅ Your VC has been deleted.",
        ephemeral: true,
      });
    }
  });
}

async function sendControlPanel(vc, owner) {
  // Try to DM the owner with controls
  const embed = new EmbedBuilder()
    .setTitle("🔊 Your Private VC is Ready!")
    .setDescription(
      `Your voice channel **${vc.name}** has been created!\nUse the buttons below to manage it.`
    )
    .setColor("#5865F2")
    .setFooter({ text: "Nyrox Community • Private VC" })
    .setTimestamp();

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("pvc_lock")
      .setLabel("Lock")
      .setStyle(ButtonStyle.Danger)
      .setEmoji("🔒"),
    new ButtonBuilder()
      .setCustomId("pvc_unlock")
      .setLabel("Unlock")
      .setStyle(ButtonStyle.Success)
      .setEmoji("🔓"),
    new ButtonBuilder()
      .setCustomId("pvc_hide")
      .setLabel("Hide")
      .setStyle(ButtonStyle.Secondary)
      .setEmoji("👻"),
    new ButtonBuilder()
      .setCustomId("pvc_unhide")
      .setLabel("Show")
      .setStyle(ButtonStyle.Secondary)
      .setEmoji("👁️")
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("pvc_rename")
      .setLabel("Rename")
      .setStyle(ButtonStyle.Primary)
      .setEmoji("✏️"),
    new ButtonBuilder()
      .setCustomId("pvc_limit")
      .setLabel("Set Limit")
      .setStyle(ButtonStyle.Primary)
      .setEmoji("👥"),
    new ButtonBuilder()
      .setCustomId("pvc_kick")
      .setLabel("Kick")
      .setStyle(ButtonStyle.Danger)
      .setEmoji("👢"),
    new ButtonBuilder()
      .setCustomId("pvc_delete")
      .setLabel("Delete")
      .setStyle(ButtonStyle.Danger)
      .setEmoji("🗑️")
  );

  await owner
    .send({ embeds: [embed], components: [row1, row2] })
    .catch(() => {});
}

module.exports = { init, privateVCs };
